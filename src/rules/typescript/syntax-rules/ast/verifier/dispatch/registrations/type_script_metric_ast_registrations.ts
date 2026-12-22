import type { ASTVerifierRegistrationContract } from "src/ast_verifier_protocols";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { TypeScriptAttributeDepthRules } from "src/rules/typescript/syntax-rules/ast/verifier/callable-analysis/type_script_attribute_depth_rules";
import { TypeScriptCallableBranchRules } from "src/rules/typescript/syntax-rules/ast/verifier/callable-analysis/type_script_callable_branch_rules";
import { TypeScriptCallableRules } from "src/rules/typescript/syntax-rules/ast/verifier/callable-analysis/type_script_callable_rules";
import { TypeScriptFunctionMetricRules } from "src/rules/typescript/syntax-rules/ast/verifier/callable-analysis/type_script_function_metric_rules";
import { TypeScriptSharedParameterRules } from "src/rules/typescript/syntax-rules/ast/verifier/callable-analysis/type_script_shared_parameter_rules";
import { TypeScriptConstructorDependencyRule } from "src/rules/typescript/syntax-rules/ast/verifier/class-state/constructor-analysis/type_script_constructor_dependency_rule";
import { TypeScriptClassMetrics } from "src/rules/typescript/syntax-rules/ast/verifier/class-state/type_script_class_metrics";
import { TypeScriptDeclarationRules } from "src/rules/typescript/syntax-rules/ast/verifier/declaration-rules/type_script_declaration_rules";
import { ObjectLiteralReturnAnalysis } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/object_literal_return_analysis";
import { ObjectLiteralReturnFakeObjectCache } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/object_literal_return_fake_object_cache";
import { ObjectLiteralReturnRules } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/object_literal_return_rules";
import { TypeScriptProjectBoundaryNameSets } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/boundaries/type_script_project_boundary_name_sets";
import { TypeScriptProjectBoundaryNames } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/boundaries/type_script_project_boundary_names";
import { TypeScriptProjectBoundaryReporter } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/boundaries/type_script_project_boundary_reporter";
import { TypeScriptProjectBoundaryRules } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/boundaries/type_script_project_boundary_rules";
import { TypeScriptTemporalCouplingRules } from "src/rules/typescript/syntax-rules/ast/verifier/temporal-analysis/type_script_temporal_coupling_rules";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _metric rule registration_, _project boundary registration_. **/
export class TypeScriptMetricAstRegistrations {
	private readonly _registry: ASTVerifierRegistrationContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _class state metric registration_. **/
	private register_class_state(): void {
		this._registry.register(new TypeScriptClassMetrics(new SourceFileMapCache(), this._ast_adapters), [
			ts.SyntaxKind.ClassDeclaration,
			ts.SyntaxKind.ClassExpression,
			ts.SyntaxKind.InterfaceDeclaration,
		]);
		this._registry.register(new TypeScriptConstructorDependencyRule(this._ast_adapters), [
			ts.SyntaxKind.ClassDeclaration,
			ts.SyntaxKind.ClassExpression,
		]);
		this._registry.register(new TypeScriptSharedParameterRules(this._ast_adapters.typescript), [
			ts.SyntaxKind.ClassDeclaration,
			ts.SyntaxKind.ClassExpression,
			ts.SyntaxKind.InterfaceDeclaration,
		]);
	}

	/** Responsibilities: _callable declaration metric registration_. **/
	private register_callable_declarations(): void {
		this._registry.register(new TypeScriptFunctionMetricRules(this._ast_adapters.typescript), [
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.VariableDeclaration,
		]);
		this._registry.register(new TypeScriptCallableRules(this._ast_adapters), [
			ts.SyntaxKind.ClassDeclaration,
			ts.SyntaxKind.ClassExpression,
			ts.SyntaxKind.InterfaceDeclaration,
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.VariableDeclaration,
			ts.SyntaxKind.TypeAliasDeclaration,
		]);
	}

	/** Responsibilities: _callable flow metric registration_. **/
	private register_callable_flow(): void {
		this._registry.register(new TypeScriptCallableBranchRules(this._ast_adapters.declarations.callables), [
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.Constructor,
			ts.SyntaxKind.GetAccessor,
			ts.SyntaxKind.SetAccessor,
		]);
		this._registry.register(new TypeScriptAttributeDepthRules(this._ast_adapters.typescript), [
			ts.SyntaxKind.PropertyAccessExpression,
		]);
		this._registry.register(new TypeScriptTemporalCouplingRules(this._ast_adapters.typescript), [
			ts.SyntaxKind.ClassDeclaration,
		]);
	}

	/** Responsibilities: _metric registration destination_. **/
	public constructor(registry: ASTVerifierRegistrationContract, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._registry = registry;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _class metric registration_. **/
	public register_class_metrics(): void {
		this._registry.register(
			new ObjectLiteralReturnRules(
				new ObjectLiteralReturnAnalysis(
					new ObjectLiteralReturnFakeObjectCache(this._ast_adapters),
					this._ast_adapters.expressions,
					this._ast_adapters,
				),
				this._ast_adapters.typescript,
			),
			[ts.SyntaxKind.ReturnStatement, ts.SyntaxKind.TypeAliasDeclaration],
		);
		this.register_class_state();
		this._registry.register(new TypeScriptDeclarationRules(this._ast_adapters.typescript), [
			ts.SyntaxKind.ClassDeclaration,
			ts.SyntaxKind.InterfaceDeclaration,
			ts.SyntaxKind.TypeAliasDeclaration,
		]);
	}

	/** Responsibilities: _callable metric registration_. **/
	public register_callable_metrics(): void {
		this.register_callable_declarations();
		this.register_callable_flow();
	}

	/** Responsibilities: _project boundary registration_. **/
	public register_project_boundaries(): void {
		const { _registry: registry } = this;
		registry.register(
			new TypeScriptProjectBoundaryRules(
				new TypeScriptProjectBoundaryReporter(
					new TypeScriptProjectBoundaryNames(new TypeScriptProjectBoundaryNameSets(), this._ast_adapters),
				),
				this._ast_adapters,
			),
			[
				ts.SyntaxKind.ClassDeclaration,
				ts.SyntaxKind.ClassExpression,
				ts.SyntaxKind.InterfaceDeclaration,
				ts.SyntaxKind.FunctionDeclaration,
				ts.SyntaxKind.VariableDeclaration,
				ts.SyntaxKind.TypeAliasDeclaration,
			],
		);
	}

	/** Responsibilities: _metric AST registration sequence_. **/
	public register_all(): void {
		this.register_class_metrics();
		this.register_callable_metrics();
		this.register_project_boundaries();
	}
}
