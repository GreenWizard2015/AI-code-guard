import type { TypeScriptFactoryAliasLookupOptions } from "src/contracts/protocols/lint_runtime_protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptFactoryArrayAliasesContract,
	TypeScriptFactoryObjectAliasesContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _factory alias source resolution_, _inline factory body collection_. **/
export class TypeScriptFactoryAliasLookup {
	private readonly _array_aliases: TypeScriptFactoryArrayAliasesContract;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _name: string;
	private readonly _object_aliases: TypeScriptFactoryObjectAliasesContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _named factory alias initializer_. **/
	private named_source(name: string, initializer: ts.Expression): string {
		if (name !== this._name) {
			return "";
		}
		return this._typescript.syntax.identifier(initializer).visit(
			(expression) => expression.text,
			() => "",
		);
	}

	/** Responsibilities: _factory alias lookup initialization_. **/
	public constructor(options: TypeScriptFactoryAliasLookupOptions) {
		this._name = options.name;
		this._expression_names = options.expression_names;
		this._object_aliases = options.object_aliases;
		this._array_aliases = options.array_aliases;
		this._typescript = options.typescript;
	}

	/** Responsibilities: _factory source resolution_. **/
	public source(declaration: ts.VariableDeclaration): string {
		const initializer = declaration.initializer;
		if (initializer === undefined) {
			return "";
		}
		const unwrapped_initializer = this._expression_names.unwrap_transparent_expression(initializer);
		const direct_source = this._typescript.syntax.identifier(declaration.name).visit(
			(name) => this.named_source(name.text, unwrapped_initializer),
			() => "",
		);
		if (direct_source.length > 0) {
			return direct_source;
		}
		const object_source = this._object_aliases.source(declaration, this._name);
		if (object_source !== "") {
			return object_source;
		}
		return this._array_aliases.alias(this._name).source(declaration);
	}

	/** Responsibilities: _inline factory body collection_. **/
	public append_body(declaration: ts.VariableDeclaration, bodies: Map<string, ts.FunctionLikeDeclarationBase>): void {
		this._object_aliases.append_expression(declaration, this._name, bodies);
		for (const expression of this._array_aliases.alias(this._name).expressions(declaration).values()) {
			bodies.set(this._name, expression);
		}
	}
}
