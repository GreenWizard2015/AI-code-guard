import type { NamingValidationContract } from "src/analysis_protocols";
import { TYPE_FIELD_SYMBOL_KIND } from "src/constants";
import { METRIC_KIND_FUNCTION } from "src/constants";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { ViolationContract } from "src/reporting_protocols";
import { RuleParameters } from "src/rule_parameters";
import type { NamedLine, NamedSymbol } from "src/types";
import type { AstClassNode } from "src/types";
import { RuleParameterName } from "src/types";

/** Responsibilities: _symbol naming policy_, _type declaration naming_. **/
export class NamingSymbolRules {
	private readonly _file: string;
	private readonly _naming_validation: NamingValidationContract;

	/** Responsibilities: _leading underscore name policy_. **/
	private leading_underscore_allowed(symbol_name: string, symbol_kind: string, visibility: string): boolean {
		if (!symbol_name.startsWith("_")) {
			return true;
		}
		if (/^_+$/u.test(symbol_name) || symbol_kind === "field" || symbol_kind === TYPE_FIELD_SYMBOL_KIND) {
			return true;
		}
		if (symbol_kind !== "method") {
			return false;
		}
		if (/^__.*__$/u.test(symbol_name)) {
			return true;
		}
		return visibility === "private";
	}

	/** Responsibilities: _external method classification_. **/
	private external_method(
		symbol_kind: string,
		method_name: string,
		line: number,
		external_class_nodes: readonly AstClassNode[],
	): boolean {
		if (symbol_kind !== "method") {
			return false;
		}
		return external_class_nodes.some(
			(class_node) =>
				class_node.classification.extends_external_class &&
				class_node.structure.methods.some(
					(method) => method.identity.name === method_name && method.identity.start === line,
				),
		);
	}

	/** Responsibilities: _private symbol diagnosis_. **/
	private private_symbol_violation(symbol: NamedSymbol): ViolationContract {
		let label: string = symbol.kind;
		if (symbol.kind === METRIC_KIND_FUNCTION) {
			if (symbol.is_module_function) {
				label = "module function";
			} else {
				label = METRIC_KIND_FUNCTION;
			}
		} else if (symbol.kind === "method") {
			label = `${symbol.visibility} method`;
		}
		const rule = new DiagnosticRule("naming-private");
		const parameters = new RuleParameters(
			new Map<RuleParameterName, string>([
				[RuleParameterName.Label, label],
				[RuleParameterName.Name, symbol.name],
			]),
		);
		return rule.parameterized_violation(this._file, symbol.line + 1, parameters);
	}

	/** Responsibilities: _symbol rule initialization_. **/
	public constructor(file: string, naming_validation: NamingValidationContract) {
		this._file = file;
		this._naming_validation = naming_validation;
	}

	/** Responsibilities: _symbol naming diagnostics_. **/
	public append_symbol(
		violations: ViolationContract[],
		symbol: NamedSymbol,
		method_owner_classes: readonly AstClassNode[],
	): void {
		if (this.external_method(symbol.kind, symbol.name, symbol.line, method_owner_classes)) {
			return;
		}
		if (!this.leading_underscore_allowed(symbol.name, symbol.kind, symbol.visibility)) {
			violations.push(this.private_symbol_violation(symbol));
			return;
		}
		if (!symbol.is_module_constant && !symbol.is_module_variable) {
			this._naming_validation.append_standard_violation(violations, symbol);
		}
	}

	/** Responsibilities: _type declaration naming diagnostics_. **/
	public append_type_violation(violations: ViolationContract[], declaration: NamedLine): void {
		if (!this.leading_underscore_allowed(declaration.name, "type", "public")) {
			const rule = new DiagnosticRule("naming-private");
			const parameters = new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Label, "type"],
					[RuleParameterName.Name, declaration.name],
				]),
			);
			violations.push(rule.parameterized_violation(this._file, declaration.line + 1, parameters));
			return;
		}
		this._naming_validation.append_type_violation(violations, declaration);
	}
}
