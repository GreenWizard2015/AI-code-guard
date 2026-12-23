import { ERROR_GROUPING_RULE_ID, TEST_PATH_SUFFIXES, TOP_LEVEL_CLASSES_RULE_ID } from "src/constants";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { PythonClassSummaryOptions } from "src/model_types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import { RuleParameters } from "src/rule_parameters";
import { ClassReferenceMetric } from "src/rules/classes/class_reference_metric";
import type { PythonClassSourceLine, PythonClassSourceLines } from "src/rules/classes/types";
import { PythonFields } from "src/rules/python/python_fields";
import type {
	LintProjectContextContract,
	LintStageTimerContract,
	TestPathSyntaxContract,
} from "src/shared_services_protocols";
import type { PythonProjectImportContext } from "src/source_types";
import { TestPathSyntax } from "src/test_path_syntax";
import type { ClassFieldFiles, NamedLine } from "src/types";
import { RuleParameterName } from "src/types";

/** Responsibilities: _class structural diagnostics_, _class metric coordination_. **/
export class ClassRules {
	private readonly _test_path_syntax: TestPathSyntaxContract;
	private readonly _class_reference_metric: ClassReferenceMetric;
	private readonly _import_context: PythonProjectImportContext;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _Python indentation count_. **/
	private indentation(indented_line: PythonClassSourceLine): number {
		let index = 0;
		while (index < indented_line.length && (indented_line[index] === " " || indented_line[index] === "\t")) {
			index += 1;
		}
		return index;
	}

	/** Responsibilities: _Python class header recognition_. **/
	private class_header(header_line: PythonClassSourceLine): boolean {
		const code = header_line.slice(this.indentation(header_line));
		if (!code.startsWith("class ")) {
			return false;
		}
		const name = code.slice(6);
		const name_characters = [...name];
		const end = name_characters.findIndex((character) => ":( \t".includes(character));
		if (end === 0) {
			return false;
		}
		if (end > 0) {
			return true;
		}
		return name.length > 0;
	}

