import { VISIBILITY_MODIFIERS } from "src/constants";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstModifierAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import { TestPathKind } from "src/types";
import type { ClassFieldRuleState } from "src/types";
import { SyntaxKind } from "typescript";
import type ts from "typescript";

/** Responsibilities: _class member visibility policy_, _class field mutability policy_. **/
export class TypeScriptClassMemberPolicy {
	private readonly _node: ts.Node;
	private readonly _path_kinds: ReadonlySet<TestPathKind>;
	private readonly _callable_adapter: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _member_adapter: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _modifier_adapter: TypeScriptAstModifierAdapterProtocol;

	/** Responsibilities: _class member declaration check_. **/
	private is_class_member(): boolean {
		const member = this.callable_member() || this._member_adapter.is_property_declaration(this._node);
		const owner = this._node.parent;
		return member && this.class_owner(owner);
	}

	/** Responsibilities: _callable member classification_. **/
	private callable_member(): boolean {
		if (this._callable_adapter.is_constructor_declaration(this._node)) {
			return true;
		}
		if (this._callable_adapter.is_method_declaration(this._node)) {
			return true;
		}
		if (this._callable_adapter.is_get_accessor(this._node)) {
			return true;
		}
		return this._callable_adapter.is_set_accessor(this._node);
	}

	/** Responsibilities: _class owner classification_. **/
	private class_owner(owner: ts.Node): boolean {
		if (this._callable_adapter.is_class_declaration(owner)) {
			return true;
		}
		return this._callable_adapter.is_class_expression(owner);
	}

	/** Responsibilities: _class member policy initialization_. **/
	public constructor(
		node: ts.Node,
		path_kinds: ReadonlySet<TestPathKind>,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._node = node;
		this._path_kinds = path_kinds;
		this._callable_adapter = ast_adapters.declarations.callables;
		this._member_adapter = ast_adapters.declarations.members;
		this._modifier_adapter = ast_adapters.compiler.modifiers;
	}

	/** Responsibilities: _class member visibility requirement_. **/
	public requires_explicit_visibility(): boolean {
		const is_test_file = this._path_kinds.has(TestPathKind.TestFile);
		if (is_test_file || !this.is_class_member()) {
			return false;
		}
		return !this._modifier_adapter
			.modifiers(this._node)
			.some((modifier) => VISIBILITY_MODIFIERS.includes(modifier.kind));
	}

	/** Responsibilities: _class field mutability state_. **/
	public mutable(): boolean {
		if (this._path_kinds.has(TestPathKind.TestFile)) {
			return false;
		}
		if (!this._member_adapter.is_property_declaration(this._node)) {
			return false;
		}
		return !this._modifier_adapter
			.modifiers(this._node)
			.some((modifier) => modifier.kind === SyntaxKind.ReadonlyKeyword);
	}

	/** Responsibilities: _class member policy state_. **/
	public state(): ClassFieldRuleState {
		return {
			requires_explicit_visibility: this.requires_explicit_visibility(),
			mutable: this.mutable(),
		};
	}
}
