import type { RuleContract } from "src/reporting_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import { RuleParameters } from "src/rule_parameters";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { RuleParameterName } from "src/types";
import type ts from "typescript";

/** Responsibilities: _import alias analysis_, _reexport classification_, _diagnostic emission_. **/
export class TypeScriptReexportViolationCollector {
	private readonly _rule: RuleContract;
	private readonly _file: string;
	private readonly _source_file: ts.SourceFile;
	private readonly _imported_bindings: Set<string>;
	private readonly _violations: ViolationContract[];
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _TypeScript imported clause bindings_. **/
	private append_clause_bindings(clause: ts.ImportClause): void {
		if (clause.name !== undefined) {
			this._imported_bindings.add(clause.name.text);
		}
		const named_bindings = clause.namedBindings;
		if (named_bindings === undefined) {
			return;
		}
		this._typescript.module_import.namespace_import(named_bindings).visit(
			(namespace_binding) => {
				this._imported_bindings.add(namespace_binding.name.text);
			},
			() =>
				this._typescript.module_import.named_imports(named_bindings).visit(
					(named_imports) => {
						for (const element of named_imports.elements) {
							this._imported_bindings.add(element.name.text);
						}
					},
					() => undefined,
				),
		);
	}

	/** Responsibilities: _import alias binding_. **/
	private append_declaration_alias(declaration: ts.VariableDeclaration): boolean {
		const initializer = declaration.initializer;
		if (initializer === undefined) {
			return false;
		}
		return this._typescript.syntax.identifier(declaration.name).visit(
			(alias_name) =>
				this._typescript.syntax.identifier(initializer).visit(
					(source_name) => {
						if (!this._imported_bindings.has(source_name.text) || this._imported_bindings.has(alias_name.text)) {
							return false;
						}
						this._imported_bindings.add(alias_name.text);
						return true;
					},
					() => false,
				),
			() => false,
		);
	}

	/** Responsibilities: _variable alias bindings_. **/
	private append_assignment_alias(statement: ts.VariableStatement): boolean {
		let changed = false;
		for (const declaration of statement.declarationList.declarations) {
			if (this.append_declaration_alias(declaration)) {
				changed = true;
			}
		}
		return changed;
	}

	/** Responsibilities: _import declaration bindings_. **/
	private append_import_bindings(statement: ts.ImportDeclaration): void {
		const clause = statement.importClause;
		if (clause !== undefined) {
			this.append_clause_bindings(clause);
		}
	}

	/** Responsibilities: _transitive alias bindings_. **/
	private append_alias_bindings(): void {
		let changed = true;
		while (changed) {
			changed = false;
			for (const statement of this._source_file.statements) {
				this._typescript.member_declaration.variable_statement(statement).visit(
					(variable_statement) => {
						if (this.append_assignment_alias(variable_statement)) {
							changed = true;
						}
					},
					() => undefined,
				);
			}
		}
	}

	/** Responsibilities: _classification local named reexport_. **/
	private local_reexport(statement: ts.ExportDeclaration): boolean {
		if (statement.moduleSpecifier !== undefined || statement.exportClause === undefined) {
			return false;
		}
		return this._typescript.module_import.named_exports(statement.exportClause).visit(
			(named_exports) =>
				named_exports.elements.some((element) => {
					let local_name = element.name;
					if (element.propertyName !== undefined) {
						local_name = element.propertyName;
					}
					return this._imported_bindings.has(local_name.text);
				}),
			() => false,
		);
	}

	/** Responsibilities: _classification default imported reexport_. **/
	private default_reexport(statement: ts.ExportAssignment): boolean {
		if (statement.isExportEquals) {
			return false;
		}
		return this._typescript.syntax.identifier(statement.expression).visit(
			(expression) => this._imported_bindings.has(expression.text),
			() => false,
		);
	}

	/** Responsibilities: _TypeScript reexport violation_. **/
	private append_violation(statement: ts.Statement): void {
		const line = this._source_file.getLineAndCharacterOfPosition(statement.getStart(this._source_file)).line + 1;
		this._violations.push(
			this._rule.parameterized_violation(
				this._file,
				line,
				new RuleParameters(
					new Map<RuleParameterName, string>([
						[RuleParameterName.Reason, "use the defining module directly instead of re-exporting it"],
					]),
				),
			),
		);
	}

	/** Responsibilities: _reexport violation collector initialization_. **/
	public constructor(
		rule: RuleContract,
		file: string,
		source_file: ts.SourceFile,
		violations: ViolationContract[],
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._rule = rule;
		this._file = file;
		this._source_file = source_file;
		this._imported_bindings = new Set<string>();
		this._violations = violations;
		this._typescript = typescript;
	}

	/** Responsibilities: _import binding index_. **/
	public index_import_bindings(): void {
		for (const statement of this._source_file.statements) {
			this._typescript.module_import.import_declaration(statement).visit(
				(import_declaration) => this.append_import_bindings(import_declaration),
				() => undefined,
			);
		}
		this.append_alias_bindings();
	}

	/** Responsibilities: _named export declaration analysis_. **/
	public append_declaration(statement: ts.ExportDeclaration): void {
		if (statement.moduleSpecifier !== undefined || this.local_reexport(statement)) {
			this.append_violation(statement);
		}
	}

	/** Responsibilities: _default export assignment analysis_. **/
	public append_assignment(statement: ts.ExportAssignment): void {
		if (this.default_reexport(statement)) {
			this.append_violation(statement);
		}
	}
}
