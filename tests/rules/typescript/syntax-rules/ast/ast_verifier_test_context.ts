import type { ASTNodeVerificationContract, ASTVerifierContract } from "src/ast_verifier_protocols";
import type { SourceFileAst } from "src/linting/orchestration/runtime/file_linting/source_file_ast";
import { TypeScriptNodeRuleContext } from "src/linting/orchestration/runtime/typescript/type_script_node_rule_context";
import type {
	RuleContextContract,
	RuleContextState,
	RuleNodeDiagnosticContextContract,
	TypeScriptRuleScopeContract,
} from "src/linting/types";
import { AstPropertyBindingIndex } from "src/model/ast/ast_property_binding_index";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { ProjectSourceAnalysisOptionsContract } from "src/project_analysis_types";
import type { ViolationContract } from "src/reporting_protocols";
import type { TypeScriptBoundaryRuleAppender } from "src/rules/typescript/syntax-rules/types/type_script_boundary_rule_appender";
import type { LintSourceRecordData } from "src/source_types";
import type { CallableTypeScriptRuleOperation, TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import { ASTVerifierTestSource } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_source";
import type {
	ASTVerifierTestContextInput,
	ASTVerifierTestSourceSnapshot,
} from "tests/rules/typescript/syntax-rules/ast/types";
import ts from "typescript";

/** Responsibilities: _file source selection_, _AST rule execution_, _diagnostic collection_, _node visitation_. **/
export class ASTVerifierTestContext
	implements RuleContextContract, ASTNodeVerificationContract, TypeScriptRuleScopeContract
{
	private readonly _source_file: ts.SourceFile;
	private readonly _source_record: LintSourceRecordData;
	private readonly _source_snapshot: ASTVerifierTestSourceSnapshot;
	private readonly _source: ASTVerifierTestSource;
	private readonly _violations: ViolationContract[];
	private readonly _visited_nodes: ts.Node[];
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _property binding dependency creation_. **/
	private property_binding_index(): AstPropertyBindingIndex {
		return new AstPropertyBindingIndex(this._ast_adapters);
	}

	/** Responsibilities: _AST test context initialization_. **/
	public constructor(input: ASTVerifierTestContextInput) {
		this._violations = [];
		this._visited_nodes = [];
		this._ast_adapters = input.ast_adapters;
		this._source = new ASTVerifierTestSource(
			input.source_file,
			input.project_names,
			this,
			this.property_binding_index(),
			input.map_cache,
			input.stage_timer,
			this._ast_adapters.declarations.named,
		);
		const source_snapshot = this._source.snapshot();
		this._source_snapshot = source_snapshot;
		this._source_file = source_snapshot.source_file;
		this._source_record = source_snapshot.source_record;
	}

	/** Responsibilities: _file scope classification_. **/
	public project_scope(): boolean {
		return false;
	}

	/** Responsibilities: _invalid project analysis access_. **/
	public project_analysis(): ProjectSourceAnalysisOptionsContract {
		throw new Error("AST verifier test context has file scope only.");
	}

	/** Responsibilities: _file source selection_. **/
	public source_files(language: LintSourceRecordData["language"]): readonly LintSourceRecordData[] {
		if (this._source_record.language !== language) {
			return [];
		}
		return [this._source_record];
	}

	/** Responsibilities: _boundary rule execution_. **/
	public append_calls(appender: TypeScriptBoundaryRuleAppender): void {
		for (const statement of this._source_file.statements) {
			if (ts.isExpressionStatement(statement) && ts.isCallExpression(statement.expression)) {
				appender.append(statement.expression, this);
			}
		}
	}

	/** Responsibilities: _whole-file AST verifier execution_. **/
	public append_tree(node_rules: ASTVerifierContract): void {
		node_rules.verify_source_file({
			source_root: this._source_file,
			context: this,
			stage_timer: this.state().analysis.stage_timer,
		});
	}

	/** Responsibilities: _diagnostic identifier access_. **/
	public rule_ids(): readonly string[] {
		return this._violations.map((violation) => violation.rule_id());
	}

	/** Responsibilities: _diagnostic source locations_. **/
	public violations(): readonly ViolationContract[] {
		return this._violations;
	}

	/** Responsibilities: _rule context state access_. **/
	public state(): RuleContextState {
		return this._source.state(this._source_snapshot);
	}

	/** Responsibilities: _lint source AST access_. **/
	public source_ast(): SourceFileAst {
		return this._source.source_ast(this._source_snapshot);
	}

	/** Responsibilities: _node-scoped test diagnostics_. **/
	public for_node(node: ts.Node): RuleNodeDiagnosticContextContract {
		return new TypeScriptNodeRuleContext(
			node,
			this._source_file.fileName,
			this._source_file,
			this._violations,
			this.state().analysis.stage_timer,
		);
	}

	/** Responsibilities: _precomputed violation collection_. **/
	public append_violation(violation: ViolationContract): void {
		this._violations.push(violation);
	}

	/** Responsibilities: _uncached test rule execution_. **/
	public cached_rule_results(_rule: string, _node: ts.Node, operation: CallableTypeScriptRuleOperation): boolean {
		operation();
		return true;
	}

	/** Responsibilities: _AST node visitation_. **/
	public append_visited_node(node: ts.Node): void {
		if (ts.isIdentifier(node)) {
			this._visited_nodes.push(node);
		}
	}

	/** Responsibilities: _AST traversal observation_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		this.append_visited_node(request.node);
	}

	/** Responsibilities: _AST visitation records_. **/
	public visited_nodes(): readonly ts.Node[] {
		return this._visited_nodes;
	}
}
