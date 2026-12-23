import { PYTHON_TESTCASE_BASE, PYTHON_UNITTEST_FRAMEWORK } from "src/constants";
import type { PythonFrameworkImportNameQuery, PythonTestFrameworkIdentityContract } from "src/python_protocols";
import type { AstReferenceAlias } from "src/types";
import type { AstPythonImport } from "src/types";

/** Responsibilities: _Python framework import resolution_, _unittest base identification_. **/
export class PythonTestFrameworkIdentity implements PythonTestFrameworkIdentityContract {
	private readonly _aliases: readonly AstReferenceAlias[];
	private readonly _imports: readonly AstPythonImport[];

	/** Responsibilities: _unittest TestCase import matching_. **/
	private testcase_import_matches(query: PythonFrameworkImportNameQuery): boolean {
		const alias_matches = query.imported_name.alias === query.name;
		const imported_name_matches = query.imported_name.name === query.name;
		if (!alias_matches && !imported_name_matches) {
			return false;
		}
		if (query.imported.module !== PYTHON_UNITTEST_FRAMEWORK) {
			return false;
		}
		return query.imported_name.name === "TestCase";
	}

	/** Responsibilities: _identity initialization_. **/
	public constructor(aliases: readonly AstReferenceAlias[], imports: readonly AstPythonImport[] = []) {
		this._aliases = aliases;
		this._imports = imports;
	}

	/** Responsibilities: _framework import resolution_. **/
	public resolve_import(name: string): string {
		for (const imported of this._imports) {
			for (const imported_name of imported.names) {
				const query = { name, imported, imported_name };
				if (!this.testcase_import_matches(query)) {
					continue;
				}
				return PYTHON_TESTCASE_BASE;
			}
		}
		return name;
	}

	/** Responsibilities: _alias-chain resolution_. **/
	public resolve(name: string): string {
		let resolved = name;
		const seen = new Set<string>();
		while (!seen.has(resolved)) {
			seen.add(resolved);
			let alias: AstReferenceAlias | undefined;
			for (const candidate of this._aliases) {
				if (resolved === candidate.name || resolved.startsWith(`${candidate.name}.`)) {
					alias = candidate;
				}
			}
			if (alias === undefined) {
				break;
			}
			resolved = `${alias.target}${resolved.slice(alias.name.length)}`;
		}
		return this.resolve_import(resolved);
	}
}
