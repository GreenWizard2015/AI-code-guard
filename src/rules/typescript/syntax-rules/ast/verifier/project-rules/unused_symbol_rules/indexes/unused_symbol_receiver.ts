import type {
	UnusedReceiverTypeIndexContract,
	UnusedSymbolReceiverContract,
} from "src/contracts/protocols/lint_runtime_protocols";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import { UnusedReceiverTypeCollector } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_receiver_type_collector";
import type { TypeScriptAstDeclarationAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _receiver type indexing_, _property receiver resolution_. **/
export class UnusedSymbolReceiver implements UnusedSymbolReceiverContract {
	private readonly _cache: WeakMap<ts.SourceFile, UnusedReceiverTypeIndexContract>;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _declaration_adapters: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;

	/** Responsibilities: _receiver resolver initialization_. **/
	public constructor(
		expression_shape: TypeScriptAstExpressionShapeAdapterProtocol,
		declaration_adapters: TypeScriptAstDeclarationAdapterDependencies,
		type_nodes: TypeScriptAstTypeNodeAdapterProtocol,
	) {
		this._cache = new WeakMap<ts.SourceFile, UnusedReceiverTypeIndexContract>();
		this._expression_shape = expression_shape;
		this._declaration_adapters = declaration_adapters;
		this._type_nodes = type_nodes;
	}

	/** Responsibilities: _receiver type access_. **/
	public type(source_file: ts.SourceFile, receiver: ts.Expression): string {
		if (!this._expression_shape.is_identifier(receiver)) {
			return "";
		}
		let index = this._cache.get(source_file);
		if (index === undefined) {
			index = new UnusedReceiverTypeCollector(this._declaration_adapters, this._expression_shape, this._type_nodes);
			index.collect(source_file);
			this._cache.set(source_file, index);
		}
		return index.type(receiver.text);
	}

	/** Responsibilities: _typed receiver presence_. **/
	public known(source_file: ts.SourceFile, receiver: ts.Expression): boolean {
		return this.type(source_file, receiver).length > 0;
	}
}
