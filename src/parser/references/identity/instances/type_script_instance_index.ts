import { MathAdapter } from "src/core/math_adapter";
import type ts from "typescript";

import type {
	TypeScriptInstanceBinding,
	TypeScriptInstanceBindingsContract,
	TypeScriptInstanceStoreContract,
} from "src/model/protocols";
import type { DestructuredAlias } from "src/model/types";
import type { TypeScriptInstanceLookup } from "src/model/types";
import type { DestructuredInstanceOptions } from "src/model/types";
import { TypeScriptLexicalScope } from "src/parser/references/instance/type_script_lexical_scope";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";

/** Responsibilities: _scoped instance indexing_, _destructured alias storage_. **/
export class TypeScriptInstanceIndex implements TypeScriptInstanceStoreContract {
	private readonly _scope_resolver: TypeScriptLexicalScope;
	private readonly _instances: TypeScriptInstanceBindingsContract;
	private readonly _imported_instances: Map<string, string>;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;

	/** Responsibilities: _binding position search_. **/
	private binding_position(bindings: readonly TypeScriptInstanceBinding[], reference_start: number): number {
		const math_adapter = new MathAdapter();
		let lower = 0;
		let upper = bindings.length;
		while (lower < upper) {
			const middle = lower + math_adapter.floor((upper - lower) / 2);
			const binding = bindings[middle];
			if (binding === undefined || binding.start > reference_start) {
				upper = middle;
			} else {
				lower = middle + 1;
			}
		}
		return lower - 1;
	}

	/** Responsibilities: _binding owner before reference_. **/
	private binding_owner(bindings: readonly TypeScriptInstanceBinding[], reference: ts.Node): TypeScriptInstanceLookup {
		const reference_start = reference.getStart(reference.getSourceFile());
		const binding = bindings[this.binding_position(bindings, reference_start)];
		if (binding === undefined) {
			return { bound: false, value: "" };
		}
		return { bound: true, value: binding.owner };
	}

	/** Responsibilities: _initialization source file scope_. **/
	public constructor(
		source_file: ts.SourceFile,
		instances: TypeScriptInstanceBindingsContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._instances = instances;
		this._imported_instances = new Map<string, string>();
		this._scope_resolver = new TypeScriptLexicalScope(source_file, ast_adapters);
		this._expression_shape = ast_adapters.expressions.shape;
		this._members = ast_adapters.declarations.members;
	}

	/** Responsibilities: _instance owner more addition_. **/
	public add(name: string, owner: string, ...nodes: ts.Node[]): void {
		const node = nodes[0];
		if (node) {
			let scope = this._scope_resolver.declaration_scope(node);
			if (this._expression_shape.is_binary_expression(node)) {
				if (this._expression_shape.is_identifier(node.left)) {
					scope = this._scope_resolver.assignment_scope(node);
				}
			}
			this._instances.add(scope, name, node, owner);
			return;
		}
		this._imported_instances.set(name, owner);
	}

	/** Responsibilities: _instance owner supplied addition_. **/
	public add_all(entries: readonly DestructuredAlias[], node: ts.Node): void {
		for (const entry of entries) {
			this.add(entry.name, entry.owner, node);
		}
	}

	/** Responsibilities: _indexing instances introduced destructured_. **/
	public add_destructured(options: DestructuredInstanceOptions): void {
		const { node, initializer, current_owner, source_file, property_state } = options;
		if (!this._members.is_object_pattern(node.name)) {
			return;
		}
		this.add_all(property_state.destructured_aliases(node.name, source_file, initializer, current_owner), node);
	}

	/** Responsibilities: _resolution indexing owner name_. **/
	public instance_owner(name: string, node: ts.Node): TypeScriptInstanceLookup {
		for (const scope of this._scope_resolver.scope_chain(node)) {
			const owner = this.binding_owner(this._instances.bindings(scope, name), node);
			if (owner.bound) {
				return owner;
			}
		}
		const imported_owner = this._imported_instances.get(name);
		if (imported_owner !== undefined) {
			return { bound: true, value: imported_owner };
		}
		return { bound: false, value: "" };
	}
}
