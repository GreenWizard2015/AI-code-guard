import { READONLY_BUILTIN_TYPES, TYPESCRIPT_ARRAY_TYPE_NAME } from "src/constants";
import { COLLECTION_TYPE_NAMES } from "src/constants";
import { TypeScriptAstTypeShape } from "src/rules/typescript/syntax-rules/ast/verifier/class-state/type_script_ast_type_shape";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptClassFieldClassification,
	TypeScriptClassFieldClassifierContract,
} from "src/typescript_analysis_protocols";
import ts from "typescript";

/** Responsibilities: _class field classification_, _collection ownership_. **/
export class TypeScriptClassFieldClassifier implements TypeScriptClassFieldClassifierContract {
	private readonly _declaration: ts.ClassLikeDeclaration;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _collection type recognition_. **/
	private collection_name(name: string): boolean {
		if (name === TYPESCRIPT_ARRAY_TYPE_NAME) {
			return true;
		}
		if (COLLECTION_TYPE_NAMES.has(name)) {
			return true;
		}
		return READONLY_BUILTIN_TYPES.has(name);
	}

	/** Responsibilities: _restricted field modifier recognition_. **/
	private restricted_visibility(modifiers: readonly ts.Modifier[]): boolean {
		for (const modifier of modifiers) {
			if (modifier.kind === ts.SyntaxKind.PrivateKeyword) {
				return true;
			}
			if (modifier.kind === ts.SyntaxKind.ProtectedKeyword) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _field visibility classification_. **/
	private is_public(field_member: ts.PropertyDeclaration): boolean {
		const can_have_modifiers = this._typescript.traversal.modifier_target(field_member).visit(
			() => true,
			() => false,
		);
		if (!can_have_modifiers) {
			return true;
		}
		const modifiers = this._typescript.traversal.modifiers(field_member);
		if (modifiers === undefined) {
			return true;
		}
		return !this.restricted_visibility(modifiers);
	}

	/** Responsibilities: _inferred collection field classification_. **/
	private inferred_collection(collection_member: ts.PropertyDeclaration): boolean {
		const initializer = collection_member.initializer;
		if (initializer === undefined) {
			return false;
		}
		return this._typescript.expression_construction.new_expression(initializer).visit(
			(new_expression) =>
				this._typescript.syntax.identifier(new_expression.expression).visit(
					(identifier) => this.collection_name(identifier.text),
					() => false,
				),
			() => false,
		);
	}

	/** Responsibilities: _field type classification_. **/
	private field_shape(field_member: ts.PropertyDeclaration): TypeScriptClassFieldClassification {
		const type = field_member.type;
		if (type === undefined) {
			const collection = this.inferred_collection(field_member);
			return { data: collection, scalar: false, collection, is_public: this.is_public(field_member) };
		}
		const shape = new TypeScriptAstTypeShape(
			type,
			this._ast_adapters.module_analysis.type_nodes,
			this._ast_adapters.expressions.shape,
		);
		return {
			data: shape.data_type(),
			scalar: shape.scalar_type(),
			collection: shape.collection_type(),
			is_public: this.is_public(field_member),
		};
	}

	/** Responsibilities: _field type classification_. **/
	/** Responsibilities: _collection argument inspection_. **/
	private has_collection_argument(node: ts.NewExpression): boolean {
		for (const argument of node.arguments ?? []) {
			const is_collection = this._typescript.expression_shape.property_access_expression(argument).visit(
				(property_access) =>
					property_access.expression.kind === ts.SyntaxKind.ThisKeyword &&
					this.field(property_access.name.text).collection,
				() => false,
			);
			if (is_collection) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _collection field availability check_. **/
	private has_collection_field(): boolean {
		for (const member of this._declaration.members) {
			const has_collection = this._typescript.member_declaration.property_declaration(member).visit(
				(property) => this.field_shape(property).collection,
				() => false,
			);
			if (has_collection) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _collection delegation tree scan_. **/
	private subtree_delegates_collection(): boolean {
		const pending: ts.Node[] = [this._declaration];
		while (pending.length > 0) {
			const node = pending.pop();
			if (node === undefined) {
				continue;
			}
			const delegates = this._typescript.expression_construction.new_expression(node).visit(
				(expression) => this.has_collection_argument(expression),
				() => false,
			);
			if (delegates) {
				return true;
			}
			this._typescript.traversal.for_each_child(node, (child) => {
				pending.push(child);
			});
		}
		return false;
	}

	/** Responsibilities: _class field classifier initialization_. **/
	public constructor(declaration: ts.ClassLikeDeclaration, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._declaration = declaration;
		this._ast_adapters = ast_adapters;
		this._typescript = ast_adapters.typescript;
	}

	/** Responsibilities: _collection delegation detection_. **/
	public field(name: string): TypeScriptClassFieldClassification {
		for (const member of this._declaration.members) {
			const classification = this._typescript.member_declaration.property_declaration(member).visit(
				(property) =>
					this._typescript.syntax.identifier(property.name).visit(
						(identifier) => {
							if (identifier.text === name) {
								return this.field_shape(property);
							}
							return undefined;
						},
						() => undefined,
					),
				() => undefined,
			);
			if (classification !== undefined) {
				return classification;
			}
		}
		return { data: false, scalar: false, collection: false, is_public: false };
	}

	/** Responsibilities: _field classification lookup_. **/
	public delegates_collection(): boolean {
		return this.has_collection_field() && this.subtree_delegates_collection();
	}
}
