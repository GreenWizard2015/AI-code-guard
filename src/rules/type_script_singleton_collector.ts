import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { DiagnosticRuleContract } from "src/model/protocols";
import type { ViolationContract } from "src/reporting_protocols";
import { TypeScriptBlockInstanceCapture } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/type_script_block_instance_capture";
import { TypeScriptSingletonExpressions } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/type_script_singleton_expressions";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstTraversalAdapterProtocol,
	TypeScriptCompilerSemanticsAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstLoopStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import type { TypeScriptSingletonCollectorContract } from "src/typescript_analysis_protocols";
import type {
	TypeScriptBlockInstanceCaptureContract,
	TypeScriptSingletonExpressionsContract,
} from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _module singleton detection_, _singleton violation reporting_. **/
export class TypeScriptSingletonCollector implements TypeScriptSingletonCollectorContract {
	private readonly _file: string;
	private readonly _source_file: ts.SourceFile;
	private readonly _expressions: TypeScriptSingletonExpressionsContract;
	private readonly _block_instances: TypeScriptBlockInstanceCaptureContract;
	private readonly _loops: TypeScriptAstLoopStatementAdapterProtocol;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _compiler_semantics: TypeScriptCompilerSemanticsAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;

	/** Responsibilities: _module variable declaration collection_. **/
	private module_variables(statements: readonly ts.Statement[]): ts.VariableDeclaration[] {
		const declarations = this._block_instances.module_variables(statements);
		const module_names = this._block_instances.module_variable_names(declarations);
		for (const statement of statements) {
			if (this._loops.is_block(statement)) {
				declarations.push(...this._block_instances.escaped_variables(statement, module_names));
			}
		}
		return declarations;
	}

	/** Responsibilities: _module assignment collection_. **/
	private module_assignments(statements: readonly ts.Statement[]): ts.BinaryExpression[] {
		const assignments: ts.BinaryExpression[] = [];
		const visit = (node: ts.Node): void => {
			const is_function = this._callables.is_function_like(node);
			const is_class = this._callables.is_class_like(node);
			const is_callable_boundary = is_function || is_class;
			if (is_callable_boundary) {
				return;
			}
			if (this._expression_shape.is_binary_expression(node)) {
				const is_simple_assignment = this._compiler_semantics.simple_assignment_operator(node.operatorToken);
				const has_identifier_target = this._expression_shape.is_identifier(node.left);
				const is_identifier_assignment = is_simple_assignment && has_identifier_target;
				if (is_identifier_assignment) {
					assignments.push(node);
				}
			}
			this._traversal.for_each_child(node, visit);
		};
		for (const statement of statements) {
			visit(statement);
		}
		return assignments;
	}

	/** Responsibilities: _variable singleton violations_. **/
	private variable_violations(declarations: readonly ts.VariableDeclaration[]): ViolationContract[] {
		const rule = new DiagnosticRule("singleton");
		return declarations.flatMap((declaration) => {
			if (!this._expressions.variable(declaration)) {
				return [];
			}
			const line = this._source_file.getLineAndCharacterOfPosition(declaration.getStart(this._source_file)).line;
			return [rule.violation(this._file, line + 1)];
		});
	}

	/** Responsibilities: _assignment singleton violations_. **/
	private assignment_violations(assignments: readonly ts.BinaryExpression[]): ViolationContract[] {
		const rule = new DiagnosticRule("singleton");
		return assignments.flatMap((assignment) => {
			if (!this._expressions.initializer(assignment.right)) {
				return [];
			}
			const line = this._source_file.getLineAndCharacterOfPosition(assignment.getStart(this._source_file)).line;
			return [rule.violation(this._file, line + 1)];
		});
	}

	/** Responsibilities: _export assignment singleton violation_. **/
	private append_export_violation(
		statement: ts.Statement,
		rule: DiagnosticRuleContract,
		violations: ViolationContract[],
	): void {
		if (statement.kind !== ts.SyntaxKind.ExportAssignment) {
			return;
		}
		let singleton_expression = false;
		this._traversal.for_each_child(statement, (child) => {
			if (this._expression_wrappers.is_expression(child)) {
				const is_singleton = this._expressions.initializer(child);
				if (is_singleton) {
					singleton_expression = true;
				}
			}
		});
		if (!singleton_expression) {
			return;
		}
		const line = this._source_file.getLineAndCharacterOfPosition(statement.getStart(this._source_file)).line;
		violations.push(rule.violation(this._file, line + 1));
	}

	/** Responsibilities: _module export singleton violations_. **/
	private export_violations(): ViolationContract[] {
		const rule = new DiagnosticRule("singleton");
		const violations: ViolationContract[] = [];
		for (const statement of this._source_file.statements) {
			this.append_export_violation(statement, rule, violations);
		}
		return violations;
	}

	/** Responsibilities: _TypeScript singleton collector initialization_. **/
	public constructor(
		file: string,
		source_file: ts.SourceFile,
		local_class_names: ReadonlySet<string>,
		expression_names: ExpressionNamesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._file = file;
		this._source_file = source_file;
		this._expressions = new TypeScriptSingletonExpressions(
			source_file,
			local_class_names,
			expression_names,
			ast_adapters,
		);
		this._block_instances = new TypeScriptBlockInstanceCapture(source_file, ast_adapters);
		this._loops = ast_adapters.statements.loops;
		this._callables = ast_adapters.declarations.callables;
		this._expression_shape = ast_adapters.expressions.shape;
		this._expression_wrappers = ast_adapters.expressions.wrappers;
		this._compiler_semantics = ast_adapters.compiler.compiler_semantics;
		this._traversal = ast_adapters.compiler.traversal;
	}

	/** Responsibilities: _module variable declarations exposure_. **/
	public variables(): ts.VariableDeclaration[] {
		const declarations = this.module_variables(this._source_file.statements);
		const initialized = declarations.filter((declaration) => declaration.initializer !== undefined);
		return initialized.sort((first, second) => first.getStart(this._source_file) - second.getStart(this._source_file));
	}

	/** Responsibilities: _TypeScript singleton violations collection_. **/
	public collect(): ViolationContract[] {
		const variable_violations = this.variable_violations(this.variables());
		const assignment_violations = this.assignment_violations(this.module_assignments(this._source_file.statements));
		const export_violations = this.export_violations();
		const all_violations = [...variable_violations, ...assignment_violations, ...export_violations];
		all_violations.sort((first, second) => first.line() - second.line());
		return all_violations;
	}
}
