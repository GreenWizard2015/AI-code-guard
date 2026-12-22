import type { ASTVerifierRegistrationContract } from "src/ast_verifier_protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptModulePlacementRule } from "src/rules/typescript/syntax-rules/ast/verifier/declaration-rules/import-boundaries/type_script_module_placement_rule";
import { TypeScriptProductionTestImportRule } from "src/rules/typescript/syntax-rules/ast/verifier/declaration-rules/import-boundaries/type_script_production_test_import_rule";
import { TypeScriptProjectRuleRegistrations } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/project/type_script_project_rule_registrations";
import { TypeScriptFileRuleRegistrations } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/type_script_file_rule_registrations";
import { TypeScriptProjectRuleResultCache } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/type_script_project_rule_result_cache";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _source file setup_, _project rule setup_. **/
export class TypeScriptProjectAstRegistrations {
	private readonly _registry: ASTVerifierRegistrationContract;
	private readonly _registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _project AST registration initialization_. **/
	public constructor(
		registry: ASTVerifierRegistrationContract,
		registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
		path_adapter: NodePathAdapterProtocol,
	) {
		this._registry = registry;
		this._registry_constructor = registry_constructor;
		this._ast_adapters = ast_adapters;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _file rule registration_. **/
	public register_file_rules(): void {
		const file_rules = new TypeScriptFileRuleRegistrations(
			this._registry,
			this._registry_constructor,
			this._ast_adapters,
			this._path_adapter,
			new TypeScriptExpressionNames(),
		);
		file_rules.register_all();
	}

	/** Responsibilities: _module rule registration_. **/
	public register_module_rules(): void {
		this._registry.register(
			new TypeScriptModulePlacementRule(new TypeScriptProjectRuleResultCache(), this._ast_adapters.typescript),
			[ts.SyntaxKind.SourceFile],
		);
		this._registry.register(new TypeScriptProductionTestImportRule(this._ast_adapters.typescript), [
			ts.SyntaxKind.SourceFile,
		]);
	}

	/** Responsibilities: _project AST registration sequence_. **/
	public register_all(): void {
		this.register_file_rules();
		this.register_module_rules();
		const project_rules = new TypeScriptProjectRuleRegistrations(
			this._registry,
			this._registry_constructor,
			this._ast_adapters,
		);
		project_rules.register();
	}
}
