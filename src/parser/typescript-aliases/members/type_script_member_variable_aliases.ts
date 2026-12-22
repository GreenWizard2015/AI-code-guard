import { TypeScriptBindingAliases } from "src/parser/type_script_binding_aliases";
import type {
	AccessAliasRequest,
	DestructuredLiteralAliasRequest,
	IdentifierLiteralAliasRequest,
	MemberAliasRequest,
	TypeScriptMemberVariableAliasesDependencies,
} from "src/parser/typescript-aliases/members/type_script_member_variable_alias_types";
import type { MemberBindingAliasQuery } from "src/parser/typescript-aliases/protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type {
	CallableExpressionUnwrapper,
	CallableMemberAliasAppender,
	CallableMemberValueAppender,
} from "src/runtime_types";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { VariableAliasContext } from "src/typescript_analysis_protocols";
import type { TypeScriptMemberVariableAliasesContract } from "src/typescript_analysis_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _property variable alias collection_, _destructured binding resolution_. **/
export class TypeScriptMemberVariableAliases implements TypeScriptMemberVariableAliasesContract {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _binding_aliases: TypeScriptBindingAliases;
	private readonly _target_aliases: TypeScriptExpressionAliasesContract;
	private readonly _add_alias: CallableMemberAliasAppender;
	private readonly _append_value: CallableMemberValueAppender;
	private readonly _unwrap_expression: CallableExpressionUnwrapper;

	/** Responsibilities: _destructured member alias collection_. **/
	private append_binding_aliases(query: MemberBindingAliasQuery): boolean {
		let changed = false;
		for (const element of query.binding.elements) {
			if (element.kind !== ts.SyntaxKind.BindingElement) {
				continue;
			}
			if (element.name.kind !== ts.SyntaxKind.Identifier) {
				continue;
			}
			const property_name = this._expression_names.static_binding_name(element);
			if (this._add_alias(query.aliases, element.name.text, property_name)) {
				changed = true;
			}
		}
		return changed;
	}

	/** Responsibilities: _identifier literal alias collection_. **/
	private append_identifier_alias(request: IdentifierLiteralAliasRequest): boolean {
		const { context, initializer, declaration_name } = request;
		return this._append_value({
			aliases: context.aliases,
			name: declaration_name.text,
			initializer,
			node: context.node,
		});
	}

	/** Responsibilities: _binding literal alias collection_. **/
	private append_literal_aliases(context: VariableAliasContext): boolean {
		const initializer = context.node.initializer;
		if (initializer === undefined) {
			return false;
		}
		const declaration_name = context.node.name;
		if (declaration_name.kind === ts.SyntaxKind.Identifier) {
			return this.append_identifier_alias({ context, initializer, declaration_name });
		}
		if (declaration_name.kind === ts.SyntaxKind.ObjectBindingPattern) {
			return this.append_destructured_aliases({ context, initializer, binding: declaration_name });
		}
		if (declaration_name.kind === ts.SyntaxKind.ArrayBindingPattern) {
			return this.append_destructured_aliases({ context, initializer, binding: declaration_name });
		}
		return false;
	}

	/** Responsibilities: _destructured literal alias collection_. **/
	private append_destructured_aliases(request: DestructuredLiteralAliasRequest): boolean {
		const { context, initializer, binding } = request;
		return this._binding_aliases.append_binding_aliases(
			new Set<string>(),
			binding,
			initializer,
			(expression) => this._unwrap_expression(expression),
			(name, value) =>
				this._append_value({
					aliases: context.aliases,
					name,
					initializer: value,
					node: context.node,
				}),
		);
	}

	/** Responsibilities: _property access alias binding_. **/
	private append_access_alias(request: AccessAliasRequest): boolean {
		const { context, property_access } = request;
		const { node, aliases } = context;
		if (node.name.kind !== ts.SyntaxKind.Identifier) {
			return false;
		}
		if (!this._target_aliases.receiver({ expression: property_access.expression, node })) {
			return false;
		}
		return this._add_alias(aliases, node.name.text, property_access.name.text);
	}

	/** Responsibilities: _member alias collection_. **/
	private append_member_aliases(request: MemberAliasRequest): boolean {
		const { context, initializer } = request;
		const { node, aliases } = context;
		const object_binding = node.name.kind === ts.SyntaxKind.ObjectBindingPattern;
		if (!object_binding) {
			return this.append_property_aliases(request);
		}
		const identifier_initializer = this._expression_shape.is_identifier(initializer);
		if (!identifier_initializer) {
			return this.append_property_aliases(request);
		}
		const receiver_alias = this._target_aliases.receiver({ expression: initializer, node });
		if (receiver_alias) {
			return this.append_binding_aliases({ aliases, binding: node.name });
		}
		return this.append_property_aliases(request);
	}

	/** Responsibilities: _property member alias collection_. **/
	private append_property_aliases(request: MemberAliasRequest): boolean {
		const { context, initializer } = request;
		const { node, aliases } = context;
		if (!this._expression_shape.is_property_access(initializer)) {
			return false;
		}
		if (this.append_access_alias({ context, property_access: initializer })) {
			return true;
		}
		if (node.name.kind !== ts.SyntaxKind.ObjectBindingPattern) {
			return false;
		}
		const receives_alias = this._target_aliases.receiver({ expression: initializer, node });
		if (!receives_alias) {
			return false;
		}
		return this.append_binding_aliases({ aliases, binding: node.name });
	}

	/** Responsibilities: _member alias dependencies_. **/
	public constructor(dependencies: TypeScriptMemberVariableAliasesDependencies) {
		this._expression_names = dependencies.expression_names;
		this._expression_shape = dependencies.expression_shape;
		this._binding_aliases = new TypeScriptBindingAliases(this._expression_names);
		this._target_aliases = dependencies.target_aliases;
		this._add_alias = dependencies.add_alias;
		this._append_value = dependencies.append_value;
		this._unwrap_expression = dependencies.unwrap_expression;
	}

	/** Responsibilities: _member variable alias collection_. **/
	public append(query: VariableAliasContext): boolean {
		const initializer = query.node.initializer;
		if (initializer === undefined) {
			return false;
		}
		const changed = this.append_member_aliases({ context: query, initializer });
		if (this.append_literal_aliases(query)) {
			return true;
		}
		return changed;
	}
}
