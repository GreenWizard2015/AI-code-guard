import type { TypeScriptInstanceFileScopeContract } from "src/model/protocols";
import type { TypeScriptInstanceBindingNamesContract } from "src/model/protocols";
import type { TypeScriptInstanceFileIdentityContract } from "src/model/protocols";
import type { TypeScriptInstanceLookup } from "src/model/types";
import type ts from "typescript";

/** Responsibilities: _lexical names_, _class scope_. **/
export class TypeScriptInstanceFileScope implements TypeScriptInstanceFileScopeContract {
	private readonly _values: Map<string, { declaration: ts.Node; file: string; class_name: string }[]>;
	private readonly _declaration_names: TypeScriptInstanceBindingNamesContract;
	private readonly _file_identity: TypeScriptInstanceFileIdentityContract;

	/** Responsibilities: _position-matched instance file_. **/
	private binding_file(
		bindings: readonly { declaration: ts.Node; file: string }[],
		binding_reference: ts.Node,
	): TypeScriptInstanceLookup {
		const reference_start = binding_reference.getStart(binding_reference.getSourceFile());
		let file: TypeScriptInstanceLookup = { bound: false, value: "" };
		for (const binding of bindings) {
			const declaration_start = binding.declaration.getStart(binding.declaration.getSourceFile());
			if (declaration_start <= reference_start) {
				file = { bound: true, value: binding.file };
			}
		}
		return file;
	}

	/** Responsibilities: _instance binding storage_. **/
	private append_binding(binding_name: string, declaration_node: ts.Node, file: string, class_name: string): void {
		let bindings = this._values.get(binding_name);
		if (bindings === undefined) {
			bindings = [];
			this._values.set(binding_name, bindings);
		}
		bindings.push({ declaration: declaration_node, file, class_name });
	}

	/** Responsibilities: _scope file storage initialization_. **/
	public constructor(
		declaration_names: TypeScriptInstanceBindingNamesContract,
		file_identity: TypeScriptInstanceFileIdentityContract,
	) {
		this._values = new Map<string, { declaration: ts.Node; file: string; class_name: string }[]>();
		this._declaration_names = declaration_names;
		this._file_identity = file_identity;
	}

	/** Responsibilities: _scope local instance discovery_. **/
	public append(scope_node: ts.Node, inherited_file: string, class_name = ""): void {
		const names = this._declaration_names.names(scope_node);
		if (names.length === 0) {
			return;
		}
		let file = inherited_file;
		if (file.length === 0) {
			file = this._file_identity.file(scope_node);
		}
		for (const name of names) {
			this.append_binding(name, scope_node, file, class_name);
		}
	}

	/** Responsibilities: _scope file lookup_. **/
	public file(instance_name: string, file_reference: ts.Node): TypeScriptInstanceLookup {
		const bindings = this._values.get(instance_name);
		if (bindings === undefined) {
			return { bound: false, value: "" };
		}
		return this.binding_file(bindings, file_reference);
	}

	/** Responsibilities: _scope instance class lookup_. **/
	public class_name(class_lookup_name: string, class_reference: ts.Node): TypeScriptInstanceLookup {
		const bindings = this._values.get(class_lookup_name);
		if (bindings === undefined) {
			return { bound: false, value: "" };
		}
		const reference_start = class_reference.getStart(class_reference.getSourceFile());
		let class_name: TypeScriptInstanceLookup = { bound: false, value: "" };
		for (const binding of bindings) {
			if (binding.declaration.getStart(binding.declaration.getSourceFile()) <= reference_start) {
				class_name = { bound: true, value: binding.class_name };
			}
		}
		return class_name;
	}
}
