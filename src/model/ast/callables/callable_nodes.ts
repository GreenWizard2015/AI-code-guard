import type { CallableNodesContract } from "src/analysis_protocols";
import { PROTECTED_VISIBILITY } from "src/constants";
import { CONSTRUCTOR_NAME } from "src/constants";
import type { ClassCallableNodeCollection, TypeScriptCallableDataContract } from "src/model/protocols";
import type { CallableDataOptions, ClassCallableNodeOptions } from "src/model/types";
import type { TypeScriptAstModifierAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { AstClassNode, AstVisibility } from "src/types";
import type { AstCallableNode } from "src/types";
import ts from "typescript";

/** Responsibilities: _callable AST extraction_, _callable metadata classification_. **/
export class CallableNodes implements CallableNodesContract {
	private readonly _callable_data: TypeScriptCallableDataContract;
	private readonly _source_file: ts.SourceFile;
	private readonly _callable_adapter: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _member_adapter: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _modifier_adapter: TypeScriptAstModifierAdapterProtocol;

	/** Responsibilities: _callable declaration metadata_. **/
	private callable_declaration(node: AstCallableNode, accessor: boolean): AstCallableNode {
		return {
			...node,
			declaration: {
				...node.declaration,
				is_accessor: accessor,
			},
		};
	}

	/** Responsibilities: _callable class member collection_. **/
	private append_callable_member(member: ts.ClassElement, collection: ClassCallableNodeCollection): void {
		if (this._callable_adapter.is_constructor_declaration(member)) {
			collection.callables.push(
				this.callable_node({ member, callable: member, name: CONSTRUCTOR_NAME, owner: collection.owner }),
			);
			return;
		}
		const named_callables = this.named_callable_nodes(member, collection.owner);
		if (named_callables.length > 0) {
			collection.callables.push(...named_callables);
			return;
		}
		if (this._member_adapter.is_property_declaration(member)) {
			this.append_callable_property(member, collection.owner, collection.callables);
		}
	}

	/** Responsibilities: _method and accessor nodes_. **/
	private named_callable_nodes(candidate: ts.Node, owner: string): AstCallableNode[] {
		if (this._callable_adapter.is_method_declaration(candidate)) {
			const name = candidate.name.getText(this._source_file);
			return [this.callable_node({ member: candidate, callable: candidate, name, owner })];
		}
		if (this._callable_adapter.is_get_accessor(candidate)) {
			const name = candidate.name.getText(this._source_file);
			return [this.callable_node({ member: candidate, callable: candidate, name, owner })];
		}
		if (this._callable_adapter.is_set_accessor(candidate)) {
			const name = candidate.name.getText(this._source_file);
			return [this.callable_node({ member: candidate, callable: candidate, name, owner })];
		}
		return [];
	}

	/** Responsibilities: _callable property collection_. **/
	private append_callable_property(
		property: ts.PropertyDeclaration,
		owner: string,
		callables: AstCallableNode[],
	): void {
		const initializer = property.initializer;
		if (initializer === undefined) {
			return;
		}
		if (this._callable_adapter.is_arrow_function(initializer)) {
			const name = property.name.getText(this._source_file);
			callables.push(this.callable_node({ member: property, callable: initializer, name, owner }));
			return;
		}
		if (!this._callable_adapter.is_function_expression(initializer)) {
			return;
		}
		const name = property.name.getText(this._source_file);
		callables.push(this.callable_node({ member: property, callable: initializer, name, owner }));
	}

	/** Responsibilities: _class member visibility_. **/
	private member_visibility(member: ts.ClassElement): AstVisibility {
		if (member.name !== undefined) {
			if (member.name.kind === ts.SyntaxKind.PrivateIdentifier) {
				return "private";
			}
		}
		const modifiers = this._modifier_adapter.modifiers(member);
		if (modifiers.some((modifier) => modifier.kind === ts.SyntaxKind.PrivateKeyword)) {
			return "private";
		}
		if (modifiers.some((modifier) => modifier.kind === ts.SyntaxKind.ProtectedKeyword)) {
			return PROTECTED_VISIBILITY;
		}
		return "public";
	}

	/** Responsibilities: _class member modifier lookup_. **/
	/** Responsibilities: _callable AST node construction_. **/
	private callable_node(options: ClassCallableNodeOptions): AstCallableNode {
		const { member, callable, name, owner } = options;
		const callable_options = {
			name,
			node: callable,
			visibility: this.member_visibility(member),
			owner,
		} satisfies CallableDataOptions;
		let is_accessor = false;
		if (this._callable_adapter.is_get_accessor(member)) {
			is_accessor = true;
		}
		if (this._callable_adapter.is_set_accessor(member)) {
			is_accessor = true;
		}
		return this.callable_declaration(this._callable_data.callable_node(callable_options), is_accessor);
	}

	/** Responsibilities: _construction interface method AST_. **/
	private interface_method_nodes(node: ts.InterfaceDeclaration): AstCallableNode[] {
		return node.members.flatMap((member) => {
			if (!this._member_adapter.is_method_signature(member) || !member.name) {
				return [];
			}
			return [
				this._callable_data.callable_node({
					name: member.name.getText(this._source_file),
					node: member,
					visibility: "public",
					owner: "",
				}),
			];
		});
	}

	/** Responsibilities: _callable node construction initialization_. **/
	public constructor(
		callable_data: TypeScriptCallableDataContract,
		source_file: ts.SourceFile,
		callable_adapter: TypeScriptAstCallableDeclarationAdapterProtocol,
		member_adapter: TypeScriptAstMemberDeclarationAdapterProtocol,
		modifier_adapter: TypeScriptAstModifierAdapterProtocol,
	) {
		this._callable_data = callable_data;
		this._source_file = source_file;
		this._callable_adapter = callable_adapter;
		this._member_adapter = member_adapter;
		this._modifier_adapter = modifier_adapter;
	}

	/** Responsibilities: _construction interface AST class_. **/
	public interface_node(node: ts.InterfaceDeclaration): AstClassNode {
		const source_file = this._source_file;
		const base_class_names = (node.heritageClauses ?? []).flatMap((clause) => {
			if (clause.token !== ts.SyntaxKind.ExtendsKeyword) {
				return [];
			}
			return clause.types.map((type) => type.expression.getText(source_file));
		});
		return {
			identity: {
				name: node.name.text,
				start: source_file.getLineAndCharacterOfPosition(node.getStart(source_file)).line,
				end: source_file.getLineAndCharacterOfPosition(node.end - 1).line,
				lines: 0,
				sloc: 1,
			},
			structure: {
				interfaces: [],
				base_class_names,
				methods: this.interface_method_nodes(node),
				dependencies: [],
			},
			classification: { extends_external_class: false, type_contract: true, is_data_class: false, protocol: false },
			field_analysis: { fields: [], callback_fields: 0, inline_callback_fields: 0, untyped_fields: [] },
		};
	}

	/** Responsibilities: _construction class method AST_. **/
	public class_method_nodes(node: ts.ClassLikeDeclaration, fallback_name: string): AstCallableNode[] {
		let owner = fallback_name;
		if (node.name !== undefined) {
			owner = node.name.text;
		}
		const collection = { owner, callables: [] } satisfies ClassCallableNodeCollection;
		for (const member of node.members) {
			this.append_callable_member(member, collection);
		}
		return collection.callables;
	}

	/** Responsibilities: _construction variable callable AST_. **/
	public variable_callable_nodes(statement: ts.VariableStatement): AstCallableNode[] {
		const source_file = this._source_file;
		return statement.declarationList.declarations.flatMap((declaration) => {
			const initializer = declaration.initializer;
			if (initializer === undefined) {
				return [];
			}
			let callable: ts.ArrowFunction | ts.FunctionExpression | undefined;
			if (this._callable_adapter.is_arrow_function(initializer)) {
				callable = initializer;
			} else if (this._callable_adapter.is_function_expression(initializer)) {
				callable = initializer;
			}
			if (callable === undefined) {
				return [];
			}
			return [
				this._callable_data.callable_node({
					name: declaration.name.getText(source_file),
					node: callable,
					visibility: "public",
					owner: "",
				}),
			];
		});
	}

	/** Responsibilities: _construction function declaration AST_. **/
	public function_declaration_node(statement: ts.FunctionDeclaration): AstCallableNode {
		let name = "";
		if (statement.name !== undefined) {
			name = statement.name.text;
		}
		const options = {
			name,
			node: statement,
			visibility: "public",
			owner: "",
		} satisfies CallableDataOptions;
		return this._callable_data.callable_node(options);
	}
}
