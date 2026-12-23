import {
	PYTEST_FIXTURE_NAME,
	PYTEST_MODULE_NAMES,
	PYTEST_USEFIXTURES_NAME,
	PYTHON_CLASS_PARAMETER,
	PYTHON_EXPAND_DECORATOR,
	PYTHON_PARAMETRIZE_DECORATOR,
	PYTHON_SELF_PARAMETER,
	PYTHON_SETUP_NAMES,
	PYTHON_TEST_CALLABLE_PREFIX,
} from "src/constants";
import type { PythonTestHiddenOperationsContract } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/types";
import type { PythonRuleInput } from "src/linting/types";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { RuleContract, ViolationContract } from "src/reporting_protocols";
import type { AstPythonImport } from "src/types";
import type { AstCallableNode } from "src/types";

/** Responsibilities: _hidden test scanning_, _violation reporting_. **/
export class PythonTestHiddenOperations implements PythonTestHiddenOperationsContract {
	private readonly _input: PythonRuleInput;
	private readonly _rule: RuleContract;
	private readonly _violations: ViolationContract[];

	/** Responsibilities: _pytest fixture import aliases_. **/
	private add_import_aliases(item: AstPythonImport, aliases: Set<string>): void {
		if (item.kind === "import") {
			for (const imported of item.names) {
				aliases.add(`${imported.alias || imported.name}.${PYTEST_FIXTURE_NAME}`);
			}
			return;
		}
		if (item.kind === "from") {
			for (const imported of item.names) {
				if (imported.name === PYTEST_FIXTURE_NAME) {
					aliases.add(imported.alias || imported.name);
				}
			}
		}
	}

	/** Responsibilities: _pytest fixture import aliases_. **/
	private fixture_aliases(): Set<string> {
		const imports = this._input.source.python_imports;
		const aliases = new Set<string>();
		const pytest_imported = imports.some((item) => item.kind === "import" && PYTEST_MODULE_NAMES.has(item.module));
		for (const item of imports) {
			if (PYTEST_MODULE_NAMES.has(item.module)) {
				this.add_import_aliases(item, aliases);
			}
		}
		if (pytest_imported) {
			aliases.add(PYTEST_FIXTURE_NAME);
		}
		return aliases;
	}

	/** Responsibilities: _injected test parameter detection_. **/
	private has_injected_arg(test_callable: AstCallableNode): boolean {
		const untyped_parameters = test_callable.signature.untyped_parameters;
		const typed_parameters = test_callable.signature.typed_arguments.map((argument) => argument.name);
		const parameters = untyped_parameters.concat(typed_parameters);
		return parameters.some((name) => name !== PYTHON_SELF_PARAMETER && name !== PYTHON_CLASS_PARAMETER);
	}

	/** Responsibilities: _hidden test callable classification_. **/
	private hidden_callable(candidate: AstCallableNode, fixture_names: ReadonlySet<string>): boolean {
		const decorators = candidate.declaration.decorators;
		const has_fixture = decorators.some((name) => fixture_names.has(name) || name === PYTEST_USEFIXTURES_NAME);
		const is_lifecycle = PYTHON_SETUP_NAMES.has(candidate.identity.name);
		const is_named_test = candidate.identity.name.startsWith(PYTHON_TEST_CALLABLE_PREFIX) && !candidate.identity.nested;
		const is_helper = !is_named_test;
		const is_parameterized =
			decorators.includes(PYTHON_PARAMETRIZE_DECORATOR) || decorators.includes(PYTHON_EXPAND_DECORATOR);
		const needs_injected_check = is_named_test && !is_parameterized;
		const injected_parameter = needs_injected_check && this.has_injected_arg(candidate);
		return [has_fixture, is_lifecycle, is_helper, injected_parameter].some(Boolean);
	}

	/** Responsibilities: _shared test state locations_. **/
	private shared_lines(): Set<number> {
		const lines = new Set<number>();
		for (const symbol of this._input.operations.named_symbols) {
			if (symbol.is_module_variable || symbol.is_module_constant) {
				lines.add(symbol.line + 1);
			}
		}
		for (const class_node of this._input.source.classes) {
			for (const field of class_node.field_analysis.fields) {
				if (field.class_scope || field.class_variable) {
					lines.add(field.line + 1);
				}
			}
		}
		return lines;
	}

	/** Responsibilities: _hidden operation source locations_. **/
	private operation_lines(): number[] {
		const lines = this.shared_lines();
		const fixture_names = this.fixture_aliases();
		for (const candidate of this._input.operations.callables) {
			if (this.hidden_callable(candidate, fixture_names)) {
				lines.add(candidate.identity.start + 1);
			}
		}
		return Array.from(lines).sort((left, right) => left - right);
	}

	/** Responsibilities: _hidden operation detector state_. **/
	public constructor(input: PythonRuleInput) {
		this._input = input;
		this._rule = new DiagnosticRule("test-hidden-operations");
		const file = input.file_name.value();
		this._violations = this.operation_lines().map((line) => this._rule.violation(file, line));
	}

	/** Responsibilities: _hidden operation violations_. **/
	public violations(): ViolationContract[] {
		if (this._violations.length === 0) {
			return [];
		}
		return this._violations.slice();
	}
}
