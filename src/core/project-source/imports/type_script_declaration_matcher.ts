import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _declaration name ownership_, _source statement matching_. **/
export class TypeScriptDeclarationMatcher {
	private readonly _declaration_name: string;
	private readonly _callable_declarations: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _callable declaration name match_. **/
	private declaration_matches_name(declaration: ts.Node): boolean {
		let name: ts.Identifier | undefined;
		if (this._callable_declarations.is_class_declaration(declaration)) {
			name = declaration.name;
		} else {
			if (!this._callable_declarations.is_function_declaration(declaration)) {
				return false;
			}
			name = declaration.name;
		}
		if (name === undefined) {
			return false;
		}
		return name.text === this._declaration_name;
	}

	/** Responsibilities: _callable declaration name match_. **/
	private callable_matches_name(node: ts.Node): boolean {
		if (this._callable_declarations.is_class_declaration(node)) {
			return this.declaration_matches_name(node);
		}
		if (this._callable_declarations.is_function_declaration(node)) {
			return this.declaration_matches_name(node);
		}
		return false;
	}

	/** Responsibilities: _callable initializer classification_. **/
	private callable_initializer(initializer: ts.Expression): boolean {
		const arrow_function = this._callable_declarations.is_arrow_function(initializer);
		if (arrow_function) {
			return true;
		}
		return this._callable_declarations.is_function_expression(initializer);
	}

	/** Responsibilities: _callable variable declaration matching_. **/
	private variable_callable_matches(statement: ts.VariableStatement): boolean {
		return statement.declarationList.declarations.some((declaration) => {
			const name = declaration.name;
			if (!this._expression_shape.is_identifier(name)) {
				return false;
			}
			if (name.text !== this._declaration_name) {
				return false;
			}
			const initializer = declaration.initializer;
			if (initializer === undefined) {
				return false;
			}
			return this.callable_initializer(initializer);
		});
	}

	/** Responsibilities: _declaration candidate evaluation_. **/
	public constructor(declaration_name: string, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._declaration_name = declaration_name;
		this._callable_declarations = ast_adapters.declarations.callables;
		this._member_declarations = ast_adapters.declarations.members;
		this._expression_shape = ast_adapters.expressions.shape;
	}

	/** Responsibilities: _single declaration matching_. **/
	public matches_declaration(node: ts.Node): boolean {
		if (this.callable_matches_name(node)) {
			return true;
		}
		if (!this._member_declarations.is_variable_statement(node)) {
			return false;
		}
		return this.variable_callable_matches(node);
	}

	/** Responsibilities: _source declaration matching_. **/
	public matches_source(source_file: ts.SourceFile): boolean {
		return source_file.statements.some((statement) => this.matches_declaration(statement));
	}
}
