import type { NumericNameReportingContext } from "src/analysis_protocols";
import { TEST_PATH_SUFFIXES } from "src/constants";
import { RULE_IDS } from "src/linting/constants";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { ViolationContract } from "src/reporting_protocols";
import { NUMERIC_NAME_PATTERN, NUMERIC_NAME_RULE_ID } from "src/rules/constants";
import { NamingSymbolRules } from "src/rules/naming_symbol_rules";
import { NamingValidation } from "src/rules/typescript/syntax-rules/ast/verifier/declaration-rules/naming/naming_validation";
import type { LintStageTimerContract, TestPathSyntaxContract } from "src/shared_services_protocols";
import { TestPathSyntax } from "src/test_path_syntax";
import type { NamedLine, NamedSymbol } from "src/types";
import type { AstClassNode } from "src/types";
import { TestPathKind } from "src/types";

/** Responsibilities: _symbol names_, _name constraints_. **/
export class NamingSupport {
	private readonly _file: string;
	private readonly _symbols: readonly NamedSymbol[];
	private readonly _classes: readonly AstClassNode[];
	private readonly _type_declarations: readonly NamedLine[];
	private readonly _symbol_rules: NamingSymbolRules;
	private readonly _test_path_syntax: TestPathSyntaxContract;
	private readonly _stage_timer: LintStageTimerContract;

	/** Responsibilities: _retrieval normalization declarations lint_. **/
	private source_declarations(
		declarations: readonly NamedLine[],
		class_declarations: readonly AstClassNode[],
	): NamedLine[] {
		if (declarations.length > 0) {
			return [...declarations];
		}
		return class_declarations.map((node) => ({ name: node.identity.name, line: node.identity.start }));
	}

	/** Responsibilities: _numeric name violations_. **/
	private append_numeric_name(
		numeric_context: NumericNameReportingContext,
		candidate_name: string,
		line: number,
	): void {
		const key = `${line}:${candidate_name}`;
		if (numeric_context.reported.has(key)) {
			return;
		}
		if (!NUMERIC_NAME_PATTERN.test(candidate_name)) {
			return;
		}
		numeric_context.reported.add(key);
		const numeric_rule = new DiagnosticRule(NUMERIC_NAME_RULE_ID);
		numeric_context.violations.push(numeric_rule.violation(this._file, line + 1));
	}

	/** Responsibilities: _numeric fields_. **/
	private append_numeric_fields(field_context: NumericNameReportingContext, class_nodes: AstClassNode[]): void {
		for (const class_node of class_nodes) {
			for (const field of class_node.field_analysis.fields) {
				this.append_numeric_name(field_context, field.name, field.line);
			}
		}
	}

	/** Responsibilities: _numeric symbols_. **/
	private append_numeric_symbols(symbol_context: NumericNameReportingContext, symbols: readonly NamedSymbol[]): void {
		for (const symbol of symbols) {
			this.append_numeric_name(symbol_context, symbol.name, symbol.line);
		}
	}

	/** Responsibilities: _numeric declarations_. **/
	private append_numeric_declarations(
		declaration_context: NumericNameReportingContext,
		declarations: readonly NamedLine[],
	): void {
		for (const declaration of declarations) {
			this.append_numeric_name(declaration_context, declaration.name, declaration.line);
		}
	}

	/** Responsibilities: _naming dependency initialization_. **/
	public constructor(
		file: string,
		symbols: readonly NamedSymbol[],
		classes: readonly AstClassNode[],
		type_declarations: readonly NamedLine[],
		stage_timer: LintStageTimerContract,
	) {
		this._file = file;
		this._symbols = symbols;
		this._classes = classes;
		this._type_declarations = type_declarations;
		const naming_validation = new NamingValidation(file);
		this._symbol_rules = new NamingSymbolRules(file, naming_validation);
		this._test_path_syntax = new TestPathSyntax(TEST_PATH_SUFFIXES);
		this._stage_timer = stage_timer;
	}

	/** Responsibilities: _symbol naming diagnostics_. **/
	public append_symbol_violations(symbol_violations: ViolationContract[]): void {
		if (this._test_path_syntax.classify(this._file).has(TestPathKind.TestFile)) {
			return;
		}
		this._stage_timer.measure(`rule.${RULE_IDS.naming}`, () => {
			for (const symbol of this._symbols) {
				this._symbol_rules.append_symbol(symbol_violations, symbol, this._classes);
			}
		});
	}

	/** Responsibilities: _type declaration naming diagnostics_. **/
	public append_type_violations(type_violations: ViolationContract[]): void {
		if (this._test_path_syntax.classify(this._file).has(TestPathKind.TestFile)) {
			return;
		}
		this._stage_timer.measure(`rule.${RULE_IDS.naming_type}`, () => {
			const declarations = this.source_declarations(this._type_declarations, this._classes);
			for (const declaration of declarations) {
				this._symbol_rules.append_type_violation(type_violations, declaration);
			}
		});
	}

	/** Responsibilities: _numeric identifier diagnostics_. **/
	public append_numeric_violations(numeric_violations: ViolationContract[]): void {
		if (this._test_path_syntax.classify(this._file).has(TestPathKind.TestFile)) {
			return;
		}
		const context: NumericNameReportingContext = { violations: numeric_violations, reported: new Set<string>() };
		this._stage_timer.measure(`rule.${NUMERIC_NAME_RULE_ID}`, () => {
			this.append_numeric_symbols(context, this._symbols);
			this.append_numeric_declarations(context, this.source_declarations(this._type_declarations, this._classes));
			if (this._file.endsWith(".py")) {
				this.append_numeric_fields(context, [...this._classes]);
			}
		});
	}

	/** Responsibilities: _numeric symbol diagnostics_. **/
	public report_symbol_numbers(violations: ViolationContract[]): void {
		if (this._test_path_syntax.classify(this._file).has(TestPathKind.TestFile)) {
			return;
		}
		this._stage_timer.measure(`rule.${NUMERIC_NAME_RULE_ID}`, () => {
			this.append_numeric_symbols({ violations, reported: new Set<string>() }, this._symbols);
		});
	}

	/** Responsibilities: _numeric declaration diagnostics_. **/
	public report_declaration_numbers(violations: ViolationContract[]): void {
		if (this._test_path_syntax.classify(this._file).has(TestPathKind.TestFile)) {
			return;
		}
		this._stage_timer.measure(`rule.${NUMERIC_NAME_RULE_ID}`, () => {
			const declarations = this.source_declarations(this._type_declarations, this._classes);
			this.append_numeric_declarations({ violations, reported: new Set<string>() }, declarations);
		});
	}
}
