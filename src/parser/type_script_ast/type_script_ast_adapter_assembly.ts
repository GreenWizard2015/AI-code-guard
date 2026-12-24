import { TypeScriptModuleCallableDeclarationAdapter } from "src/parser/type_script_ast/compiler_operations/module_adapters/type_script_module_callable_declaration_adapter";
import { TypeScriptModuleDeclarationStructureAdapter } from "src/parser/type_script_ast/compiler_operations/module_adapters/type_script_module_declaration_structure_adapter";
import { TypeScriptModuleExpressionConstructionAdapter } from "src/parser/type_script_ast/compiler_operations/module_adapters/type_script_module_expression_construction_adapter";
import { TypeScriptModuleExpressionShapeAdapter } from "src/parser/type_script_ast/compiler_operations/module_adapters/type_script_module_expression_shape_adapter";
import { TypeScriptModuleImportAdapter } from "src/parser/type_script_ast/compiler_operations/module_adapters/type_script_module_import_adapter";
import { TypeScriptModuleJsonConfigurationAdapter } from "src/parser/type_script_ast/compiler_operations/module_adapters/type_script_module_json_configuration_adapter";
import { TypeScriptModuleMemberDeclarationAdapter } from "src/parser/type_script_ast/compiler_operations/module_adapters/type_script_module_member_declaration_adapter";
import { TypeScriptModuleStatementAdapter } from "src/parser/type_script_ast/compiler_operations/module_adapters/type_script_module_statement_adapter";
import { TypeScriptModuleSyntaxAdapter } from "src/parser/type_script_ast/compiler_operations/module_adapters/type_script_module_syntax_adapter";
import { TypeScriptTypeSyntaxClassifier } from "src/parser/type_script_ast/compiler_operations/module_adapters/type_script_type_syntax_classifier";
import { TypeScriptAstFactoryAdapter } from "src/parser/type_script_ast/compiler_operations/type_script_ast_factory_adapter";
import { TypeScriptAstModifierAdapter } from "src/parser/type_script_ast/compiler_operations/type_script_ast_modifier_adapter";
import { TypeScriptAstTraversalAdapter } from "src/parser/type_script_ast/compiler_operations/type_script_ast_traversal_adapter";
import { TypeScriptBindingAnalysisAdapter } from "src/parser/type_script_ast/compiler_operations/type_script_binding_analysis_adapter";
import { TypeScriptCompilerSemanticsAdapter } from "src/parser/type_script_ast/compiler_operations/type_script_compiler_semantics_adapter";
import { TypeScriptModuleAnalysisAdapter } from "src/parser/type_script_ast/type_script_module_analysis_adapter";
import { TypeScriptNamedNodeAdapter } from "src/parser/type_script_ast/type_script_named_node_adapter";
import type {
	TypeScriptAstCompilerDependencies,
	TypeScriptAstDeclarationAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
	TypeScriptWorkerSourceFileAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _compiler adapter wiring_, _module adapter wiring_. **/
export class TypeScriptAstAdapterAssembly {
	private readonly _compiler_dependency_cache: Map<"bundle", TypeScriptAstCompilerDependencies>;
	private readonly _module_dependency_cache: Map<"bundle", TypeScriptModuleAdapterDependencies>;
	private readonly _source_file_adapter: TypeScriptWorkerSourceFileAdapterProtocol;

	/** Responsibilities: _module adapter dependency graph_. **/
	private create_module_dependencies(): TypeScriptModuleAdapterDependencies {
		const module_analysis = new TypeScriptModuleAnalysisAdapter(new TypeScriptNamedNodeAdapter());
		const module_import = new TypeScriptModuleImportAdapter();
		const member_declaration = new TypeScriptModuleMemberDeclarationAdapter();
		const module_syntax = new TypeScriptModuleSyntaxAdapter();
		return {
			json_configuration: new TypeScriptModuleJsonConfigurationAdapter(),
			source_files: this._source_file_adapter,
			traversal: module_syntax,
			type_syntax: new TypeScriptTypeSyntaxClassifier(),
			expression_construction: new TypeScriptModuleExpressionConstructionAdapter(),
			expression_shape: new TypeScriptModuleExpressionShapeAdapter(),
			declaration_structure: new TypeScriptModuleDeclarationStructureAdapter(),
			callable_declaration: new TypeScriptModuleCallableDeclarationAdapter(),
			member_declaration,
			statement: new TypeScriptModuleStatementAdapter(),
			module_import,
			syntax: module_syntax,
			binding_analysis: new TypeScriptBindingAnalysisAdapter(),
			module_analysis,
		};
	}

	/** Responsibilities: _adapter assembly lifecycle initialization_. **/
	public constructor(source_file_adapter: TypeScriptWorkerSourceFileAdapterProtocol) {
		this._compiler_dependency_cache = new Map<"bundle", TypeScriptAstCompilerDependencies>();
		this._module_dependency_cache = new Map<"bundle", TypeScriptModuleAdapterDependencies>();
		this._source_file_adapter = source_file_adapter;
	}

	/** Responsibilities: _TypeScript compiler adapters_. **/
	public compiler_dependencies(
		declarations: TypeScriptAstDeclarationAdapterDependencies,
	): TypeScriptAstCompilerDependencies {
		const cached = this._compiler_dependency_cache.get("bundle");
		if (cached !== undefined) {
			return cached;
		}
		const traversal = new TypeScriptAstTraversalAdapter();
		const dependencies = {
			traversal,
			source_files: this._source_file_adapter,
			compiler_semantics: new TypeScriptCompilerSemanticsAdapter(declarations.callables),
			factories: new TypeScriptAstFactoryAdapter(),
			source_transforms: traversal,
			modifiers: new TypeScriptAstModifierAdapter(),
		};
		this._compiler_dependency_cache.set("bundle", dependencies);
		return dependencies;
	}

	/** Responsibilities: _TypeScript module adapters_. **/
	public module_dependencies(): TypeScriptModuleAdapterDependencies {
		const cached = this._module_dependency_cache.get("bundle");
		if (cached !== undefined) {
			return cached;
		}
		const dependencies = this.create_module_dependencies();
		this._module_dependency_cache.set("bundle", dependencies);
		return dependencies;
	}
}
