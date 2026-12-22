import { MIN_FILE_LINES, TEST_PATH_SUFFIXES } from "src/constants";
import { ProjectSourcePython } from "src/core/project-source/project_source_python";
import { DirectoryCommentSegments } from "src/core/support/directory_comment_segments";
import { RULE_IDS } from "src/linting/constants";
import { Declarations } from "src/linting/orchestration/runtime/python/coding_rules/collectors/declarations";
import type { PythonAstFileRuleAssemblyRequest } from "src/linting/orchestration/runtime/python/coding_rules/collectors/types";
import type { PythonOperationInput, PythonProjectTypeNames, PythonRuleInput } from "src/linting/types";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { LintFileNameContract } from "src/project_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import { ClassRules } from "src/rules/classes/class_rules";
import { IMPORT_RULE_IDS } from "src/rules/constants";
import { MixCollection } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/mix_collection";
import type { LintStageTimerContract, SyntaxContract, TestPathSyntaxContract } from "src/shared_services_protocols";
import { TestPathSyntax } from "src/test_path_syntax";
import type { AstClassNode, AstPythonImport, NormalizedAstFile } from "src/types";
import type { AstCallableNode } from "src/types";
import { TestPathKind } from "src/types";

/** Responsibilities: _Python rule input assembly_, _class diagnostics_, _import diagnostics_. **/
export class PythonAstFileRuleAssembly {
	private readonly _declarations: Declarations;
	private readonly _ast: NormalizedAstFile;
	private readonly _source_text: string;
	private readonly _file_name: LintFileNameContract;
	private readonly _source_file: string;
	private readonly _lines: string[];
	private readonly _project_class_names: ReadonlySet<string>;
	private readonly _project_protocol_names: ReadonlySet<string>;
	private readonly _project_type_names: ReadonlySet<string>;
	private readonly _project_alias_names: ReadonlySet<string>;
	private readonly _production_import_names: ReadonlySet<string>;
	private readonly _class_nodes: readonly AstClassNode[];
	private readonly _class_rules: ClassRules;
	private readonly _stage_timer: LintStageTimerContract;
	private readonly _test_path_syntax: TestPathSyntaxContract;
	private readonly _violations: ViolationContract[];
	private readonly _syntax: SyntaxContract;

	/** Responsibilities: _mixed module violation collection_. **/
	private append_mixed_violations(): void {
		this._stage_timer.measure("rule.mixed-module.python", () => {
			const mix_collection = new MixCollection(
				this._file_name,
				this._class_nodes,
				this.module_functions(),
				new DiagnosticRule(RULE_IDS.mixed_module),
			);
			mix_collection.append_mix_violations(this._violations);
		});
	}

	/** Responsibilities: _module function selection_. **/
	private module_functions(): readonly AstCallableNode[] {
		const functions = this._ast.source.functions;
		const module_functions: AstCallableNode[] = [];
		for (const callable of functions) {
			if (callable.identity.nested) {
				continue;
			}
			module_functions.push(callable);
		}
		return module_functions;
	}

	/** Responsibilities: _Python operation analysis data_. **/
	private operations(): PythonOperationInput {
		const methods = this._class_nodes.flatMap((node) => node.structure.methods);
		const source = this._ast.source;
		const references = this._ast.references;
		const control_flow = this._ast.control_flow;
		return {
			callables: source.functions.concat(methods),
			methods,
			attribute_accesses: references.attribute_accesses,
			private_accesses: control_flow.private_accesses ?? [],
			repeated_branches: control_flow.repeated_branches ?? [],
			functions: source.functions,
			parse_issues: source.parse_issues,
			named_symbols: references.named_symbols,
			symbol_references: references.symbol_references,
		};
	}

	/** Responsibilities: _Python project type names_. **/
	private project_names(): PythonProjectTypeNames {
		return {
			classes: this._project_class_names,
			protocols: this._project_protocol_names,
			types: this._project_type_names,
			type_aliases: this._project_alias_names,
		};
	}

	/** Responsibilities: _Python import syntax records_. **/
	private python_imports(): AstPythonImport[] {
		const imports = this._ast.source.python_imports;
		if (imports === undefined) {
			return [];
		}
		return imports;
	}

