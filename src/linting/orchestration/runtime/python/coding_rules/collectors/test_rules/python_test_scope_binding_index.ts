import type {
	PythonNestedLineQuery,
	PythonReferenceMatch,
	PythonScopeNameQuery,
} from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/types";
import { PYTHON_ASSIGNMENT_KIND } from "src/linting/orchestration/runtime/python/constants";
import type { AstCallableSignature, AstPythonImport, NamedLine } from "src/types";
import type { AstCallableNode } from "src/types";

/** Responsibilities: _Python test scope bindings_, _import name bindings_. **/
export class PythonTestScopeBindingIndex {
	private readonly _functions: readonly AstCallableNode[];
	private readonly _symbol_references: readonly NamedLine[];

	/** Responsibilities: _callable parameter lookup_. **/
	private has_parameter(signature: AstCallableSignature, parameter_name: string): boolean {
		const untyped = signature.untyped_parameters.includes(parameter_name);
		const typed = signature.typed_arguments.some((argument) => argument.name === parameter_name);
		return untyped || typed;
	}

	/** Responsibilities: _callable local binding lookup_. **/
	private has_local_binding(signature: AstCallableSignature, local_binding_name: string): boolean {
		const explicit = signature.local_bindings.includes(local_binding_name);
		const exception = signature.exception_bindings.includes(local_binding_name);
		const assignment = signature.statements.some(
			(statement) => statement.kind === PYTHON_ASSIGNMENT_KIND && statement.name === local_binding_name,
		);
		return explicit || exception || assignment;
	}

	/** Responsibilities: _nested callable reference exclusion_. **/
	private nested_callable_contains(query: PythonNestedLineQuery): boolean {
		const { scope, line } = query;
		return this._functions.some((candidate) => {
			const is_nested = candidate.identity.nested;
			const inside_scope =
				candidate.identity.start > scope.identity.start && candidate.identity.end <= scope.identity.end;
			const includes_line = line >= candidate.identity.start && line <= candidate.identity.end;
			if (!is_nested) {
				return false;
			}
			if (!inside_scope) {
				return false;
			}
			return includes_line;
		});
	}

	/** Responsibilities: _callable reference range matching_. **/
	private reference_matches_scope(query: PythonReferenceMatch): boolean {
		const { reference, scope, name } = query;
		const same_name = reference.name === name;
		const inside_scope = reference.line >= scope.identity.start && reference.line <= scope.identity.end;
		if (!same_name || !inside_scope) {
			return false;
		}
		return !this.nested_callable_contains({ scope, line: reference.line });
	}

	/** Responsibilities: _scope index initialization_. **/
	public constructor(functions: readonly AstCallableNode[], symbol_references: readonly NamedLine[]) {
		this._functions = functions;
		this._symbol_references = symbol_references;
	}

	/** Responsibilities: _local import binding usage_. **/
	public uses_local_name(query: PythonScopeNameQuery): boolean {
		const { scope, imported_name } = query;
		if (imported_name === "*") {
			return false;
		}
		if (this.has_parameter(scope.signature, imported_name)) {
			return true;
		}
		if (this.has_local_binding(scope.signature, imported_name)) {
			return false;
		}
		return this._symbol_references.some((reference) =>
			this.reference_matches_scope({ reference, scope, name: imported_name }),
		);
	}

	/** Responsibilities: _import local names_. **/
	public imported_names(item: AstPythonImport, exported_names: readonly string[] = []): string[] {
		if (item.names.some((imported) => imported.name === "*")) {
			return [...exported_names];
		}
		return item.names.map((imported) => {
			if (imported.alias.length > 0) {
				return imported.alias;
			}
			if (item.kind === "import") {
				const module_parts = imported.name.split(".");
				return module_parts[0] ?? imported.name;
			}
			return imported.name;
		});
	}
}
