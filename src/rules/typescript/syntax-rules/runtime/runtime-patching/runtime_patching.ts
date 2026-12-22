import type { SourceFileResolverContract } from "src/core/project-source/types";
import { InheritedMethodReplacement } from "src/rules/typescript/syntax-rules/runtime/runtime-patching/inherited_method_replacement";
import { RuntimePatchAliasIndex } from "src/rules/typescript/syntax-rules/runtime/runtime-patching/runtime_patch_alias_index";
import type {
	RuntimePatchAliasIndexContract,
	RuntimePatchAliases,
	RuntimePatchingAstAdapterDependencies,
} from "src/rules/typescript/syntax-rules/runtime/runtime-patching/types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _runtime patch indexing_, _replacement classification_. **/
export class RuntimePatching {
	private readonly _patch_indexes: RuntimePatchAliases;
	private readonly _declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _source patch index lookup_. **/
	private patch_index(context_node: ts.Node): RuntimePatchAliasIndexContract {
		const source = context_node.getSourceFile();
		const cached_index = this._patch_indexes.get(source);
		if (cached_index !== undefined) {
			return cached_index;
		}
		const ast_adapters: RuntimePatchingAstAdapterDependencies = {
			typescript: this._typescript,
			declarations: { callables: this._callables, members: this._members },
			expressions: { shape: this._expression_shape },
		};
		const patch_index = new RuntimePatchAliasIndex({
			source,
			declaration_index: this._declaration_index,
			expression_names: this._expression_names,
			ast_adapters,
			expressions: this._expression_adapters,
		});
		patch_index.collect();
		this._patch_indexes.set(source, patch_index);
		return patch_index;
	}

	/** Responsibilities: _patch analyzer initialization_. **/
	public constructor(
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_names: ExpressionNamesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._patch_indexes = new WeakMap<ts.SourceFile, RuntimePatchAliasIndexContract>();
		this._declaration_index = declaration_index;
		this._expression_names = expression_names;
		this._callables = ast_adapters.declarations.callables;
		this._members = ast_adapters.declarations.members;
		this._expression_shape = ast_adapters.expressions.shape;
		this._expression_adapters = ast_adapters.expressions;
		this._typescript = ast_adapters.typescript;
	}

	/** Responsibilities: _test inheritance replacement detection_. **/
	public patch_test_node(
		syntax_node: ts.Node,
		module_resolver: TypeScriptModuleExportsContract,
		source_resolver: SourceFileResolverContract,
	): boolean {
		if (this._callables.is_class_like(syntax_node)) {
			const inherited_method = new InheritedMethodReplacement(
				syntax_node,
				module_resolver,
				source_resolver,
				this._typescript,
			);
			inherited_method.collect_imported_names();
			if (!inherited_method.extends_imported_class()) {
				return false;
			}
			return inherited_method.overrides_member();
		}
		return this.patch_node(syntax_node);
	}

	/** Responsibilities: _AST node patch analysis_. **/
	public patch_node(syntax_node: ts.Node): boolean {
		if (this._expression_shape.is_call_expression(syntax_node)) {
			const patch_index = this.patch_index(syntax_node);
			return patch_index.patch_call(syntax_node);
		}
		if (this._expression_shape.is_binary_expression(syntax_node)) {
			const patch_index = this.patch_index(syntax_node);
			return patch_index.function_assignment(syntax_node);
		}
		return false;
	}
}
