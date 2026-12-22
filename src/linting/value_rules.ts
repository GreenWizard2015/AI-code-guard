import type { ValueRulesContract } from "src/analysis_protocols";
import { TYPE_SCRIPT_CALLABLE_BODY_KINDS } from "src/constants";
import { PrimitivePropertySearch } from "src/linting/primitive_property_search";
import { TypeScriptVariableBinding } from "src/linting/type_script_variable_binding";
import type { SourceFileAnalysisContext } from "src/linting/types";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptCallableBody } from "src/parser/typescript-aliases/callables/type_script_callable_body";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { SourceFileBooleanMapCache } from "src/source_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptCompilerSemanticsAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptVariableDeclarationIndexContract } from "src/typescript_analysis_protocols";
import type { TypeScriptVariableBindingContract } from "src/typescript_analysis_types";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _object value checks_, _primitive property analysis_. **/
export class ValueRules implements ValueRulesContract {
	private readonly _type_aliases: TypeScriptExpressionAliases;
	private readonly _variable_bindings: Map<ts.SourceFile, TypeScriptVariableBindingContract>;
	private readonly _variable_declaration_index: TypeScriptVariableDeclarationIndexContract;
	private readonly _primitive_properties: SourceFileBooleanMapCache;
	private readonly _callable_body: TypeScriptCallableBody;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _callable_declarations: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;
	private readonly _compiler_semantics: TypeScriptCompilerSemanticsAdapterProtocol;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _source file bindings_. **/
	private source_bindings(context: SourceFileAnalysisContext): TypeScriptVariableBindingContract {
		const { source_file } = context;
		let bindings = this._variable_bindings.get(source_file);
		if (bindings === undefined) {
			bindings = new TypeScriptVariableBinding(
				source_file,
				this._variable_declaration_index,
				this._ast_adapters,
				this._member_declarations,
			);
			this._variable_bindings.set(source_file, bindings);
		}
		return bindings;
	}

	/** Responsibilities: _constant variable declaration shape_. **/
	private constant_variable_declaration(declaration: ts.VariableDeclaration): boolean {
		const identifier_name = this._expression_shape.is_identifier(declaration.name);
		const constant_declaration_list = this._member_declarations.is_declaration_list(declaration.parent);
		return identifier_name && constant_declaration_list;
	}

	/** Responsibilities: _constant alias initialization_. **/
	private const_alias_initializer(declaration: ts.VariableDeclaration, fallback: ts.Identifier): ts.Identifier {
		const parent = declaration.parent;
		if (!this.constant_variable_declaration(declaration)) {
			return fallback;
		}
		if (!this._member_declarations.is_declaration_list(parent)) {
			return fallback;
		}
		const is_constant_declaration = this._compiler_semantics.constant_variable_list(parent);
		if (!is_constant_declaration) {
			return fallback;
		}
		if (declaration.initializer === undefined || !this._expression_shape.is_identifier(declaration.initializer)) {
			return fallback;
		}
		return declaration.initializer;
	}

	/** Responsibilities: _typeof alias initializer_. **/
	private constant_alias_initializer(identifier: ts.Identifier): ts.Identifier {
		const context = { source_file: identifier.getSourceFile() };
		const bindings = this.source_bindings(context);
		const declaration = bindings.declaration(identifier.text, identifier);
		if (!this._member_declarations.is_variable_declaration(declaration)) {
			return identifier;
		}
		return this.const_alias_initializer(declaration, identifier);
	}

	/** Responsibilities: _typeof subject resolution_. **/
	private typeof_subject(expression: ts.Expression, visited: Set<ts.Node>): string {
		let subject = expression;
		while (this._expression_wrappers.is_parenthesized_expression(subject)) {
			subject = subject.expression;
		}
		if (!this._expression_shape.is_identifier(subject) || visited.has(subject)) {
			return subject.getText(subject.getSourceFile());
		}
		visited.add(subject);
		const initializer = this.constant_alias_initializer(subject);
		if (initializer !== subject) {
			return this.typeof_subject(initializer, visited);
		}
		return subject.getText(subject.getSourceFile());
	}

