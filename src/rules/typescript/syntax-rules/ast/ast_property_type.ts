import type { ExpressionNamesContract } from "src/runtime_protocols";
import type ts from "typescript";

import { AstPropertySources } from "src/rules/typescript/syntax-rules/ast/ast_property_sources";
import { AstPropertyTypeQuery } from "src/rules/typescript/syntax-rules/ast/ast_property_type_query";
import type {
	AstPropertyFieldStateMap,
	AstPropertySourcesContract,
	AstPropertyTypeAdapters,
	AstPropertyTypeContract,
	AstPropertyTypeOptions,
} from "src/source_protocols";

/** Responsibilities: _property state cache_, _property type resolution_. **/
export class AstPropertyType implements AstPropertyTypeContract {
	private readonly _sources: AstPropertySourcesContract;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _ast_adapters: AstPropertyTypeAdapters;
	private readonly _field_states: WeakMap<ts.Identifier, AstPropertyFieldStateMap>;

	/** Responsibilities: _AST property type initialization_. **/
	public constructor(options: AstPropertyTypeOptions) {
		this._field_states = new WeakMap<ts.Identifier, AstPropertyFieldStateMap>();
		this._sources = new AstPropertySources(
			options.source_file,
			options.source_resolver,
			options.module_exports,
			options.source_index,
			options.ast_adapters,
		);
		this._expression_names = options.expression_names;
		this._ast_adapters = options.ast_adapters;
	}

	/** Responsibilities: _resolution caching field state_. **/
	public field_state(base: ts.Identifier, property: string): string {
		let field_states = this._field_states.get(base);
		if (field_states === undefined) {
			field_states = new Map<string, string>();
			this._field_states.set(base, field_states);
		}
		const cached = field_states.get(property);
		if (cached !== undefined) {
			return cached;
		}
		const query = new AstPropertyTypeQuery(this._sources, property, this._expression_names, this._ast_adapters);
		const state = query.state(base);
		field_states.set(property, state);
		return state;
	}
}
