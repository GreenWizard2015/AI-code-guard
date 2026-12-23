import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptOverloadSiblingCounts,
	TypeScriptOverloadSiblingNamesContract,
} from "src/typescript_analysis_protocols";
import type ts from "typescript";

/** Responsibilities: _overload declaration indexing_, _sibling declaration counts_. **/
export class TypeScriptOverloadSiblingNames implements TypeScriptOverloadSiblingNamesContract {
	private readonly _function_declarations: Map<string, number>;
	private readonly _implemented_methods: Set<string>;
	private readonly _interface_methods: Map<string, number>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _overload declaration count increment_. **/
	private increment(counts: Map<string, number>, name: string): void {
		const count = counts.get(name);
		if (count === undefined) {
			counts.set(name, 1);
			return;
		}
		counts.set(name, count + 1);
	}

	/** Responsibilities: _sibling overload index initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._function_declarations = new Map<string, number>();
		this._implemented_methods = new Set<string>();
		this._interface_methods = new Map<string, number>();
		this._typescript = typescript;
	}

	/** Responsibilities: _sibling overload declaration indexing_. **/
	public append(node: ts.Node): void {
		this._typescript.callable_declaration.function_declaration(node).visit(
			(function_declaration) => {
				if (function_declaration.name !== undefined) {
					this.increment(this._function_declarations, function_declaration.name.getText());
				}
			},
			() =>
				this._typescript.callable_declaration.method_declaration(node).visit(
					(method) => {
						if (method.body !== undefined && method.name !== undefined) {
							this._implemented_methods.add(method.name.getText());
						}
					},
					() =>
						this._typescript.callable_declaration.method_signature(node).visit(
							(signature) => {
								if (signature.name !== undefined) {
									this.increment(this._interface_methods, signature.name.getText());
								}
							},
							() => {
								// No action is needed when a node is not a method signature.
							},
						),
				),
		);
	}

	/** Responsibilities: _function overload count lookup_. **/
	public counts(name: string): TypeScriptOverloadSiblingCounts {
		const declared_function_count = this._function_declarations.get(name);
		let function_count = 0;
		if (declared_function_count !== undefined) {
			function_count = declared_function_count;
		}
		const declared_interface_count = this._interface_methods.get(name);
		let interface_count = 0;
		if (declared_interface_count !== undefined) {
			interface_count = declared_interface_count;
		}
		return {
			function_declarations: function_count,
			implemented_methods: Number(this._implemented_methods.has(name)),
			interface_methods: interface_count,
		};
	}
}
