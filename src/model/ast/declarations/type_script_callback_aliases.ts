import type { TypeScriptCallbackAliasesContract } from "src/model/protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptAstTraversalAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { CallbackKind } from "src/types";
import type ts from "typescript";

/** Responsibilities: _callback alias source lookup_, _callback kind resolution_. **/
export class TypeScriptCallbackAliases implements TypeScriptCallbackAliasesContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _alias_name: string;
	private readonly _visited_aliases: Set<string>;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _expressions: TypeScriptAstExpressionAdapterDependencies;

	/** Responsibilities: _array binding initializer lookup_. **/
	private array_pattern_initializers(
		pattern: ts.ArrayBindingPattern,
		initializer: ts.ArrayLiteralExpression,
	): ts.Expression[] {
		const initializers: ts.Expression[] = [];
		for (const [index, element] of pattern.elements.entries()) {
			if (index >= initializer.elements.length) {
				continue;
			}
			const value = initializer.elements[index];
			if (value === undefined) {
				continue;
			}
			if (!this._members.is_binding_element(element)) {
				continue;
			}
			initializers.push(...this.binding_initializers(element.name, value));
		}
		return initializers;
	}

	/** Responsibilities: _object binding property lookup_. **/
	private object_values(initializer: ts.ObjectLiteralExpression, property_name: string): ts.Expression[] {
		for (const property of initializer.properties) {
			if (this._expressions.shape.is_property_assignment(property)) {
				if (property.name.getText(this._source_file) === property_name) {
					return [property.initializer];
				}
			}
			if (this._expressions.shape.is_shorthand_assignment(property)) {
				if (property.name.text === property_name) {
					return [property.name];
				}
			}
		}
		return [];
	}

	/** Responsibilities: _object binding initializer lookup_. **/
	private object_pattern_initializers(
		pattern: ts.ObjectBindingPattern,
		initializer: ts.ObjectLiteralExpression,
	): ts.Expression[] {
		const initializers: ts.Expression[] = [];
		for (const element of pattern.elements) {
			if (!this._members.is_binding_element(element)) {
				continue;
			}
			let property_name = element.name.getText(this._source_file);
			if (element.propertyName !== undefined) {
				property_name = element.propertyName.getText(this._source_file);
			}
			for (const value of this.object_values(initializer, property_name)) {
				initializers.push(...this.binding_initializers(element.name, value));
			}
		}
		return initializers;
	}

	/** Responsibilities: _binding initializer lookup_. **/
	private binding_initializers(pattern: ts.BindingName, initializer: ts.Expression): ts.Expression[] {
		if (this._expressions.shape.is_identifier(pattern)) {
			if (pattern.text === this._alias_name) {
				return [initializer];
			}
			return [];
		}
		if (this._members.is_array_pattern(pattern)) {
			if (this._expressions.shape.is_array_literal(initializer)) {
				return this.array_pattern_initializers(pattern, initializer);
			}
		}
		if (this._members.is_object_pattern(pattern)) {
			if (this._expressions.shape.is_object_literal(initializer)) {
				return this.object_pattern_initializers(pattern, initializer);
			}
		}
		return [];
	}

	/** Responsibilities: _callback initializer classification_. **/
	private initializer_kind(initializer: ts.Expression): CallbackKind {
		if (this._callables.is_arrow_function(initializer)) {
			return "inline";
		}
		if (this._callables.is_function_expression(initializer)) {
			return "inline";
		}
		if (!this._expressions.shape.is_identifier(initializer)) {
			return "none";
		}
		const aliases = new TypeScriptCallbackAliases(
			this._source_file,
			initializer.text,
			this._visited_aliases,
			this._ast_adapters,
		);
		return aliases.kind();
	}

	/** Responsibilities: _callback alias initialization_. **/
	public constructor(
		source_file: ts.SourceFile,
		alias_name: string,
		visited_aliases: Set<string>,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._source_file = source_file;
		this._alias_name = alias_name;
		this._visited_aliases = visited_aliases;
		this._ast_adapters = ast_adapters;
		this._traversal = ast_adapters.compiler.traversal;
		this._members = ast_adapters.declarations.members;
		this._callables = ast_adapters.declarations.callables;
		this._expressions = ast_adapters.expressions;
	}

	/** Responsibilities: _callback alias initializer collection_. **/
	public initializers(): ts.Expression[] {
		const initializers: ts.Expression[] = [];
		const visit = (node: ts.Node): void => {
			if (this._members.is_variable_declaration(node)) {
				if (node.initializer !== undefined) {
					initializers.push(...this.binding_initializers(node.name, node.initializer));
				}
			}
			this._traversal.for_each_child(node, visit);
		};
		visit(this._source_file);
		return initializers;
	}

	/** Responsibilities: _callback alias kind resolution_. **/
	public kind(): CallbackKind {
		if (this._visited_aliases.has(this._alias_name)) {
			return "none";
		}
		this._visited_aliases.add(this._alias_name);
		for (const initializer of this.initializers()) {
			const kind = this.initializer_kind(initializer);
			if (kind !== "none") {
				return kind;
			}
		}
		return "none";
	}
}