	/** Responsibilities: _short class diagnostic suppression_. **/
	private short_class_suppressed(): boolean {
		const classes = this._class_nodes.filter(
			(node) => !node.classification.type_contract && !node.classification.protocol,
		);
		if (classes.length < 2) {
			return false;
		}
		const directory_comment_segments = new DirectoryCommentSegments("/*", "*/", "#", "//");
		const docstring_spans = this._ast.module_declarations.docstring_spans ?? [];
		return directory_comment_segments.count_code_lines(this._lines.join("\n"), true, docstring_spans) < MIN_FILE_LINES;
	}

	/** Responsibilities: _Python import diagnostics_. **/
	private append_import_declarations(): void {
		const file = this._file_name.value();
		const python_imports = this.python_imports();
		this._declarations.append_prefix_violations(this._violations, file, this._ast.source.functions, python_imports);
		for (const issue of this._ast.source.import_issues) {
			const rule_id = IMPORT_RULE_IDS[issue.kind];
			if (rule_id === undefined) {
				throw new Error(`Unknown import issue kind "${issue.kind}".`);
			}
			const rule = new DiagnosticRule(rule_id);
			this._violations.push(rule.violation(file, issue.line + 1));
		}
	}

	/** Responsibilities: _Python rule assembly initialization_. **/
	public constructor(request: PythonAstFileRuleAssemblyRequest) {
		this._violations = [];
		this._syntax = request.syntax;
		this._class_rules = new ClassRules(
			{
				root: "",
				files: new Set(),
				resolver: new ProjectSourcePython("", request.import_index),
			},
			request.path_adapter,
		);
		this._declarations = new Declarations(new DiagnosticRule("class-like-prefix"));
		this._ast = request.ast;
		this._source_text = request.input.text;
		this._file_name = request.input.file_name;
		this._source_file = request.input.source_file;
		this._lines = this._syntax.split_lines(request.input.text);
		this._project_class_names = request.input.python_class_names;
		this._project_protocol_names = request.input.project_protocol_names;
		this._project_type_names = request.input.project_type_names;
		this._project_alias_names = request.input.project_alias_names;
		this._production_import_names = request.production_import_names;
		this._class_nodes = request.ast.source.classes;
		this._stage_timer = request.stage_timer;
		this._test_path_syntax = new TestPathSyntax(TEST_PATH_SUFFIXES);
	}

	/** Responsibilities: _basic Python class diagnostics_. **/
	public append_class_basics(): void {
		const file = this._file_name.value();
		const module_functions = this._ast.source.functions;
		const class_indexes = this._class_nodes
			.filter((node) => !node.classification.type_contract && !node.classification.protocol)
			.map((node) => node.identity.start);
		this._class_rules.append_python_classes({
			violations: this._violations,
			file,
			lines: this._lines,
			parsed_indexes: class_indexes,
			has_module_functions: module_functions.length > 0,
			has_implementation_classes: class_indexes.length > 0,
			test_file: this._test_path_syntax.classify(file).has(TestPathKind.TestFile),
			type_declarations: this._ast.references.type_declarations,
		});
		this.append_mixed_violations();
	}

	/** Responsibilities: _contract field diagnostics_. **/
	public append_contract_fields(): void {
		this._stage_timer.measure("rule.public-field-on-contract-implementation.python", () => {
			const rule = new DiagnosticRule("public-field-on-contract-implementation");
			for (const class_node of this._class_nodes) {
				const implements_protocol = class_node.structure.base_class_names.some((name) =>
					this._project_protocol_names.has(name),
				);
				if (!implements_protocol) {
					continue;
				}
				for (const field of class_node.field_analysis.fields) {
					if (field.visibility !== "public") {
						continue;
					}
					this._violations.push(rule.violation(this._file_name.value(), field.line));
				}
			}
		});
	}

	/** Responsibilities: _Python rule input assembly_. **/
	public prepare_input(): PythonRuleInput {
		this.append_class_basics();
		this.append_contract_fields();
		this.append_import_declarations();
		const ast = this._ast;
		return {
			violations: this._violations,
			file_name: this._file_name,
			source_file: this._source_file,
			source: {
				text: this._source_text,
				classes: ast.source.classes,
				type_declarations: ast.references.type_declarations,
				functions: ast.source.functions,
				reference_aliases: ast.references.reference_aliases,
				python_imports: this.python_imports(),
			},
			operations: this.operations(),
			project: {
				...this.project_names(),
				suppress_short_class: this.short_class_suppressed(),
				production_import_names: this._production_import_names,
			},
		};
	}
}
