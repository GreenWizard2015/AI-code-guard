import type {
	CallableBindingMatch,
	BindingClassificationQuery,
	ConstructorScopeBindingsContract,
	ConstructorScopeDeclarationIndexContract,
	ExpectedNameQuery,
	ImportBindingQuery,
	ImportBindingClassificationQuery,
	LocalClassBindingQuery,
	ScopeBindingQuery,
	ZeroArgumentConstructorAstAdapters,
} from "src/rules/typescript/syntax-rules/types/collaborators/types";
import { ZeroArgumentConstructorBindingClassifier } from "src/rules/typescript/syntax-rules/types/collaborators/zero_argument_constructor_binding_classifier";
import type ts from "typescript";

/** Responsibilities: _local class binding lookup_, _import binding lookup_. **/
export class ZeroArgumentConstructorScopeBindings implements ConstructorScopeBindingsContract {
	private readonly _declaration_index: ConstructorScopeDeclarationIndexContract;
	private readonly _bindings: ZeroArgumentConstructorBindingClassifier;

	/** Responsibilities: _nearest lexical binding classification_. **/
	private nearest_binding_matches(query: ScopeBindingQuery, matches: CallableBindingMatch): boolean {
		let scope = query.expression;
		while (scope.parent !== undefined) {
			scope = scope.parent;
			const declarations = this._declaration_index.scope_declarations(scope);
			const name_query: ExpectedNameQuery = { expected_name: query.name };
			const matching_declarations = declarations.filter((declaration) =>
				this._bindings.declaration_matches(declaration, name_query),
			);
			if (matching_declarations.length > 0) {
				return matching_declarations.some(matches);
			}
		}
		return false;
	}

	/** Responsibilities: _constructor scope binding setup_. **/
	public constructor(
		declaration_index: ConstructorScopeDeclarationIndexContract,
		ast_adapters: ZeroArgumentConstructorAstAdapters,
	) {
		this._declaration_index = declaration_index;
		this._bindings = new ZeroArgumentConstructorBindingClassifier(ast_adapters);
	}

	/** Responsibilities: _local class binding lookup_. **/
	public local_class_binding(query: LocalClassBindingQuery): boolean {
		let scope = query.expression;
		while (scope.parent !== undefined) {
			scope = scope.parent;
			const declarations = this._declaration_index.scope_declarations(scope);
			const name_query: ExpectedNameQuery = { expected_name: query.class_name };
			const matching_declarations = declarations.filter((declaration) =>
				this._bindings.declaration_matches(declaration, name_query),
			);
			if (matching_declarations.length > 0) {
				return matching_declarations.some((binding) => {
					const binding_query: BindingClassificationQuery = { binding };
					return this._bindings.class_binding(binding_query);
				});
			}
		}
		return false;
	}

	/** Responsibilities: _import binding lookup_. **/
	public import_binding(query: ImportBindingQuery): boolean {
		const scope_query: ScopeBindingQuery = { name: query.name, expression: query.expression };
		const binding_query = (binding: ts.Node, is_namespace: boolean): ImportBindingClassificationQuery => ({
			binding,
			is_namespace,
		});
		if (query.is_namespace) {
			return this.nearest_binding_matches(scope_query, (binding) =>
				this._bindings.import_binding(binding_query(binding, true)),
			);
		}
		return this.nearest_binding_matches(
			scope_query,
			(binding) => this._bindings.import_binding(binding_query(binding, false)),
		);
	}
}
