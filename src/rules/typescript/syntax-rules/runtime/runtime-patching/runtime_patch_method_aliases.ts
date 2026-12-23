import { RuntimePatchAliasClosure } from "src/rules/typescript/syntax-rules/runtime/runtime-patching/runtime_patch_alias_closure";
import type {
	RuntimePatchAliasClosureContract,
	RuntimePatchFrameworkAliasIndex,
	RuntimePatchMethodAliasesContract,
	RuntimePatchingAstAdapterDependencies,
} from "src/rules/typescript/syntax-rules/runtime/runtime-patching/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _framework method alias collection_, _patch API recognition_. **/
export class RuntimePatchMethodAliases implements RuntimePatchMethodAliasesContract {
	private readonly _source: ts.SourceFile;
	private readonly _framework_aliases: RuntimePatchFrameworkAliasIndex;
	private readonly _declarations: ts.VariableDeclaration[];
	private readonly _patch_alias_names: Set<string>;
	private readonly _alias_closure: RuntimePatchAliasClosureContract;
	private readonly _shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _source variable declaration collection_. **/
	private collect_declarations(): void {
		const visit = (node: ts.Node): void => {
			this._typescript.member_declaration.variable_declaration(node).visit(
				(declaration) => {
					if (declaration.initializer !== undefined) {
						if (this._shape.is_identifier(declaration.name)) {
							this._declarations.push(declaration);
						}
					}
				},
				() => undefined,
			);
			node.forEachChild(visit);
		};
		visit(this._source);
	}

	/** Responsibilities: _framework method alias registration_. **/
	private register_patch_alias(
		declaration: ts.VariableDeclaration,
		alias_name: string,
		initializer: ts.PropertyAccessExpression,
	): void {
		for (const aliases of this._framework_aliases.values()) {
			const is_patch_method = aliases.methods().has(initializer.name.text);
			if (!is_patch_method) {
				continue;
			}
			const matches_framework_expression = aliases.expression_matches(initializer.expression, declaration);
			if (matches_framework_expression) {
				this._patch_alias_names.add(alias_name);
			}
		}
	}

	/** Responsibilities: _patch method alias classification_. **/
	private collect_patch_alias(declaration: ts.VariableDeclaration): void {
		const initializer = declaration.initializer;
		if (initializer === undefined) {
			return;
		}
		if (!this._shape.is_identifier(declaration.name)) {
			return;
		}
		if (!this._shape.is_property_access(initializer)) {
			return;
		}
		this.register_patch_alias(declaration, declaration.name.text, initializer);
	}

	/** Responsibilities: _patch alias index initialization_. **/
	public constructor(
		source: ts.SourceFile,
		framework_aliases: RuntimePatchFrameworkAliasIndex,
		ast_adapters: RuntimePatchingAstAdapterDependencies,
	) {
		this._source = source;
		this._framework_aliases = framework_aliases;
		this._declarations = [];
		this._patch_alias_names = new Set<string>();
		this._shape = ast_adapters.expressions.shape;
		this._typescript = ast_adapters.typescript;
		this._alias_closure = new RuntimePatchAliasClosure(this._declarations, this._shape);
	}

	/** Responsibilities: _framework patch alias inventory_. **/
	public collect(): void {
		this.collect_declarations();
		for (const declaration of this._declarations) {
			this.collect_patch_alias(declaration);
		}
		const aliases_by_target = this._alias_closure.aliases_by_target();
		this._alias_closure.append_reachable_aliases(this._patch_alias_names, aliases_by_target);
	}

	/** Responsibilities: _framework patch call recognition_. **/
	public framework_patch(call: ts.CallExpression): boolean {
		if (!this._shape.is_property_access(call.expression)) {
			if (!this._shape.is_identifier(call.expression)) {
				return false;
			}
			return this._patch_alias_names.has(call.expression.text);
		}
		for (const aliases of this._framework_aliases.values()) {
			const is_patch_method = aliases.methods().has(call.expression.name.text);
			if (!is_patch_method) {
				continue;
			}
			const matches_framework_expression = aliases.expression_matches(call.expression.expression, call);
			if (matches_framework_expression) {
				return true;
			}
		}
		return false;
	}
}
