import { FoundObjectLookup } from "src/parser/found_object_lookup";
import { MissingObjectLookup } from "src/parser/missing_object_lookup";
import type { ObjectLookupContract } from "src/parser/types";
import { UninitializedObjectLookup } from "src/parser/analysis/module-resolution/process_receiver/uninitialized_object_lookup";
import type { ProcessObjectLookupContract } from "src/parser/analysis/module-resolution/protocols";
import type { TypeScriptSourceBindingPropertiesContract } from "src/parser/analysis/module-resolution/protocols";
import { TypeScriptSourceBindingProperties } from "src/parser/analysis/module-resolution/process_receiver/type_script_source_binding_properties";
import type {
	ObjectPropertyQuery,
	ScopeInitializerQuery,
	StatementInitializerQuery,
	VariableInitializerQuery,
} from "src/type_script_create_require_import_collector_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstLoopStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _source-scoped bindings_, _object property lookup_. **/
export class TypeScriptSourceBindings implements ProcessObjectLookupContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _missing_lookup: ObjectLookupContract;
	private readonly _properties: TypeScriptSourceBindingPropertiesContract;
	private readonly _loop_statements: TypeScriptAstLoopStatementAdapterProtocol;
	private readonly _named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _latest scope initializer_. **/
	private latest_scope_initializer(
		statements: readonly ts.Statement[],
		name: string,
	): ObjectLookupContract {
		for (let index = statements.length - 1; index >= 0; index -= 1) {
			const statement = statements[index];
			if (statement === undefined) {
				continue;
			}
			const initializer = this.statement_initializer({ statement, name });
			if (initializer.kind() !== "missing") {
				return initializer;
			}
		}
		return this._missing_lookup;
	}

	/** Responsibilities: _scope initializer lookup_. **/
	private scope_initializer(query: ScopeInitializerQuery): ObjectLookupContract {
		if (this._loop_statements.is_block(query.scope)) {
			return this.latest_scope_initializer(query.scope.statements, query.name);
		}
		if (this._named_declarations.is_source_file(query.scope)) {
			return this.latest_scope_initializer(query.scope.statements, query.name);
		}
		return this._missing_lookup;
	}

	/** Responsibilities: _variable declaration initializer lookup_. **/
	private declaration_initializer(query: ts.VariableDeclaration, name: string): ObjectLookupContract {
		if (!this._expression_shape.is_identifier(query.name) || query.name.text !== name) {
			return this._missing_lookup;
		}
		if (query.initializer === undefined) {
			return new UninitializedObjectLookup(query);
		}
		return new FoundObjectLookup(query.initializer);
	}

	/** Responsibilities: _statement initializer lookup_. **/
	private statement_initializer(query: StatementInitializerQuery): ObjectLookupContract {
		if (!this._member_declarations.is_variable_statement(query.statement)) {
			return this._missing_lookup;
		}
		const declarations = query.statement.declarationList.declarations;
		for (let index = declarations.length - 1; index >= 0; index -= 1) {
			const declaration = declarations[index];
			if (declaration === undefined) {
				continue;
			}
			const initializer = this.declaration_initializer(declaration, query.name);
			if (initializer.kind() !== "missing") {
				return initializer;
			}
		}
		return this._missing_lookup;
	}

	/** Responsibilities: _source-scoped binding initialization_. **/
	public constructor(source_file: ts.SourceFile, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._source_file = source_file;
		this._loop_statements = ast_adapters.statements.loops;
		this._named_declarations = ast_adapters.declarations.named;
		this._member_declarations = ast_adapters.declarations.members;
		this._expression_shape = ast_adapters.expressions.shape;
		this._missing_lookup = new MissingObjectLookup(source_file);
		this._properties = new TypeScriptSourceBindingProperties(this, this._missing_lookup, ast_adapters);
	}

	/** Responsibilities: _lexical initializer resolution_. **/
	public variable_initializer(query: VariableInitializerQuery): ObjectLookupContract {
		if (query.location.getSourceFile() !== this._source_file) {
			return this._missing_lookup;
		}
		let scope: ts.Node | undefined = query.location.parent;
		while (scope !== undefined) {
			const initializer = this.scope_initializer({ scope, name: query.name });
			if (initializer.kind() !== "missing") {
				return initializer;
			}
			if (scope === this._source_file) {
				break;
			}
			scope = scope.parent;
		}
		return this._missing_lookup;
	}

	/** Responsibilities: _object property resolution_. **/
	public object_property(query: ObjectPropertyQuery): ObjectLookupContract {
		if (this._expression_shape.is_identifier(query.expression)) {
			return this._properties.identifier_property({ ...query, expression: query.expression });
		}
		if (this._expression_shape.is_property_access(query.expression)) {
			return this._properties.access_property({ ...query, expression: query.expression });
		}
		if (this._expression_shape.is_element_access(query.expression)) {
			return this._properties.indexed_property({ ...query, expression: query.expression });
		}
		if (this._expression_shape.is_object_literal(query.expression)) {
			return this._properties.object_literal_property({
				expression: query.expression,
				property_name: query.property_name,
			});
		}
		return this._missing_lookup;
	}
}
