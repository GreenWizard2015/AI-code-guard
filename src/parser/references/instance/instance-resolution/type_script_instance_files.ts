import type {
	TypeScriptInstanceFileScopeContract,
	TypeScriptInstanceFilesContract,
	TypeScriptInstanceOwner,
	TypeScriptLexicalScopeContract,
	TypeScriptPropertyInstanceFilesContract,
} from "src/model/protocols";
import type {
	TypeScriptInstanceBindingNamesContract,
	TypeScriptInstanceFileIdentityContract,
} from "src/model/protocols";
import { TYPESCRIPT_DECLARATION_CATEGORY } from "src/parser/references/instance/instance-resolution/constants";
import { TypeScriptInstanceClassIdentity } from "src/parser/references/instance/instance-resolution/type_script_instance_class_identity";
import { TypeScriptInstanceFileIdentity } from "src/parser/references/instance/instance-resolution/type_script_instance_file_identity";
import { TypeScriptInstanceFileScope } from "src/parser/references/instance/instance-resolution/type_script_instance_file_scope";
import type {
	TypeScriptDeclarationCategory,
	TypeScriptInstanceFileCollectionOwnerContract,
	TypeScriptInstanceFileIdentityAdapters,
} from "src/parser/references/instance/instance-resolution/types";
import { TypeScriptLexicalScope } from "src/parser/references/instance/type_script_lexical_scope";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstTraversalAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstModifierAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _instance declaration collection_, _instance file identities_, _lexical instance resolution_. **/
export class TypeScriptInstanceFiles
	implements TypeScriptInstanceFilesContract, TypeScriptInstanceFileCollectionOwnerContract
{
	private readonly _imported_binding_files: ReadonlyMap<string, string>;
	private readonly _instance_files: Map<ts.Node, TypeScriptInstanceFileScopeContract>;
	private readonly _scope_resolver: TypeScriptLexicalScopeContract;
	private readonly _file_resolver: TypeScriptInstanceFileIdentityContract;
	private readonly _class_resolver: TypeScriptInstanceClassIdentity;
	private readonly _declaration_names: TypeScriptInstanceBindingNamesContract;
	private readonly _properties: TypeScriptPropertyInstanceFilesContract;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _declaration_callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _declaration_members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _declaration_named: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _modifier_adapter: TypeScriptAstModifierAdapterProtocol;
	private readonly _parameter_property_kinds: ReadonlySet<ts.SyntaxKind>;

	/** Responsibilities: _instance declaration category_. **/
	private declaration_category(declaration: ts.Node): TypeScriptDeclarationCategory {
		const is_variable_declaration = this._declaration_members.is_variable_declaration(declaration);
		const is_parameter_declaration = this._declaration_members.is_parameter(declaration);
		if (is_variable_declaration || is_parameter_declaration) {
			return TYPESCRIPT_DECLARATION_CATEGORY.BINDING;
		}
		const is_property_declaration = this._declaration_members.is_property_declaration(declaration);
		const is_property_signature = this._declaration_members.is_property_signature(declaration);
		if (is_property_declaration || is_property_signature) {
			return TYPESCRIPT_DECLARATION_CATEGORY.PROPERTY_HELPER;
		}
		return TYPESCRIPT_DECLARATION_CATEGORY.OTHER;
	}

	/** Responsibilities: _named declaration ownership_. **/
	private declaration_owner(declaration: ts.NamedDeclaration): TypeScriptInstanceOwner {
		let owner_class = "";
		if (declaration.name !== undefined) {
			owner_class = declaration.name.getText();
		}
		return { owner_file: declaration.getSourceFile().fileName, owner_class };
	}

	/** Responsibilities: _declaration assignment collection_. **/
	private collect_assignment(candidate: ts.Node): void {
		if (!this._expression_shape.is_binary_expression(candidate)) {
			return;
		}
		if (!this._expression_shape.is_identifier(candidate.left)) {
			return;
		}
		if (candidate.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
			return;
		}
		this.scope_files(candidate).append(
			candidate,
			this._file_resolver.file(candidate),
			this._class_resolver.class_name(candidate),
		);
	}

	/** Responsibilities: _constructor parameter property collection_. **/
	private collect_parameter_property(
		parameter_declaration: ts.ParameterDeclaration,
		parameter_owner: TypeScriptInstanceOwner,
	): void {
		if (!this._declaration_callables.is_constructor_declaration(parameter_declaration.parent)) {
			return;
		}
		const modifiers = this._modifier_adapter.modifiers(parameter_declaration);
		if (!modifiers.some((modifier) => this._parameter_property_kinds.has(modifier.kind))) {
			return;
		}
		this._properties.collect(parameter_declaration, parameter_owner.owner_file, parameter_owner.owner_class);
	}

	/** Responsibilities: _declaration instance collection_. **/
	private collect_declaration(declaration_node: ts.Node, declaration_owner: TypeScriptInstanceOwner): void {
		const category = this.declaration_category(declaration_node);
		if (category === TYPESCRIPT_DECLARATION_CATEGORY.BINDING) {
			this.scope_files(declaration_node).append(
				declaration_node,
				this._file_resolver.file(declaration_node),
				this._class_resolver.class_name(declaration_node),
			);
		}
		this.collect_assignment(declaration_node);
		if (category === TYPESCRIPT_DECLARATION_CATEGORY.PROPERTY_HELPER) {
			this._properties.collect(declaration_node, declaration_owner.owner_file, declaration_owner.owner_class);
		}
		if (this._declaration_members.is_parameter(declaration_node)) {
			this.collect_parameter_property(declaration_node, declaration_owner);
		}
	}

	/** Responsibilities: _instance file state initialization_. **/
	public constructor(
		imported_binding_files: ReadonlyMap<string, string>,
		source_file: ts.SourceFile,
		properties: TypeScriptPropertyInstanceFilesContract,
		declaration_names: TypeScriptInstanceBindingNamesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._imported_binding_files = imported_binding_files;
		this._instance_files = new Map<ts.Node, TypeScriptInstanceFileScopeContract>();
		this._declaration_names = declaration_names;
		this._properties = properties;
		this._traversal = ast_adapters.compiler.traversal;
		this._expression_shape = ast_adapters.expressions.shape;
		this._declaration_callables = ast_adapters.declarations.callables;
		this._declaration_members = ast_adapters.declarations.members;
		this._declaration_named = ast_adapters.declarations.named;
		this._modifier_adapter = ast_adapters.compiler.modifiers;
		this._parameter_property_kinds = new Set([
			ts.SyntaxKind.PublicKeyword,
			ts.SyntaxKind.PrivateKeyword,
			ts.SyntaxKind.ProtectedKeyword,
			ts.SyntaxKind.ReadonlyKeyword,
		]);
		this._scope_resolver = new TypeScriptLexicalScope(source_file, ast_adapters);
		const identity_adapters: TypeScriptInstanceFileIdentityAdapters = {
			expressions: {
				shape: ast_adapters.expressions.shape,
				wrappers: ast_adapters.expressions.wrappers,
			},
			declarations: { members: ast_adapters.declarations.members },
			type_nodes: ast_adapters.module_analysis.type_nodes,
		};
		this._file_resolver = new TypeScriptInstanceFileIdentity(imported_binding_files, this, identity_adapters);
		this._class_resolver = new TypeScriptInstanceClassIdentity(this, identity_adapters);
	}

	/** Responsibilities: _scope instance file lookup_. **/
	public scope_files(scope_node: ts.Node): TypeScriptInstanceFileScopeContract {
		let scope = this._scope_resolver.declaration_scope(scope_node);
		if (this._expression_shape.is_binary_expression(scope_node)) {
			if (this._expression_shape.is_identifier(scope_node.left)) {
				scope = this._scope_resolver.assignment_scope(scope_node);
			}
		}
		let files = this._instance_files.get(scope);
		if (files === undefined) {
			files = new TypeScriptInstanceFileScope(this._declaration_names, this._file_resolver);
			this._instance_files.set(scope, files);
		}
		return files;
	}

	/** Responsibilities: _local instance declaration collection_. **/
	public collect(tree_node: ts.Node, tree_owner: TypeScriptInstanceOwner, local_class_names: Set<string>): void {
		let current_owner = tree_owner;
		if (this._declaration_callables.is_class_like(tree_node)) {
			current_owner = this.declaration_owner(tree_node);
			if (tree_node.name !== undefined) {
				local_class_names.add(tree_node.name.text);
			}
		} else if (this._declaration_named.is_interface_declaration(tree_node)) {
			current_owner = this.declaration_owner(tree_node);
		} else if (this._declaration_named.is_type_alias(tree_node)) {
			current_owner = this.declaration_owner(tree_node);
		}
		this.collect_declaration(tree_node, current_owner);
		this._traversal.for_each_child(tree_node, (child) => this.collect(child, current_owner, local_class_names));
	}

	/** Responsibilities: _instance file resolution_. **/
	public instance_file(file_name: string, file_query: ts.Node): string {
		for (const scope of this._scope_resolver.scope_chain(file_query)) {
			const files = this._instance_files.get(scope);
			if (files === undefined) {
				continue;
			}
			const instance_file = files.file(file_name, file_query);
			if (instance_file.bound) {
				return instance_file.value;
			}
		}
		const file = this._imported_binding_files.get(file_name);
		if (file === undefined) {
			return "";
		}
		return file;
	}

	/** Responsibilities: _instance class resolution_. **/
	public instance_class(class_name: string, class_query: ts.Node): string {
		for (const scope of this._scope_resolver.scope_chain(class_query)) {
			const files = this._instance_files.get(scope);
			if (files === undefined) {
				continue;
			}
			const class_lookup = files.class_name(class_name, class_query);
			if (class_lookup.bound) {
				return class_lookup.value;
			}
		}
		return "";
	}
}
