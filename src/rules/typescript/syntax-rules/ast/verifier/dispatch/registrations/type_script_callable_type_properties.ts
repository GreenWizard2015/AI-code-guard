import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptCallableTypePropertiesContract,
	TypeScriptStaticKeyAliasesContract,
} from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _callable object property collection_, _class interface property collection_. **/
export class TypeScriptCallableTypeProperties implements TypeScriptCallableTypePropertiesContract {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _callable_member_kinds: Set<ts.SyntaxKind>;
	private readonly _static_key_aliases: TypeScriptStaticKeyAliasesContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _typed function property extension_. **/
	private append_function_property(properties: Set<string>, name: string, member: ts.PropertySignature): void {
		if (member.type === undefined) {
			return;
		}
		this._typescript.callable_declaration.function_type_node(member.type).visit(
			() => {
				properties.add(name);
			},
			() => undefined,
		);
	}

	/** Responsibilities: _typed callable property extension_. **/
	private append_property(properties: Set<string>, member: ts.TypeElement): void {
		if (member.name === undefined) {
			return;
		}
		const name = this.property_name(member.name);
		if (name.length === 0) {
			return;
		}
		if (this._callable_member_kinds.has(member.kind)) {
			properties.add(name);
			return;
		}
		this._typescript.member_declaration.property_signature(member).visit(
			(property) => this.append_function_property(properties, name, property),
			() => undefined,
		);
	}

	/** Responsibilities: _callable type property composition_. **/
	public constructor(
		expression_names: ExpressionNamesContract,
		static_key_aliases: TypeScriptStaticKeyAliasesContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._expression_names = expression_names;
		this._callable_member_kinds = new Set([ts.SyntaxKind.MethodSignature]);
		this._static_key_aliases = static_key_aliases;
		this._typescript = typescript;
	}

	/** Responsibilities: _typed property name resolution_. **/
	public property_name(name: ts.PropertyName): string {
		const literal_name = this._expression_names.static_property_name(name);
		if (literal_name !== "") {
			return literal_name;
		}
		return this._typescript.syntax.computed_property_name(name).visit(
			(computed) => this._static_key_aliases.value(computed.expression, computed),
			() => "",
		);
	}

	/** Responsibilities: _type literal callable properties_. **/
	public object_properties(type: ts.TypeLiteralNode): Set<string> {
		const properties = new Set<string>();
		for (const member of type.members) {
			this.append_property(properties, member);
		}
		return properties;
	}

	/** Responsibilities: _interface callable properties_. **/
	public interface_properties(node: ts.InterfaceDeclaration): Set<string> {
		const properties = new Set<string>();
		for (const member of node.members) {
			this.append_property(properties, member);
		}
		return properties;
	}

	/** Responsibilities: _class callable properties_. **/
	public class_properties(node: ts.ClassDeclaration): Set<string> {
		const properties = new Set<string>();
		for (const member of node.members) {
			this._typescript.callable_declaration.method_declaration(member).visit(
				(method) => {
					if (method.name === undefined) {
						return;
					}
					const name = this.property_name(method.name);
					if (name.length > 0) {
						properties.add(name);
					}
				},
				() => undefined,
			);
		}
		return properties;
	}
}