	/** Responsibilities: _matching typeof subject count_. **/
	private count_typeof_expressions(root: ts.Node, subject: string): number {
		let count = 0;
		const visit = (child: ts.Node): void => {
			if (!this._expression_wrappers.is_type_of(child)) {
				this._traversal.for_each_child(child, visit);
				return;
			}
			const candidate_subject = this.typeof_subject(child.expression, new Set());
			if (candidate_subject === subject) {
				count += 1;
			}
			this._traversal.for_each_child(child, visit);
		};
		visit(root);
		return count;
	}

	/** Responsibilities: _primitive property classification_. **/
	private property_type(context: SourceFileAnalysisContext, name: string): boolean {
		const { source_file } = context;
		let cached = this._primitive_properties.get(source_file);
		if (cached === undefined) {
			cached = new Map<string, boolean>();
			this._primitive_properties.set(source_file, cached);
		}
		const cached_result = cached.get(name);
		if (cached_result !== undefined) {
			return cached_result;
		}
		const search = new PrimitivePropertySearch(source_file, name, this._ast_adapters);
		const found = search.find();
		cached.set(name, found);
		return found;
	}

	/** Responsibilities: _value rule dependency initialization_. **/
	public constructor(
		variable_declaration_index: TypeScriptVariableDeclarationIndexContract,
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_names: ExpressionNamesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._type_aliases = new TypeScriptExpressionAliases(
			"type",
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		this._variable_bindings = new Map<ts.SourceFile, TypeScriptVariableBindingContract>();
		this._variable_declaration_index = variable_declaration_index;
		this._primitive_properties = new WeakMap<ts.SourceFile, Map<string, boolean>>();
		this._callable_body = new TypeScriptCallableBody(
			TYPE_SCRIPT_CALLABLE_BODY_KINDS,
			ast_adapters.expressions.typescript,
		);
		this._member_declarations = ast_adapters.declarations.members;
		this._callable_declarations = ast_adapters.declarations.callables;
		this._expression_shape = ast_adapters.expressions.shape;
		this._expression_wrappers = ast_adapters.expressions.wrappers;
		this._traversal = ast_adapters.compiler.traversal;
		this._compiler_semantics = ast_adapters.compiler.compiler_semantics;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _reporting repeated typeof checks_. **/
	public repeated_typeof(node: ts.TypeOfExpression): boolean {
		let owner: ts.Node | undefined = node.parent;
		while (owner !== undefined) {
			if (this._callable_declarations.is_function_like(owner)) {
				break;
			}
			owner = owner.parent;
		}
		if (owner === undefined) {
			return false;
		}
		const subject = this.typeof_subject(node.expression, new Set());
		return this._callable_body.resolve(owner, false, (body) => this.count_typeof_expressions(body, subject) > 1);
	}

	/** Responsibilities: _reporting primitive type operations_. **/
	public typed_primitive(expression: ts.Expression, source_file: ts.SourceFile): boolean {
		const context = { source_file };
		if (this._expression_wrappers.is_parenthesized_expression(expression)) {
			return this.typed_primitive(expression.expression, context.source_file);
		}
		if (this._expression_shape.is_identifier(expression)) {
			const bindings = this.source_bindings(context);
			return bindings.primitive(expression.text, expression);
		}
		if (this._expression_shape.is_property_access(expression)) {
			return this.property_type(context, expression.name.text);
		}
		return false;
	}

	/** Responsibilities: _reporting dynamic class checks_. **/
	public dynamic_class(node: ts.Node): boolean {
		if (!this._expression_shape.is_call_expression(node)) {
			return false;
		}
		if (!this._expression_shape.is_identifier(node.expression)) {
			return false;
		}
		return this._type_aliases.receiver({ expression: node.expression, node });
	}
}
