import { TypeScriptAstMetadataAdapter } from "src/model/ast/metadata/type_script_ast_metadata_adapter";
import { TypeScriptAstSourceFileAdapter } from "src/parser/type_script_ast/compiler_operations/type_script_ast_source_file_adapter";
import { TypeScriptAstAdapterAssembly } from "src/parser/type_script_ast/type_script_ast_adapter_assembly";
import { TypeScriptStandardLibraryGlobalNamesAdapter } from "src/parser/type_script_ast/type_script_standard_library_global_names_adapter";
import { TypeScriptAstCallableDeclarationAdapter } from "src/rules/typescript/syntax-rules/ast/adapters/type_script_ast_callable_declaration_adapter";
import { TypeScriptAstControlStatementAdapter } from "src/rules/typescript/syntax-rules/ast/adapters/type_script_ast_control_statement_adapter";
import { TypeScriptAstExpressionShapeAdapter } from "src/rules/typescript/syntax-rules/ast/adapters/type_script_ast_expression_shape_adapter";
import { TypeScriptAstExpressionWrapperAdapter } from "src/rules/typescript/syntax-rules/ast/adapters/type_script_ast_expression_wrapper_adapter";
import { TypeScriptAstLoopStatementAdapter } from "src/rules/typescript/syntax-rules/ast/adapters/type_script_ast_loop_statement_adapter";
import { TypeScriptAstMemberDeclarationAdapter } from "src/rules/typescript/syntax-rules/ast/adapters/type_script_ast_member_declaration_adapter";
import { TypeScriptAstModuleBindingAdapter } from "src/rules/typescript/syntax-rules/ast/adapters/type_script_ast_module_binding_adapter";
import { TypeScriptAstNamedDeclarationAdapter } from "src/rules/typescript/syntax-rules/ast/adapters/type_script_ast_named_declaration_adapter";
import { TypeScriptScannerAdapter } from "src/rules/typescript/syntax-rules/ast/adapters/type_script_scanner_adapter";
import type {
	TypeScriptAstAdapterBundleAdapterProtocol,
	TypeScriptAstAdapterDependencies,
	TypeScriptAstDeclarationAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptAstStatementAdapterDependencies,
	TypeScriptAstTraversalAdapterProtocol,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import { TypeScriptAstTypeNodeAdapter } from "src/type_script_ast_type_node_adapter";

/** Responsibilities: _AST adapter dependencies_, _expression adapter dependencies_. **/
export class TypeScriptAstAdapters implements TypeScriptAstAdapterBundleAdapterProtocol {
	private readonly _dependencies: Map<"bundle", TypeScriptAstAdapterDependencies>;

	/** Responsibilities: _expression adapter assembly_. **/
	private expression_adapters(
		typescript: TypeScriptModuleAdapterDependencies,
	): TypeScriptAstExpressionAdapterDependencies {
		const shape = new TypeScriptAstExpressionShapeAdapter();
		return {
			typescript,
			shape,
			wrappers: new TypeScriptAstExpressionWrapperAdapter(),
			literals: shape,
		};
	}

	/** Responsibilities: _declaration adapter assembly_. **/
	private declaration_adapters(): TypeScriptAstDeclarationAdapterDependencies {
		return {
			callables: new TypeScriptAstCallableDeclarationAdapter(),
			members: new TypeScriptAstMemberDeclarationAdapter(),
			named: new TypeScriptAstNamedDeclarationAdapter(),
		};
	}

	/** Responsibilities: _statement adapter assembly_. **/
	private statement_adapters(): TypeScriptAstStatementAdapterDependencies {
		return {
			loops: new TypeScriptAstLoopStatementAdapter(),
			control: new TypeScriptAstControlStatementAdapter(),
		};
	}

	/** Responsibilities: _AST adapter dependency assembly_. **/
	private create_dependencies(): TypeScriptAstAdapterDependencies {
		const declarations = this.declaration_adapters();
		const assembly = new TypeScriptAstAdapterAssembly(new TypeScriptAstSourceFileAdapter());
		const typescript = assembly.module_dependencies();
		const standard_names_adapter = new TypeScriptStandardLibraryGlobalNamesAdapter();
		const standard_names = standard_names_adapter.excluded_names();
		return {
			standard_type_names: standard_names,
			typescript,
			expressions: this.expression_adapters(typescript),
			declarations,
			statements: this.statement_adapters(),
			compiler: assembly.compiler_dependencies(declarations),
			module_analysis: {
				module_bindings: new TypeScriptAstModuleBindingAdapter(),
				type_nodes: new TypeScriptAstTypeNodeAdapter(),
			},
			source_inspection: {
				metadata: new TypeScriptAstMetadataAdapter(),
				source_text_scanner: new TypeScriptScannerAdapter(),
			},
		};
	}
	/** Responsibilities: _adapter cache initialization_. **/
	public constructor() {
		this._dependencies = new Map<"bundle", TypeScriptAstAdapterDependencies>();
	}

	/** Responsibilities: _AST adapter dependency access_. **/
	public dependencies(): TypeScriptAstAdapterDependencies {
		const dependencies = this._dependencies.get("bundle");
		if (dependencies !== undefined) {
			return dependencies;
		}
		const assembled_dependencies = this.create_dependencies();
		this._dependencies.set("bundle", assembled_dependencies);
		return assembled_dependencies;
	}

	/** Responsibilities: _compiler traversal access_. **/
	public traversal_adapter(): TypeScriptAstTraversalAdapterProtocol {
		return this.dependencies().compiler.traversal;
	}
}
