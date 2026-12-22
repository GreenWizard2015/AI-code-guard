import {
	PYTEST_MARK_NAME,
	PYTHON_MISSING_STATUS,
} from "src/constants";
import type {
	PythonTestFixtureMetadataContract,
	PythonStaticAssignmentIndexContract,
} from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/fixtures/protocols";
import { PythonTestFixtureUsefixtureArguments } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/fixtures/python_test_fixture_usefixture_arguments";
import type { PythonClassUsefixturesQuery } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_fixture_metadata_types";
import type {
	PythonAssignmentSpan,
	PythonFixtureValueIndexContract,
	PythonModuleMarkNamesQuery,
	PythonModuleUsefixturesQuery,
	PythonTestFixtureDecoratorMetadataContract,
	PythonUsefixturesQuery,
} from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_fixture_scope_types";
import type { AstClassNode, AstPythonImport } from "src/types";
import type { AstCallableNode } from "src/types";

/** Responsibilities: _pytest marker alias resolution_, _fixture name collection_. **/

export class PythonTestFixtureMetadata implements PythonTestFixtureMetadataContract {
	private readonly _decorator_metadata: PythonTestFixtureDecoratorMetadataContract;
	private readonly _values: PythonStaticAssignmentIndexContract;
	private readonly _fixture_values: PythonFixtureValueIndexContract;
	private readonly _fixture_arguments: PythonTestFixtureUsefixtureArguments;

	/** Responsibilities: _pytest mark import aliases_. **/
	private mark_roots(imports: readonly AstPythonImport[]): string[] {
		const roots = new Set<string>();
		for (const item of imports) {
			for (const imported of item.names) {
				if (item.kind === "import" && imported.name === "pytest") {
					roots.add(`${imported.alias || "pytest"}.mark`);
				}
				if (item.kind === "from" && item.module === "pytest" && imported.name === "mark") {
					roots.add(imported.alias || "mark");
				}
			}
		}
		return [...roots];
	}

	/** Responsibilities: _class method containment_. **/
	private class_contains_test(class_node: AstClassNode, test: AstCallableNode): boolean {
		if (class_node.identity.name === test.identity.owner) {
			return true;
		}
		return test.identity.start >= class_node.identity.start && test.identity.start <= class_node.identity.end;
	}

	/** Responsibilities: _pytestmark assignment span_. **/
	private assignment_span(lines: readonly string[], start: number): PythonAssignmentSpan {
		let end = start;
		let open_parentheses = 0;
		for (; end < lines.length; end += 1) {
			const line = lines[end] ?? "";
			const openings = line.match(/\(/g) ?? [];
			const closings = line.match(/\)/g) ?? [];
			open_parentheses += openings.length - closings.length;
			if (open_parentheses <= 0) {
				break;
			}
		}
		return { end, text: lines.slice(start, end + 1).join("\n") };
	}

	/** Responsibilities: _pytestmark fixture expressions_. **/
	private module_usefixture_expressions(source_text: string): string[] {
		const lines = source_text.split(/\r?\n/);
		const escaped_name = PYTEST_MARK_NAME.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		const assignment_start = new RegExp(`^\\s*${escaped_name}\\s*=`);
		const assignment_value = new RegExp(`^\\s*${escaped_name}\\s*=\\s*`);
		const expressions: string[] = [];
		for (let index = 0; index < lines.length; index += 1) {
			if (!assignment_start.test(lines[index] ?? "")) {
				continue;
			}
			const span = this.assignment_span(lines, index);
			expressions.push(span.text.replace(assignment_value, ""));
			index = span.end;
		}
		return expressions;
	}

