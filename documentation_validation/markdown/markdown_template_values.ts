import { MARKDOWN_LOOP_OBJECT_ERROR, MARKDOWN_LOOP_VALUE_ERROR } from "documentation_validation/constants";
import { BoundaryFailureCategory } from "src/analysis_protocols";
import type { SystemFailureClassificationContract } from "src/analysis_protocols";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";

/** Responsibilities: _Markdown loop value ownership_, _placeholder binding_. **/
export class MarkdownTemplateValues {
	private readonly _boundary_failures: SystemFailureClassificationContract;
	private readonly _variable: string;
	private readonly _values_literal: string;

	/** Responsibilities: _JSON loop value encoding_. **/
	private encoded_values(): string[] {
		const json_adapter = new NodeRuntimeAdapter();
		let parsed: unknown;
		try {
			parsed = json_adapter.decode(this._values_literal);
		} catch (error) {
			if (!this._boundary_failures.check(String(error), BoundaryFailureCategory.JsonParse)) {
				throw error;
			}
			throw new Error(`Markdown loop values must be a JSON array of strings, numbers, or booleans: ${String(error)}`);
		}
		if (!Array.isArray(parsed)) {
			throw new Error("Markdown loop values must be a JSON array.");
		}
		return parsed.map((item) => json_adapter.encode(item));
	}

	/** Responsibilities: _single loop item bindings_. **/
	private item_bindings(item_json: string): ReadonlyMap<string, string> {
		const json_adapter = new NodeRuntimeAdapter();
		if (item_json === "null") {
			throw new Error(MARKDOWN_LOOP_VALUE_ERROR);
		}
		if (item_json.startsWith("[")) {
			throw new Error(MARKDOWN_LOOP_VALUE_ERROR);
		}
		if (!item_json.startsWith("{")) {
			return new Map([[this._variable, String(json_adapter.decode(item_json))]]);
		}
		return this.object_bindings(item_json);
	}

	/** Responsibilities: _object loop property bindings_. **/
	private object_bindings(item_json: string): ReadonlyMap<string, string> {
		const json_adapter = new NodeRuntimeAdapter();
		const item = json_adapter.decode(item_json);
		if (item === null || typeof item !== "object" || Array.isArray(item)) {
			throw new Error(MARKDOWN_LOOP_OBJECT_ERROR);
		}
		const bindings = new Map<string, string>([[this._variable, item_json]]);
		for (const [name, property] of Object.entries(item)) {
			const property_json = json_adapter.encode(property);
			this.append_property_binding(bindings, name, property_json);
		}
		return bindings;
	}

	/** Responsibilities: _object property map update_. **/
	private append_property_binding(bindings: Map<string, string>, name: string, property_json: string): void {
		const json_adapter = new NodeRuntimeAdapter();
		if (!/^[A-Za-z_][A-Za-z0-9_]*$/u.test(name)) {
			throw new Error(MARKDOWN_LOOP_OBJECT_ERROR);
		}
		if (property_json === "null") {
			throw new Error(MARKDOWN_LOOP_OBJECT_ERROR);
		}
		if (property_json.startsWith("[") || property_json.startsWith("{")) {
			throw new Error(MARKDOWN_LOOP_OBJECT_ERROR);
		}
		bindings.set(`${this._variable}.${name}`, String(json_adapter.decode(property_json)));
	}

	/** Responsibilities: _single loop iteration substitution_. **/
	private render_iteration(body: string, bindings: ReadonlyMap<string, string>): string {
		let rendered = body;
		for (const [name, value] of bindings) {
			const escaped_name = name.replaceAll(".", "\\.");
			const placeholder = new RegExp(`\\{\\{\\s*${escaped_name}\\s*\\}\\}`, "gu");
			rendered = rendered.replace(placeholder, () => value);
		}
		return rendered;
	}

	/** Responsibilities: _loop value source initialization_. **/
	public constructor(values_literal: string, variable: string, boundary_failures: SystemFailureClassificationContract) {
		this._values_literal = values_literal;
		this._variable = variable;
		this._boundary_failures = boundary_failures;
	}

	/** Responsibilities: _loop iteration bindings_. **/
	public bindings(): readonly ReadonlyMap<string, string>[] {
		return this.encoded_values().map((item) => this.item_bindings(item));
	}

	/** Responsibilities: _rendered loop iterations_. **/
	public render(body: string): string {
		return this.bindings()
			.map((bindings) => this.render_iteration(body, bindings))
			.join("");
	}
}
