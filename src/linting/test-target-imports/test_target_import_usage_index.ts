import { PythonSourceUsageIndex } from "src/linting/test-target-imports/python_source_usage_index";
import { TestTargetImportDeclarationAdapter } from "src/linting/test-target-imports/test_target_import_declaration_adapter";
import type { TestTargetImportDeclarationAdapterProtocol } from "src/testing_protocols";
import type { TestTargetImportAstAdapters } from "src/linting/test-support/types";
import type ts from "typescript";

/** Responsibilities: _TypeScript import usage indexing_, _Python import usage indexing_. **/
export class TestTargetImportUsageIndex {
	private readonly _ast_adapters: TestTargetImportAstAdapters;
	private readonly _declaration_adapter: TestTargetImportDeclarationAdapterProtocol;
	private readonly _usage_counts: Map<string, number>;
	private readonly _python_usage: PythonSourceUsageIndex;

	/** Responsibilities: _TypeScript identifier usage traversal_. **/
	private append_typescript_usage(node: ts.Node): void {
		const { expressions, module_bindings, traversal } = this._ast_adapters;
		if (module_bindings.is_import_declaration(node)) {
			return;
		}
		if (expressions.shape.is_identifier(node)) {
			const parent = node.parent;
			const property_name = expressions.shape.is_property_access(parent) && parent.name === node;
			if (!property_name && !this._declaration_adapter.declaration_name(parent, node)) {
				const count = this._usage_counts.get(node.text) ?? 0;
				this._usage_counts.set(node.text, count + 1);
			}
		}
		traversal.for_each_child(node, (child) => this.append_typescript_usage(child));
	}

	/** Responsibilities: _import usage index initialization_. **/
	public constructor(ast_adapters: TestTargetImportAstAdapters) {
		this._ast_adapters = ast_adapters;
		this._declaration_adapter = new TestTargetImportDeclarationAdapter(ast_adapters);
		this._usage_counts = new Map<string, number>();
		this._python_usage = new PythonSourceUsageIndex(this._usage_counts);
	}

	/** Responsibilities: _TypeScript usage preparation_. **/
	public prepare_typescript(statements: readonly ts.Statement[]): void {
		this._usage_counts.clear();
		for (const statement of statements) {
			this.append_typescript_usage(statement);
		}
	}

	/** Responsibilities: _Python usage preparation_. **/
	public prepare_python(source_text: string): void {
		this._usage_counts.clear();
		this._python_usage.append(source_text.split("\n"));
	}

	/** Responsibilities: _imported name usage lookup_. **/
	public count(name: string): number {
		return this._usage_counts.get(name) ?? 0;
	}
}