	/** Responsibilities: _exception class indexing_. **/
	private exception_indexes(exception_summary: PythonClassSummaryOptions): number[] {
		const exception_indexes: number[] = [];
		for (const index of exception_summary.parsed_indexes) {
			const source_line = exception_summary.lines[index];
			if (source_line === undefined) {
				continue;
			}
			if (/\bclass\s+\w+\s*\([^)]*(?:Exception|BaseException|[A-Z]\w*Error)\b[^)]*\)/u.test(source_line)) {
				exception_indexes.push(index);
			}
		}
		return exception_indexes;
	}

	/** Responsibilities: _exception class index_. **/
	private exception_index(exception_summary: PythonClassSummaryOptions): number {
		if (exception_summary.has_module_functions) {
			return -1;
		}
		const exception_indexes = this.exception_indexes(exception_summary);
		if (exception_indexes.length !== 1) {
			return -1;
		}
		return exception_indexes.at(0) ?? -1;
	}

	/** Responsibilities: _implementation class indexes_. **/
	private implementation_indexes(class_summary: PythonClassSummaryOptions): number[] {
		const exception_indexes = new Set(this.exception_indexes(class_summary));
		return class_summary.parsed_indexes.filter((index) => {
			const source_line = class_summary.lines[index];
			return source_line !== undefined && !exception_indexes.has(index);
		});
	}

	/** Responsibilities: _nested class indexes_. **/
	private nested_class_indexes(class_lines: PythonClassSourceLines): number[] {
		const indexes: number[] = [];
		for (const [index, class_line] of class_lines.entries()) {
			if (this.indentation(class_line) > 0 && this.class_header(class_line)) {
				indexes.push(index);
			}
		}
		return indexes;
	}

	/** Responsibilities: _nested type indexes_. **/
	private nested_type_indexes(declaration_lines: PythonClassSourceLines, declarations: readonly NamedLine[]): number[] {
		const indexes: number[] = [];
		for (const declaration of declarations) {
			const declaration_line = declaration_lines[declaration.line];
			if (declaration_line === undefined) {
				continue;
			}
			const indentation = this.indentation(declaration_line);
			if (indentation === 0) {
				continue;
			}
			const declaration_source = declaration_line.slice(indentation);
			if (!declaration_source.startsWith("class ")) {
				indexes.push(declaration.line);
			}
		}
		return indexes;
	}

	/** Responsibilities: _exception grouping diagnostic_. **/
	private exception_grouping_info(source_path: string, index: number): ViolationContract {
		const line = index + 1;
		const rule = new DiagnosticRule(ERROR_GROUPING_RULE_ID);
		return rule.violation(source_path, line);
	}

	/** Responsibilities: _class grouping diagnostic_. **/
	private single_class_violation(source_file: string, class_indexes: number[]): ViolationContract {
		const second_class_index = class_indexes.at(1);
		if (second_class_index === undefined) {
			throw new Error("A multiple-class diagnostic requires at least two classes.");
		}
		const line = second_class_index + 1;
		const rule = new DiagnosticRule(TOP_LEVEL_CLASSES_RULE_ID);
		const parameters = new RuleParameters(
			new Map<RuleParameterName, string>([[RuleParameterName.Count, String(class_indexes.length)]]),
		);
		return rule.parameterized_violation(source_file, line, parameters);
	}

	/** Responsibilities: _exception diagnostic addition_. **/
	private append_exception_info(summary: PythonClassSummaryOptions): void {
		const exception_index = this.exception_index(summary);
		if (exception_index < 0) {
			return;
		}
		summary.violations.push(this.exception_grouping_info(summary.file, exception_index));
	}

	/** Responsibilities: _class summary diagnostics_. **/
	private append_class_summary(summary: PythonClassSummaryOptions): void {
		this.append_exception_info(summary);
		const class_indexes = this.implementation_indexes(summary);
		if (class_indexes.length <= 1) {
			return;
		}
		summary.violations.push(this.single_class_violation(summary.file, class_indexes));
	}

	/** Responsibilities: _nested class diagnostic_. **/
	private append_nested_class(
		class_file: string,
		class_lines: PythonClassSourceLines,
		violations: ViolationContract[],
	): void {
		const indexes = this.nested_class_indexes(class_lines);
		const first_index = indexes.at(0);
		if (first_index === undefined) {
			return;
		}
		const rule = new DiagnosticRule("nested-class");
		const parameters = new RuleParameters(
			new Map<RuleParameterName, string>([[RuleParameterName.Count, String(indexes.length)]]),
		);
		violations.push(rule.parameterized_violation(class_file, first_index + 1, parameters));
	}

	/** Responsibilities: _nested type diagnostic_. **/
	private append_nested_types(
		type_file: string,
		declaration_lines: PythonClassSourceLines,
		declarations: readonly NamedLine[],
		violations: ViolationContract[],
	): void {
		const indexes = this.nested_type_indexes(declaration_lines, declarations);
		const first_index = indexes.at(0);
		if (first_index === undefined) {
			return;
		}
		const rule = new DiagnosticRule("nested-type");
		const parameters = new RuleParameters(
			new Map<RuleParameterName, string>([[RuleParameterName.Count, String(indexes.length)]]),
		);
		violations.push(rule.parameterized_violation(type_file, first_index + 1, parameters));
	}

	/** Responsibilities: _shared Python project state_. **/
	public constructor(import_context: PythonProjectImportContext, path_adapter: NodePathAdapterProtocol) {
		this._test_path_syntax = new TestPathSyntax(TEST_PATH_SUFFIXES);
		this._class_reference_metric = new ClassReferenceMetric(this._test_path_syntax);
		this._import_context = import_context;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _Python-only contextual class-field diagnostics_. **/
	public python_context_fields(
		input: ClassFieldFiles,
		context: LintProjectContextContract,
		stage_timer: LintStageTimerContract,
		reporting_root: string,
	): ViolationContract[] {
		const scanner = new PythonFields(this._import_context, this._path_adapter, reporting_root);
		const context_sources = context.files();
		const references = this._class_reference_metric.language_class_refs(context_sources, "python", stage_timer);
		return [...references, ...scanner.collect_fields(input, context_sources)];
	}

	/** Responsibilities: _Python class diagnostics addition_. **/
	public append_python_classes(options: PythonClassSummaryOptions): void {
		if (!options.test_file) {
			this.append_nested_types(options.file, options.lines, options.type_declarations, options.violations);
		}
		if (!options.has_implementation_classes) {
			return;
		}
		if (!options.test_file) {
			this.append_nested_class(options.file, options.lines, options.violations);
		}
		this.append_class_summary(options);
	}
}
