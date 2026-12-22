import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type {
	JestNamespaceNameIndex,
	JestNamespaceNames,
} from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest namespace imports_, _suite member identity_. **/
export class JestNamespaceDescribe {
	private readonly _describe_name: string;
	private readonly _jest_globals_module: string;
	private readonly _namespace_names: JestNamespaceNameIndex;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _namespace import extraction_. **/
	private namespace_import_name(statement: ts.Statement): string {
		if (!this._module_bindings.is_import_declaration(statement)) {
			return "";
		}
		if (!this._expression_literals.is_string_literal(statement.moduleSpecifier)) {
			return "";
		}
		if (statement.moduleSpecifier.text !== this._jest_globals_module) {
			return "";
		}
		const clause = statement.importClause;
		if (clause === undefined || clause.isTypeOnly || clause.namedBindings === undefined) {
			return "";
		}
		if (!this._module_bindings.is_namespace_import(clause.namedBindings)) {
			return "";
		}
		return clause.namedBindings.name.text;
	}

	/** Responsibilities: _namespace import collection_. **/
	private namespace_names(source_file: ts.SourceFile): ReadonlySet<string> {
		const cached = this._namespace_names.get(source_file);
		if (cached !== undefined) {
			return cached;
		}
		const names = new Set<string>();
		for (const statement of source_file.statements) {
			const name = this.namespace_import_name(statement);
			if (name.length > 0) {
				names.add(name);
			}
		}
		this._namespace_names.set(source_file, names);
		return names;
	}

	/** Responsibilities: _element member lookup_. **/
	private element_describe_member(expression: ts.ElementAccessExpression): boolean {
		const argument = expression.argumentExpression;
		if (argument === undefined) {
			return false;
		}
		const is_string_literal = this._expression_literals.is_string_literal(argument);
		const static_template = this._expression_literals.static_template({ node: argument });
		if (!is_string_literal) {
			return static_template.map(
				(node) => this.matches_member(expression.expression, node.text, expression.getSourceFile()),
				() => false,
			);
		}
		return this.matches_member(expression.expression, argument.text, expression.getSourceFile());
	}

	/** Responsibilities: _Jest namespace adapter initialization_. **/
	public constructor(
		describe_name: string,
		jest_globals_module: string,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._describe_name = describe_name;
		this._jest_globals_module = jest_globals_module;
		this._namespace_names = new WeakMap<ts.SourceFile, JestNamespaceNames>();
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
		this._expression_literals = ast_adapters.expressions.literals;
		this._expression_shape = ast_adapters.expressions.shape;
	}

	/** Responsibilities: _namespace member name matching_. **/
	public matches_member(namespace: ts.Expression, member_name: string, source_file: ts.SourceFile): boolean {
		if (member_name !== this._describe_name) {
			return false;
		}
		if (!this._expression_shape.is_identifier(namespace)) {
			return false;
		}
		return this.namespace_names(source_file).has(namespace.text);
	}

	/** Responsibilities: _Jest suite API access_. **/
	public matches(expression: ts.Expression): boolean {
		if (this._expression_shape.is_property_access(expression)) {
			return this.matches_member(expression.expression, expression.name.text, expression.getSourceFile());
		}
		if (this._expression_shape.is_element_access(expression)) {
			return this.element_describe_member(expression);
		}
		return false;
	}
}
