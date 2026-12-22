import type { PythonCompositionImportsContract } from "src/contracts/protocols/lint_runtime_protocols";
import { RULE_IDS } from "src/linting/constants";
import { PythonClassReference } from "src/linting/orchestration/runtime/python/class-ownership/python_class_reference";
import { PythonAstFileRuleCollector } from "src/linting/orchestration/runtime/python/coding_rules/collectors/python_ast_file_rule_collector";
import type {
	PythonLintAnalysisInput,
	PythonProjectFindingContext,
	PythonScannerFileAnalysisOptions,
	PythonScannerFileAnalysisRequest,
} from "src/linting/orchestration/runtime/python/python_scanner_file_types";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { PythonProjectNames } from "src/model_types";
import type { PythonClassOwnershipStateContract } from "src/python_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import type { SyntaxContract, TestPathSyntaxContract } from "src/shared_services_protocols";
import type { PythonImportFileIndexContract, PythonImportSessionContract } from "src/source_protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { AstClassNode, AstCodingIssue, NormalizedAstFile } from "src/types";
import { TestPathKind } from "src/types";

/** Responsibilities: _Python per-file rule analysis_, _project import classification_. **/
export class PythonScannerFileAnalysis {
	private readonly _class_ownership: PythonClassOwnershipStateContract;
	private readonly _source_asts: ReadonlyMap<string, NormalizedAstFile>;
	private readonly _source_texts: ReadonlyMap<string, string>;
	private readonly _import_resolver: PythonCompositionImportsContract;
	private readonly _test_path_syntax: TestPathSyntaxContract;
	private readonly _import_session: PythonImportSessionContract;
	private readonly _import_index: PythonImportFileIndexContract;
	private readonly _syntax: SyntaxContract;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _Python per-file rule context_. **/
	private create_python_rules(
		source_file: string,
		project_class_names: ReadonlySet<string>,
		project_protocol_names: ReadonlySet<string>,
		normalized_ast: NormalizedAstFile,
	): NormalizedAstFile {
		const ast: NormalizedAstFile = {
			...normalized_ast,
			source: { ...normalized_ast.source, classes: [...normalized_ast.source.classes] },
		};
		this.mark_external_bases(source_file, ast, ast.source.classes, project_class_names);
		this.mark_protocol_implementations(source_file, ast, ast.source.classes, project_protocol_names);
		return ast;
	}

	/** Responsibilities: _external base classification_. **/
	private mark_external_bases(
		file: string,
		ast: NormalizedAstFile,
		classes: AstClassNode[],
		fallback: ReadonlySet<string>,
	): void {
		for (const [index, class_node] of classes.entries()) {
			const base_names = class_node.structure.base_class_names;
			classes[index] = {
				...class_node,
				classification: {
					...class_node.classification,
					extends_external_class: base_names.some((base) => {
						const reference = new PythonClassReference(this._class_ownership, file, ast, base, fallback);
						return !reference.project_class();
					}),
				},
			};
		}
	}

	/** Responsibilities: _project protocol classification_. **/
	private mark_protocol_implementations(
		file: string,
		ast: NormalizedAstFile,
		classes: AstClassNode[],
		fallback: ReadonlySet<string>,
	): void {
		for (const [index, class_node] of classes.entries()) {
			const interfaces = class_node.structure.base_class_names.filter((base_name) => {
				const reference = new PythonClassReference(this._class_ownership, file, ast, base_name, fallback);
				return reference.project_protocol();
			});
			if (interfaces.length > 0) {
				classes[index] = { ...class_node, structure: { ...class_node.structure, interfaces } };
			}
		}
	}

	/** Responsibilities: _top-level imported function matching_. **/
	private is_imported_function(target: NormalizedAstFile, name: string): boolean {
		for (const node of target.source.functions) {
			const has_different_name = node.identity.name !== name;
			const has_owner = node.identity.owner !== undefined && node.identity.owner.length > 0;
			if (has_different_name || has_owner || node.identity.nested) {
				continue;
			}
			return true;
		}
		return false;
	}

	/** Responsibilities: _production import classification_. **/
	private is_production_import(target_file: string, name: string): boolean {
		if (this._test_path_syntax.classify(target_file).has(TestPathKind.TestFile)) {
			return false;
		}
		const target = this._source_asts.get(target_file);
		if (target === undefined) {
			return false;
		}
		const has_project_class = target.source.classes.some((node) => node.identity.name === name);
		const has_imported_function = this.is_imported_function(target, name);
		return has_project_class || has_imported_function;
	}

	/** Responsibilities: _project import names_. **/
	private production_import_names(source_file: string): ReadonlySet<string> {
		const ast = this._source_asts.get(source_file);
		if (ast === undefined) {
			return new Set<string>();
		}
		const names = new Set<string>();
		for (const [local_name, target] of this._import_resolver.python_imports(source_file, ast.source.python_imports)) {
			if (this.is_production_import(target.file, target.name)) {
				names.add(local_name);
			}
		}
		return names;
	}

	/** Responsibilities: _project constructor findings_. **/
	private append_project_finding(
		candidate: AstCodingIssue,
		context: PythonProjectFindingContext,
	): void {
		if (candidate.kind !== "zero-argument-project-object-constructor-candidate") {
			return;
		}
		const reference = new PythonClassReference(
			this._class_ownership,
			context.input.source_file,
			context.input.normalized_ast,
			candidate.name,
			context.input.python_class_names,
		);
		if (reference.project_class()) {
			context.violations.push(context.rule.violation(context.input.file_name.value(), candidate.line + 1));
		}
	}

	/** Responsibilities: _Python file analysis initialization_. **/
	public constructor(options: PythonScannerFileAnalysisOptions) {
		this._class_ownership = options.class_ownership;
		this._source_asts = options.source_asts;
		this._source_texts = options.source_texts;
		this._import_resolver = options.import_resolver;
		this._test_path_syntax = options.test_path_syntax;
		this._import_session = options.import_session;
		this._import_index = options.import_index;
		this._syntax = options.syntax;
		this._path_adapter = options.path_adapter;
	}

	/** Responsibilities: _Python file rule collection_. **/
	public file_rule_violations(request: PythonScannerFileAnalysisRequest, names: PythonProjectNames): ViolationContract[] {
		const { input, stage_timer } = request;
		const ast = this.create_python_rules(
			input.source_file,
			names.project_class_names,
			names.project_protocol_names,
			input.normalized_ast,
		);
		const collector = new PythonAstFileRuleCollector({
			input,
			ast,
			path_adapter: this._path_adapter,
			production_import_names: this.production_import_names(input.source_file),
			stage_timer,
			import_index: this._import_index,
			project_sources: this._source_asts,
			project_source_texts: this._source_texts,
			import_session: this._import_session,
			syntax: this._syntax,
		});
		return collector.collect_violations();
	}

	/** Responsibilities: _project constructor violation reporting_. **/
	public project_constructor_violations(input: PythonLintAnalysisInput): ViolationContract[] {
		if (this._test_path_syntax.classify(input.file_name.value()).has(TestPathKind.TestFile)) {
			return [];
		}
		const context: PythonProjectFindingContext = {
			input,
			rule: new DiagnosticRule(RULE_IDS.hidden_constructor_dependency),
			violations: [],
		};
		for (const candidate of input.normalized_ast.source.coding_issues) {
			this.append_project_finding(candidate, context);
		}
		return context.violations;
	}

}
