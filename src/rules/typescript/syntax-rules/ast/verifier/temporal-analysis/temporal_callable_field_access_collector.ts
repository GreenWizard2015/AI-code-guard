import { TemporalFieldAccessAnalysis } from "src/rules/typescript/syntax-rules/ast/verifier/temporal-analysis/temporal_field_access_analysis";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _field access state_, _field access kinds_. **/
export class TemporalCallableFieldAccessCollector {
	private readonly _callable: ts.Node;
	private readonly _read_names: Set<string>;
	private readonly _written_names: Set<string>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _field access collection_. **/
	private append_access(current: ts.Node): void {
		const analysis = new TemporalFieldAccessAnalysis(current, this._typescript);
		const access = analysis.access();
		if (!access.present) {
			return;
		}
		if (access.read) {
			this._read_names.add(access.name);
		}
		if (access.write) {
			this._written_names.add(access.name);
		}
	}

	/** Responsibilities: _callable-local field traversal_. **/
	private visit(current: ts.Node): void {
		if (current !== this._callable) {
			const is_callable = this._typescript.callable_declaration.function_like(current).visit(
				() => true,
				() => false,
			);
			if (is_callable) {
				return;
			}
			const is_class = this._typescript.declaration_structure.class_declaration(current).visit(
				() => true,
				() => false,
			);
			if (is_class) {
				return;
			}
		}
		this.append_access(current);
		this._typescript.traversal.for_each_child(current, (child) => this.visit(child));
	}

	/** Responsibilities: _field access traversal setup_. **/
	public constructor(callable: ts.Node, typescript: TypeScriptModuleAdapterDependencies) {
		this._callable = callable;
		this._typescript = typescript;
		this._read_names = new Set<string>();
		this._written_names = new Set<string>();
	}

	/** Responsibilities: _access results_. **/
	public collect(): void {
		this.visit(this._callable);
	}

	/** Responsibilities: _field access snapshot_. **/
	public field_names_read(): ReadonlySet<string> {
		return this._read_names;
	}

	/** Responsibilities: _field mutation snapshot_. **/
	public field_names_written(): ReadonlySet<string> {
		return this._written_names;
	}
}
