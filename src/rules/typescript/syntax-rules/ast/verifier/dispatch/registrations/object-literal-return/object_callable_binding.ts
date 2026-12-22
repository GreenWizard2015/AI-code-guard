import { ObjectCallableBindingPatterns } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/object_callable_binding_patterns";
import type { ObjectCallableBindingPatternState } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { FakeObjectContract, ObjectCallableBindingContract } from "src/shared_services_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstDeclarationAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _callable scope traversal_, _alias fixed-point collection_. **/
export class ObjectCallableBinding implements ObjectCallableBindingContract {
	private readonly _scope: ts.Node;
	private readonly _state: ObjectCallableBindingPatternState;
	private readonly _patterns: ObjectCallableBindingPatterns;
	private readonly _declaration_adapters: TypeScriptAstDeclarationAdapterDependencies;

	/** Responsibilities: _callable declaration scope_. **/
	private append_scope(node: ts.Node): boolean {
		let changed = false;
		if (this._declaration_adapters.members.is_variable_declaration(node)) {
			if (this._patterns.append_declaration(node)) {
				changed = true;
			}
		}
		node.forEachChild((child) => {
			if (this.append_scope(child)) {
				changed = true;
			}
		});
		return changed;
	}

	/** Responsibilities: _callable binding initialization_. **/
	public constructor(
		fake_object: FakeObjectContract,
		scope: ts.Node,
		expression_names: ExpressionNamesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._scope = scope;
		this._declaration_adapters = ast_adapters.declarations;
		this._state = {
			expression_names,
			fake_object,
			aliases: new Set<string>(),
			declaration_adapters: ast_adapters.declarations,
			expression_adapters: ast_adapters.expressions,
			typescript_adapters: ast_adapters.typescript,
		};
		this._patterns = new ObjectCallableBindingPatterns(this._state);
	}

	/** Responsibilities: _scope callable alias collection_. **/
	public collect(): ReadonlySet<string> {
		let changed = true;
		while (changed) {
			changed = this.append_scope(this._scope);
		}
		return this._state.aliases;
	}
}