	/** Responsibilities: _pytestmark alias traversal_. **/
	private module_mark_names(query: PythonModuleMarkNamesQuery): string[] {
		const marker_query: PythonUsefixturesQuery = {
			decorator_text: query.expression,
			source_text: query.source_text,
			imports: query.imports,
		};
		const names = new Set(this.usefixtures_names(marker_query));
		const identifier_text = query.expression.replace(/["'][^"']*["']/g, " ");
		for (const match of identifier_text.matchAll(/\b([A-Za-z_]\w*)\b/g)) {
			const alias = match[1];
			if (alias === undefined || query.visited.has(alias)) {
				continue;
			}
			for (const name of this.assigned_mark_names(alias, query)) {
				names.add(name);
			}
		}
		return [...names];
	}

	/** Responsibilities: _assigned pytest mark names_. **/
	private assigned_mark_names(alias: string, alias_query: PythonModuleMarkNamesQuery): string[] {
		const assigned = this._values.static_assignment_expression({ name: alias, source_text: alias_query.source_text });
		if (assigned.status === PYTHON_MISSING_STATUS) {
			return [];
		}
		const visited = new Set(alias_query.visited);
		visited.add(alias);
		return this.module_mark_names({ ...alias_query, expression: assigned.value, visited });
	}

	/** Responsibilities: _usefixtures import alias_. **/
	private append_usefixtures_names(root: string, query: PythonUsefixturesQuery, names: Set<string>): void {
		const escaped_root = root.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		const call = new RegExp(`${escaped_root}\\.usefixtures\\s*\\(([\\s\\S]*?)\\)`, "g");
		for (const match of query.decorator_text.matchAll(call)) {
			const argument_query = {
				arguments_text: match[1] ?? "",
				source_text: query.source_text,
			};
			const literal_names = this._fixture_arguments.literal_names(argument_query);
			const expanded_names = this._fixture_arguments.expanded_names(argument_query);
			for (const name of literal_names) {
				names.add(name);
			}
			for (const name of expanded_names) {
				names.add(name);
			}
		}
	}

	/** Responsibilities: _pytest marker metadata initialization_. **/
	public constructor(
		decorator_metadata: PythonTestFixtureDecoratorMetadataContract,
		values: PythonStaticAssignmentIndexContract,
		fixture_values: PythonFixtureValueIndexContract,
	) {
		this._decorator_metadata = decorator_metadata;
		this._values = values;
		this._fixture_values = fixture_values;
		this._fixture_arguments = new PythonTestFixtureUsefixtureArguments(this._fixture_values);
	}

	/** Responsibilities: _pytest usefixtures marker names_. **/
	public usefixtures_names(query: PythonUsefixturesQuery): string[] {
		const names = new Set<string>();
		for (const root of this.mark_roots(query.imports)) {
			this.append_usefixtures_names(root, query, names);
		}
		return [...names];
	}

	/** Responsibilities: _module pytest fixture markers_. **/
	public module_usefixtures_names(query: PythonModuleUsefixturesQuery): string[] {
		const imports = query.source.source.python_imports ?? [];
		const names = new Set<string>();
		for (const expression of this.module_usefixture_expressions(query.source_text)) {
			const marker_query: PythonModuleMarkNamesQuery = {
				expression,
				source_text: query.source_text,
				imports,
				visited: new Set(),
			};
			for (const name of this.module_mark_names(marker_query)) {
				names.add(name);
			}
		}
		return [...names];
	}

	/** Responsibilities: _class usefixtures marker names_. **/
	public class_usefixtures_names(query: PythonClassUsefixturesQuery): string[] {
		const owner = query.classes.find((class_node) => this.class_contains_test(class_node, query.test));
		if (owner === undefined) {
			return [];
		}
		const source = query.project_sources.get(query.source_file);
		if (source === undefined) {
			return [];
		}
		const decorator_query = {
			source_text: query.source_text,
			declaration_line: owner.identity.start,
		};
		const decorator_text = this._decorator_metadata.decorator_block(decorator_query);
		const marker_query: PythonUsefixturesQuery = {
			decorator_text,
			source_text: query.source_text,
			imports: source.source.python_imports ?? [],
		};
		return this.usefixtures_names(marker_query);
	}
}
