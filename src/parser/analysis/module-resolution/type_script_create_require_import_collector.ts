import { NodeBuiltinImportPolicy } from "src/parser/analysis/module-resolution/node_builtin_import_policy";
import { TypeScriptProcessReceiver } from "src/parser/analysis/module-resolution/process_receiver/type_script_process_receiver";
import type { TypeScriptCreateRequireLoaderAliasIndexContract } from "src/parser/analysis/module-resolution/protocols";
import type {
	ImportTraversal,
	LoaderCallQuery,
	LoaderNodeQuery,
	TypeScriptCreateRequireImportCollectorOptions,
} from "src/parser/analysis/module-resolution/types";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type {
	BuiltinArgumentQuery,
	CallableProcessReceiver,
	CreateRequireSpecifierContract,
	FactoryCallQuery,
	ProcessReceiverQuery,
} from "src/type_script_create_require_import_collector_types";
import type { LoaderBindings } from "src/worker_types";
import type ts from "typescript";

/** Responsibilities: _ESM createRequire imports_, _local loader alias resolution_. **/
export class TypeScriptCreateRequireImportCollector implements CreateRequireSpecifierContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _bindings: LoaderBindings;
	private readonly _loader_alias_index: TypeScriptCreateRequireLoaderAliasIndexContract;
	private readonly _process_receiver: TypeScriptProcessReceiver;
	private readonly _builtin_resolver: NodeBuiltinImportPolicy;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;

	/** Responsibilities: _module specifier arguments_. **/
	private string_argument(query: BuiltinArgumentQuery): string {
		for (const argument of query.arguments_list) {
			if (this._expression_literals.is_string_literal(argument)) {
				return argument.text;
			}
			return "";
		}
		return "";
	}

	/** Responsibilities: _loader call imports_. **/
	private call_specifier(query: LoaderCallQuery): string {
		const builtin_specifier = this._builtin_resolver.builtin_specifier(query.call);
		if (builtin_specifier.length > 0) {
			return builtin_specifier;
		}
		if (this.factory_call({ call: query.call, bindings: query.bindings })) {
			return this.string_argument({ arguments_list: query.call.arguments });
		}
		if (this.alias_call(query.call, query.names)) {
			return this.string_argument({ arguments_list: query.call.arguments });
		}
		return "";
	}

	/** Responsibilities: _factory call detection_. **/
	private factory_call(query: FactoryCallQuery): boolean {
		if (!this._expression_shape.is_call_expression(query.call.expression)) {
			return false;
		}
		return this._loader_alias_index.factory_loader(query.call.expression.expression);
	}

	/** Responsibilities: _loader alias call detection_. **/
	private alias_call(call: ts.CallExpression, names: ReadonlySet<string>): boolean {
		if (!this._expression_shape.is_identifier(call.expression)) {
			return false;
		}
		return names.has(call.expression.text);
	}

	/** Responsibilities: _recursive import collection_. **/
	private append_imports(query: ImportTraversal): void {
		const specifier = this.local_specifier({
			syntax_node: query.syntax_node,
			bindings: query.bindings,
			names: query.names,
		});
		if (specifier.length > 0) {
			query.imports.push(specifier);
		}
		query.syntax_node.forEachChild((child) =>
			this.append_imports({
				syntax_node: child,
				imports: query.imports,
				bindings: query.bindings,
				names: query.names,
			}),
		);
	}

	/** Responsibilities: _contextual import specifiers_. **/
	private local_specifier(query: LoaderNodeQuery): string {
		if (!this._expression_shape.is_call_expression(query.syntax_node)) {
			return "";
		}
		return this.call_specifier({
			call: query.syntax_node,
			bindings: query.bindings,
			names: query.names,
		});
	}

	/** Responsibilities: _collector dependency setup_. **/
	public constructor(options: TypeScriptCreateRequireImportCollectorOptions) {
		this._source_file = options.source_file;
		this._bindings = options.bindings;
		this._loader_alias_index = options.loader_alias_index;
		this._expression_shape = options.ast_adapters.expressions.shape;
		this._expression_literals = options.ast_adapters.expressions.literals;
		this._process_receiver = new TypeScriptProcessReceiver(options.source_file, options.bindings, options.ast_adapters);
		const recognize_receiver: CallableProcessReceiver = (query: ProcessReceiverQuery) =>
			this._process_receiver.recognizes_process_receiver(query);
		this._builtin_resolver = new NodeBuiltinImportPolicy(options.bindings, recognize_receiver, options.ast_adapters);
	}

	/** Responsibilities: _Node builtin import collection_. **/
	public builtin_specifier(node: ts.Node): string {
		if (!this._expression_shape.is_call_expression(node)) {
			return "";
		}
		const specifier = this._builtin_resolver.builtin_specifier(node);
		if (specifier.length > 0) {
			return specifier;
		}
		return "";
	}

	/** Responsibilities: _createRequire specifier lookup_. **/
	public specifier(node: ts.Node): string {
		if (!this._expression_shape.is_call_expression(node)) {
			return "";
		}
		return this.call_specifier({ call: node, bindings: this._bindings, names: this._loader_alias_index.names() });
	}

	/** Responsibilities: _createRequire imports_. **/
	public collect(): string[] {
		return this.collect_scope(this._source_file);
	}

	/** Responsibilities: _scoped createRequire imports_. **/
	public collect_scope(scope: ts.Node): string[] {
		const bindings = this._bindings;
		const names = this._loader_alias_index.names();
		const imports: string[] = [];
		this.append_imports({ syntax_node: scope, imports, bindings, names });
		return imports;
	}
}
