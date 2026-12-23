import { FakeObjectAssignmentAnalysis } from "src/linting/test-support/fake_object_assignment_analysis";
import { FakeObjectReturnAnalysis } from "src/linting/test-support/fake_object_return_analysis";
import type {
	FakeObjectOptions,
	ModuleLevelObjectContract,
	TypeScriptCallableDeclarationAdapters,
} from "src/linting/test-support/types";
import type { FakeObjectContract } from "src/shared_services_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptCallableAliasesContract,
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectCallableAliasesContract,
} from "src/typescript_runtime_protocols";
import { SyntaxKind } from "typescript";
import type ts from "typescript";

/** Responsibilities: _callable object properties identification_, _fake objects classification_. **/
export class FakeObject implements FakeObjectContract {
	private readonly _callable_aliases: TypeScriptCallableAliasesContract;
	private readonly _expression_aliases: TypeScriptExpressionAliasesContract;
	private readonly _object_aliases: TypeScriptObjectCallableAliasesContract;
	private readonly _callable_kinds: Set<ts.SyntaxKind>;
	private readonly _contract_assignment: FakeObjectAssignmentAnalysis;
	private readonly _return_analysis: FakeObjectReturnAnalysis;
	private readonly _module_contract_object: ModuleLevelObjectContract;
	private readonly _declarations: TypeScriptCallableDeclarationAdapters;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _callable shorthand member classification_. **/
	private callable_shorthand(property: ts.ShorthandPropertyAssignment): boolean {
		if (this._callable_aliases.contains(property.name, property)) {
			return true;
		}
		return this._object_aliases.contains(property.name, property);
	}

	/** Responsibilities: _callable assigned member classification_. **/
	private callable_assignment(property: ts.PropertyAssignment): boolean {
		const initializer = this._expression_aliases.unwrapped(property.initializer);
		if (this._callable_kinds.has(initializer.kind)) {
			return true;
		}
		if (this._callable_aliases.contains(initializer, property)) {
			return true;
		}
		return this._object_aliases.contains(initializer, property);
	}

	/** Responsibilities: _external contract object classification_. **/
	private external_contract_object(node: ts.ObjectLiteralExpression, parent: ts.Node): boolean {
		const constructor_argument = this._contract_assignment.constructor_argument(node, parent);
		if (constructor_argument) {
			return true;
		}
		const external_initializer = this._contract_assignment.external_initializer(parent);
		if (external_initializer) {
			return true;
		}
		return this._contract_assignment.external_contract_assignment(node);
	}

	/** Responsibilities: _callable property kinds_. **/
	private callable_method(property: ts.ObjectLiteralElementLike): boolean {
		const method = this._declarations.callables.is_method_declaration(property);
		const getter = this._declarations.callables.is_get_accessor(property);
		const setter = this._declarations.callables.is_set_accessor(property);
		return method || getter || setter;
	}

	/** Responsibilities: _fake object dependencies_. **/
	public constructor(options: FakeObjectOptions) {
		this._callable_aliases = options.callable_aliases;
		this._expression_aliases = options.expression_aliases;
		this._callable_kinds = new Set([
			SyntaxKind.MethodDeclaration,
			SyntaxKind.GetAccessor,
			SyntaxKind.SetAccessor,
			SyntaxKind.ArrowFunction,
			SyntaxKind.FunctionExpression,
		]);
		this._object_aliases = options.object_aliases;
		this._module_contract_object = options.module_contract_object;
		this._declarations = options.ast_adapters.declarations;
		this._expression_shape = options.ast_adapters.expressions.shape;
		this._contract_assignment = new FakeObjectAssignmentAnalysis(
			options.external_contract_types,
			options.ast_adapters.declarations,
			options.ast_adapters.expressions.shape,
			options.ast_adapters.compiler_semantics,
		);
		this._return_analysis = new FakeObjectReturnAnalysis(
			options.ast_adapters.declarations,
			options.ast_adapters.expressions.shape,
			options.ast_adapters.expression_wrappers,
			options.ast_adapters.traversal,
			options.ast_adapters.control_statements,
		);
	}

	/** Responsibilities: _callable object member classification_. **/
	public callable_member(property: ts.ObjectLiteralElementLike): boolean {
		if (this.callable_method(property)) {
			return true;
		}
		if (this._expression_shape.is_shorthand_assignment(property)) {
			return this.callable_shorthand(property);
		}
		if (this._expression_shape.is_property_assignment(property)) {
			return this.callable_assignment(property);
		}
		return false;
	}

	/** Responsibilities: _callable property detection_. **/
	public contains_callable_property(object_literal: ts.ObjectLiteralExpression): boolean {
		for (const property of object_literal.properties) {
			if (this.callable_member(property)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _object literal classification_. **/
	public fake_object(node: ts.Node): boolean {
		if (!this._expression_shape.is_object_literal(node)) {
			return false;
		}
		const parent = node.parent;
		if (this._module_contract_object.shared_contract(parent, node)) {
			return true;
		}
		if (this.external_contract_object(node, parent)) {
			return false;
		}
		const local_return = this._return_analysis.local_object_return(node);
		if (local_return) {
			return false;
		}
		return this.contains_callable_property(node);
	}
}
