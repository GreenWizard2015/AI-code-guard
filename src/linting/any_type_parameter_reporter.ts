import { DiagnosticRule } from "src/model/diagnostic_rule";
import { RuleParameters } from "src/rule_parameters";
import type { AnyTypeParameterDiagnosticsContext } from "src/shared_services_protocols";
import { RuleParameterName } from "src/types";

/** Responsibilities: _parameter type diagnostics_, _TypeScript unknown type reporting_. **/
export class AnyTypeParameterReporter {
	private readonly _context: AnyTypeParameterDiagnosticsContext;
	private readonly _resolved_type: string;

	/** Responsibilities: _parameter reporting state_. **/
	public constructor(context: AnyTypeParameterDiagnosticsContext, resolved_type: string) {
		this._context = context;
		this._resolved_type = resolved_type;
	}

	/** Responsibilities: _generic parameter diagnosis_. **/
	public append_generic(): void {
		const rule = new DiagnosticRule("type-info");
		this._context.violations.push(
			rule.parameterized_violation(
				this._context.file,
				this._context.line,
				new RuleParameters(
					new Map<RuleParameterName, string>([
						[RuleParameterName.Subject, `parameter "${this._context.name}"`],
						[RuleParameterName.Type, this._resolved_type],
					]),
				),
			),
		);
	}

	/** Responsibilities: _unknown parameter diagnosis_. **/
	public append_unknown(): void {
		const rule = new DiagnosticRule("typescript-unknown-parameter-type");
		const parameters = new RuleParameters(
			new Map<RuleParameterName, string>([[RuleParameterName.Name, this._context.name]]),
		);
		this._context.violations.push(rule.parameterized_violation(this._context.file, this._context.line, parameters));
	}
}
