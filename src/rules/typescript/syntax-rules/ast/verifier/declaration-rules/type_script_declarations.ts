import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { ViolationContract } from "src/reporting_protocols";
import { RuleParameters } from "src/rule_parameters";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { RuleParametersContract } from "src/type_script_reference_protocols";
import type { NamedDeclaration } from "src/types";
import { RuleParameterName } from "src/types";
import type ts from "typescript";

/** Responsibilities: _named declaration extraction_, _prefix group diagnostics_. **/
export class TypeScriptDeclarations {
	private readonly _file: string;
	private readonly _source_file: ts.SourceFile;
	private readonly _declaration_candidates: readonly ts.Node[];
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly prefix_separator = "_";
	private readonly private_prefix = "_";

	/** Responsibilities: _extraction function-valued variable declaration_. **/
	private variable_declaration(item: ts.VariableDeclaration): NamedDeclaration[] {
		const initializer = item.initializer;
		if (!initializer) {
			return [];
		}
		return this._typescript.expression_construction.arrow_function(initializer).visit(
			(arrow) => [this.declaration(item.name.getText(this._source_file), item, arrow.parameters)],
			() =>
				this._typescript.callable_declaration.function_expression(initializer).visit(
					(expression) => [this.declaration(item.name.getText(this._source_file), item, expression.parameters)],
					() => [],
				),
		);
	}

	/** Responsibilities: _extraction private named import_. **/
	private imported_declaration(element: ts.ImportSpecifier): NamedDeclaration[] {
		if (element.name.text.startsWith(this.private_prefix)) {
			return [this.declaration(element.name.text, element, [])];
		}
		return [];
	}

	/** Responsibilities: _construction normalization declaration metadata_. **/
	private declaration(name: string, node: ts.Node, parameters: readonly ts.ParameterDeclaration[]): NamedDeclaration {
		const line = this._source_file.getLineAndCharacterOfPosition(node.getStart(this._source_file)).line;
		const first_parameter = parameters.at(0);
		const has_self = first_parameter !== undefined && first_parameter.name.getText(this._source_file) === "self";
		return { name, line, has_self };
	}

	/** Responsibilities: _extraction named top-level function_. **/
	private top_function_declarations(statement: ts.FunctionDeclaration): NamedDeclaration[] {
		if (!statement.name) {
			return [];
		}
		return [this.declaration(statement.name.text, statement, statement.parameters)];
	}

	/** Responsibilities: _extraction private named imports_. **/
	private named_imports(statement: ts.ImportDeclaration): NamedDeclaration[] {
		const import_clause = statement.importClause;
		if (import_clause === undefined) {
			return [];
		}
		const bindings = import_clause.namedBindings;
		if (!bindings) {
			return [];
		}
		return this._typescript.module_import.named_imports(bindings).visit(
			(named_imports) => named_imports.elements.flatMap((element) => this.imported_declaration(element)),
			() => [],
		);
	}

	/** Responsibilities: _top-level named declaration extraction_. **/
	private declarations_for(statement: ts.Node): NamedDeclaration[] {
		return this._typescript.callable_declaration.function_declaration(statement).visit(
			(function_declaration) => this.top_function_declarations(function_declaration),
			() =>
				this._typescript.member_declaration.variable_statement(statement).visit(
					(variable_statement) =>
						variable_statement.declarationList.declarations.flatMap((item) => this.variable_declaration(item)),
					() =>
						this._typescript.module_import.import_declaration(statement).visit(
							(import_declaration) => this.named_imports(import_declaration),
							() => [],
						),
				),
		);
	}

	/** Responsibilities: _derivation class-like private prefix_. **/
	private prefix_for(name: string): string {
		let first = name[1];
		if (first === undefined) {
			first = "";
		}
		const end = name.indexOf(this.prefix_separator, 2);
		if (name[0] !== "_" || end < 0) {
			return "";
		}
		if (first === first.toLowerCase() || first !== first.toUpperCase()) {
			return "";
		}
		return `${name.slice(0, end)}${this.prefix_separator}`;
	}

	/** Responsibilities: _aggregation violations grouped declaration_. **/
	private append_group_violations(
		violations: ViolationContract[],
		file: string,
		groups: Map<string, NamedDeclaration[]>,
	): void {
		for (const [prefix, group] of groups) {
			const violation = this.group_violation(file, prefix, group);
			violations.push(...violation);
		}
	}

	/** Responsibilities: _class-like declaration group qualification_. **/
	private qualifies_group(group: readonly NamedDeclaration[]): boolean {
		if (group.length < 2) {
			return false;
		}
		return group.some((declaration) => !declaration.has_self);
	}

	/** Responsibilities: _class-like prefix parameters_. **/
	private group_parameters(prefix: string, group: readonly NamedDeclaration[]): RuleParametersContract {
		return new RuleParameters(
			new Map<RuleParameterName, string>([
				[RuleParameterName.Prefix, prefix],
				[RuleParameterName.Count, String(group.length)],
				[RuleParameterName.ClassName, prefix.slice(1, -1)],
			]),
		);
	}

	/** Responsibilities: _creation class-like-prefix violation declaration_. **/
	private group_violation(file: string, prefix: string, group: NamedDeclaration[]): ViolationContract[] {
		if (!this.qualifies_group(group)) {
			return [];
		}
		const first_declaration = group.at(0);
		if (first_declaration === undefined) {
			return [];
		}
		const rule = new DiagnosticRule("class-like-prefix");
		const parameters = this.group_parameters(prefix, group);
		return [rule.parameterized_violation(file, first_declaration.line + 1, parameters)];
	}

	/** Responsibilities: _collection indexed declarations_. **/
	public constructor(
		file: string,
		source_file: ts.SourceFile,
		declaration_candidates: readonly ts.Node[],
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._file = file;
		this._source_file = source_file;
		this._declaration_candidates = declaration_candidates;
		this._typescript = typescript;
	}

	/** Responsibilities: _indexed declaration violations_. **/
	public append(violations: ViolationContract[]): void {
		const declarations = this._declaration_candidates.flatMap((node) => this.declarations_for(node));
		const groups = this.prefix_groups(declarations);
		this.append_group_violations(violations, this._file, groups);
	}

	/** Responsibilities: _group declarations their class-like_. **/
	public prefix_groups(declarations: NamedDeclaration[]): Map<string, NamedDeclaration[]> {
		const groups = new Map<string, NamedDeclaration[]>();
		for (const declaration of declarations) {
			const prefix = this.prefix_for(declaration.name);
			if (prefix) {
				let group = groups.get(prefix);
				if (!group) {
					group = [];
				}
				groups.set(prefix, [...group, declaration]);
			}
		}
		return groups;
	}
}
