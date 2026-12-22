import { DUNDER_TESTS_DIRECTORY_NAME } from "src/constants";
import type { TestTargetImport, AstPythonImport } from "src/types";
import type {
	TestTargetImportAstAdapters,
	TestTargetImportUsageIndexContract,
} from "src/linting/test-support/types";
import type { TestTargetImportsContract } from "src/testing_protocols";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _TypeScript import extraction_, _Python import extraction_, _production import filtering_. **/
export class TestTargetImportExtractor implements TestTargetImportsContract {
	private readonly _ast_adapters: TestTargetImportAstAdapters;
	private readonly _usage_index: TestTargetImportUsageIndexContract;
	private readonly _string_literals: TypeScriptAstExpressionLiteralAdapterProtocol;

	/** Responsibilities: _named import specifier construction_. **/
	private named_import(element: ts.ImportSpecifier, specifier: string): readonly TestTargetImport[] {
		if (element.isTypeOnly) {
			return [];
		}
		let imported_name = element.name.text;
		if (element.propertyName !== undefined) {
			imported_name = element.propertyName.text;
		}
		return [
			{
				specifier,
				names: [imported_name],
				usage_count: this._usage_index.count(element.name.text),
			},
		];
	}

	/** Responsibilities: _runtime import clause construction_. **/
	private clause_imports(clause: ts.ImportClause, specifier: string): TestTargetImport[] {
		const imports: TestTargetImport[] = [];
		if (clause.name !== undefined) {
			imports.push({ specifier, names: ["default"], usage_count: this._usage_index.count(clause.name.text) });
		}
		const bindings = clause.namedBindings;
		if (bindings === undefined) {
			return imports;
		}
		if (!this._ast_adapters.module_bindings.is_named_imports(bindings)) {
			return imports;
		}
		for (const element of bindings.elements) {
			imports.push(...this.named_import(element, specifier));
		}
		return imports;
	}

	/** Responsibilities: _runtime import extraction_. **/
	private runtime_imports(statement: ts.Statement): TestTargetImport[] {
		if (!this._ast_adapters.module_bindings.is_import_declaration(statement)) {
			return [];
		}
		const module_specifier = statement.moduleSpecifier;
		if (!this._string_literals.is_string_literal(module_specifier)) {
			return [];
		}
		const clause = statement.importClause;
		if (clause === undefined || clause.isTypeOnly) {
			return [];
		}
		return this.clause_imports(clause, module_specifier.text);
	}

	/** Responsibilities: _Python target import construction_. **/
	private python_import(item: AstPythonImport): TestTargetImport[] {
		const imports: TestTargetImport[] = [];
		for (const imported of item.names) {
			let local_name = imported.alias;
			if (local_name.length === 0) {
				local_name = imported.name;
			}
			imports.push({
				specifier: item.module,
				names: [imported.name],
				usage_count: this._usage_index.count(local_name),
			});
		}
		return imports;
	}

	/** Responsibilities: _test module import exclusion_. **/
	private production_imports(imports: readonly TestTargetImport[]): TestTargetImport[] {
		return imports.filter((item) => {
			const segments = item.specifier.replaceAll("\\", "/").split(/[/.]/).filter(Boolean);
			return !segments.some((segment) => segment === "tests" || segment === DUNDER_TESTS_DIRECTORY_NAME);
		});
	}

	/** Responsibilities: _import extraction initialization_. **/
	public constructor(
		ast_adapters: TestTargetImportAstAdapters,
		usage_index: TestTargetImportUsageIndexContract,
	) {
		this._ast_adapters = ast_adapters;
		this._usage_index = usage_index;
		this._string_literals = ast_adapters.expressions.literals;
	}

	/** Responsibilities: _TypeScript imports_. **/
	public typescript(source: ts.SourceFile): TestTargetImport[] {
		const statements = source.statements;
		this._usage_index.prepare_typescript(statements);
		const imports: TestTargetImport[] = [];
		for (const statement of statements) {
			imports.push(...this.runtime_imports(statement));
		}
		return imports;
	}

	/** Responsibilities: _Python imports_. **/
	public python(imports: readonly AstPythonImport[], source_text: string): TestTargetImport[] {
		this._usage_index.prepare_python(source_text);
		return imports.flatMap((item) => this.python_import(item));
	}

	/** Responsibilities: _TypeScript production imports_. **/
	public production_typescript(source: ts.SourceFile): TestTargetImport[] {
		return this.production_imports(this.typescript(source));
	}

	/** Responsibilities: _Python production imports_. **/
	public production_python(imports: readonly AstPythonImport[], source_text: string): TestTargetImport[] {
		return this.production_imports(this.python(imports, source_text));
	}
}
