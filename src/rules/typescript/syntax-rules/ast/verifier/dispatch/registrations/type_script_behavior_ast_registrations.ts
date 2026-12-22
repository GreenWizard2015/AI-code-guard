import type { ASTVerifierRegistrationContract } from "src/ast_verifier_protocols";
import { TYPE_SCRIPT_CALLABLE_BODY_KINDS } from "src/constants";
import { PointlessAssignments } from "src/rules/typescript/syntax-rules/ast/verifier/callable-analysis/assignment/pointless_assignments";
import { TypeScriptAssignmentAnalysis } from "src/rules/typescript/syntax-rules/ast/verifier/callable-analysis/assignment/type_script_assignment_analysis";
import { TypeScriptStateRules } from "src/rules/typescript/syntax-rules/ast/verifier/class-state/type_script_state_rules";
import { TypeScriptImportRules } from "src/rules/typescript/syntax-rules/ast/verifier/declaration-rules/import-boundaries/type_script_import_rules";
import { NamingIndexAnalysis } from "src/rules/typescript/syntax-rules/ast/verifier/declaration-rules/naming/naming_index_analysis";
import { TypeScriptModuleDeclarationNaming } from "src/rules/typescript/syntax-rules/ast/verifier/declaration-rules/naming/type_script_module_declaration_naming";
import { TypeScriptErrorRules } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_error_rules";
import { TypeScriptNamingRules } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/naming/type_script_naming_rules";
import { UnboundedRetryLoop } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/unbounded_retry_loop";
import { ConcreteCollaboratorCreation } from "src/rules/typescript/syntax-rules/types/collaborators/concrete_collaborator_creation";
import { ConstructorScopeDeclarationIndex } from "src/rules/typescript/syntax-rules/types/collaborators/constructor_scope_declaration_index";
import { HiddenConstructorDependency } from "src/rules/typescript/syntax-rules/types/collaborators/hidden_constructor_dependency";
import { TypeScriptProjectClassBindings } from "src/rules/typescript/syntax-rules/types/collaborators/type_script_project_class_bindings";
import { ZeroArgumentConstructorScopeBindings } from "src/rules/typescript/syntax-rules/types/collaborators/zero_argument_constructor_scope_bindings";
import { FiniteVariantMapping } from "src/rules/typescript/syntax-rules/types/finite_variants/finite_variant_mapping";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _behavior rule registration_, _declaration rule registration_. **/
export class TypeScriptBehaviorAstRegistrations {
	private readonly _registry: ASTVerifierRegistrationContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _callable assignment registration_. **/
	private register_assignment_rules(): void {
		const assignment_analysis = new TypeScriptAssignmentAnalysis(
			new Set([ts.SyntaxKind.ArrowFunction, ts.SyntaxKind.FunctionExpression]),
			this._ast_adapters.typescript,
		);
		this._registry.register(
			new PointlessAssignments(assignment_analysis, this._ast_adapters.typescript),
			TYPE_SCRIPT_CALLABLE_BODY_KINDS,
		);
	}

	/** Responsibilities: _collaborator creation registration_. **/
	private register_collaborator_rules(): void {
		this._registry.register(new ConcreteCollaboratorCreation(this._ast_adapters), [ts.SyntaxKind.NewExpression]);
		const scope_declarations = new ConstructorScopeDeclarationIndex(this._ast_adapters);
		const scope_adapters = {
			callables: this._ast_adapters.declarations.callables,
			members: this._ast_adapters.declarations.members,
			named_declarations: this._ast_adapters.declarations.named,
			expression_shape: this._ast_adapters.expressions.shape,
			module_bindings: this._ast_adapters.module_analysis.module_bindings,
		};
		const scope_bindings = new ZeroArgumentConstructorScopeBindings(scope_declarations, scope_adapters);
		const project_class_bindings = new TypeScriptProjectClassBindings(scope_bindings, this._ast_adapters);
		this._registry.register(new HiddenConstructorDependency(project_class_bindings, this._ast_adapters), [
			ts.SyntaxKind.NewExpression,
		]);
	}

	/** Responsibilities: _finite type mapping registration_. **/
	private register_variant_rules(): void {
		this._registry.register(new FiniteVariantMapping(this._ast_adapters.typescript), [
			ts.SyntaxKind.SwitchStatement,
			ts.SyntaxKind.TypeAliasDeclaration,
			ts.SyntaxKind.EnumDeclaration,
			ts.SyntaxKind.InterfaceDeclaration,
		]);
	}

	/** Responsibilities: _state failure rule registration_. **/
	private register_state_failure(): void {
		this._registry.register(new TypeScriptStateRules(this._ast_adapters), [
			ts.SyntaxKind.ClassDeclaration,
			ts.SyntaxKind.InterfaceDeclaration,
			ts.SyntaxKind.GetAccessor,
			ts.SyntaxKind.SetAccessor,
			ts.SyntaxKind.PropertyDeclaration,
		]);
		this._registry.register(new TypeScriptErrorRules(this._ast_adapters), [ts.SyntaxKind.CatchClause]);
		this._registry.register(new UnboundedRetryLoop(this._ast_adapters.typescript), [ts.SyntaxKind.WhileStatement]);
	}

	/** Responsibilities: _behavior registration destination_. **/
	public constructor(registry: ASTVerifierRegistrationContract, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._registry = registry;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _control rule registration_. **/
	public register_control_rules(): void {
		this.register_assignment_rules();
		this.register_variant_rules();
		this.register_collaborator_rules();
		this.register_state_failure();
	}

	/** Responsibilities: _declaration name registration_. **/
	public register_name_rules(): void {
		const { _registry: registry } = this;
		registry.register(new TypeScriptModuleDeclarationNaming(this._ast_adapters), [ts.SyntaxKind.VariableDeclaration]);
		registry.register(new TypeScriptNamingRules(new NamingIndexAnalysis(), this._ast_adapters), [
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.MethodSignature,
			ts.SyntaxKind.PropertyDeclaration,
			ts.SyntaxKind.PropertySignature,
			ts.SyntaxKind.Parameter,
			ts.SyntaxKind.VariableDeclaration,
			ts.SyntaxKind.ImportClause,
			ts.SyntaxKind.ImportSpecifier,
			ts.SyntaxKind.NamespaceImport,
			ts.SyntaxKind.ClassDeclaration,
			ts.SyntaxKind.ClassExpression,
			ts.SyntaxKind.InterfaceDeclaration,
			ts.SyntaxKind.TypeAliasDeclaration,
			ts.SyntaxKind.EnumDeclaration,
		]);
	}

	/** Responsibilities: _source import registration_. **/
	public register_import_rules(): void {
		const { _registry: registry } = this;
		registry.register(new TypeScriptImportRules(this._ast_adapters), [
			ts.SyntaxKind.ImportDeclaration,
			ts.SyntaxKind.ImportEqualsDeclaration,
			ts.SyntaxKind.CallExpression,
			ts.SyntaxKind.ImportType,
		]);
	}

	/** Responsibilities: _behavior AST registration sequence_. **/
	public register_all(): void {
		this.register_control_rules();
		this.register_name_rules();
		this.register_import_rules();
	}
}
