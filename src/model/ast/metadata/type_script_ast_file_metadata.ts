import type { CallableNodesContract } from "src/analysis_protocols";
import { TYPESCRIPT_FUNCTIONS_STAGE, TYPESCRIPT_SOURCE_FILE_MISSING_NAME_ERROR } from "src/constants";
import { TypeScriptCallReferenceCollector } from "src/model/ast/declarations/call-references/type_script_call_reference_collector";
import { TypeScriptAstMetadata } from "src/model/ast/metadata/type_script_ast_metadata";
import type { TypeScriptCallReferenceCollectorContract } from "src/model/protocols";
import type { TypeScriptAstOptions } from "src/model/types";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { TypeScriptAstDeclarationAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { NormalizedAstFile } from "src/types";
import type { AstCallableNode } from "src/types";
import type { TypeScriptAstMetadataContract, TypeScriptClassNodesContract } from "src/typescript_analysis_protocols";
import type ts from "typescript";

/** Responsibilities: _AST file callable metadata_, _AST file class metadata_. **/
export class TypeScriptAstFileMetadata {
	private readonly _source_file: ts.SourceFile;
	private readonly _declarations: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _callable_nodes: CallableNodesContract;
	private readonly _metadata: TypeScriptAstMetadataContract;

	/** Responsibilities: _namespace callable extraction_. **/
	private namespace_function_nodes(statement: ts.Statement): AstCallableNode[] {
		if (!this._declarations.named.is_module_declaration(statement)) {
			return [];
		}
		const body = statement.body;
		if (body === undefined || !this._declarations.named.is_module_block(body)) {
			return [];
		}
		return body.statements.flatMap((child) => this.function_nodes_for(child));
	}

	/** Responsibilities: _statement callable extraction_. **/
	private function_nodes_for(statement: ts.Statement): AstCallableNode[] {
		if (this._declarations.named.is_module_declaration(statement)) {
			return this.namespace_function_nodes(statement);
		}
		if (this._declarations.callables.is_function_declaration(statement) && statement.name) {
			return [this._callable_nodes.function_declaration_node(statement)];
		}
		if (!this._declarations.members.is_variable_statement(statement)) {
			return [];
		}
		return this._callable_nodes.variable_callable_nodes(statement);
	}

	/** Responsibilities: _AST file metadata assembly_. **/
	public constructor(
		options: TypeScriptAstOptions,
		callable_nodes: CallableNodesContract,
		class_nodes: TypeScriptClassNodesContract,
	) {
		const source = options.source;
		const declarations = options.declarations;
		const aliases = options.aliases;
		const analysis_services = options.analysis_services;
		this._source_file = source.source_file;
		this._declarations = options.ast_adapters.declarations;
		this._callable_nodes = callable_nodes;
		const call_reference_collector: TypeScriptCallReferenceCollectorContract = new TypeScriptCallReferenceCollector(
			options,
		);
		this._metadata = new TypeScriptAstMetadata(
			{
				source_file: this._source_file,
				call_reference_collector,
				stage_timer: source.stage_timer,
				traversal: source.traversal,
				declaration_index: declarations.declaration_index,
				class_nodes,
			},
			analysis_services.syntax,
			aliases.require_aliases,
			analysis_services.registry_constructor,
			options.ast_adapters,
		);
	}

	/** Responsibilities: _source TypeScript AST access_. **/
	public source_file_node(): ts.SourceFile {
		if (this._source_file.fileName.length === 0) {
			throw new Error(TYPESCRIPT_SOURCE_FILE_MISSING_NAME_ERROR);
		}
		return this._source_file.getSourceFile();
	}

	/** Responsibilities: _source callable metadata_. **/
	public functions(): AstCallableNode[] {
		const function_nodes: AstCallableNode[] = [];
		for (const statement of this._source_file.statements) {
			function_nodes.push(...this.function_nodes_for(statement));
		}
		return function_nodes;
	}

	/** Responsibilities: _AST normalization_. **/
	public normalized_ast(stage_timer: LintStageTimerContract): NormalizedAstFile {
		const functions = stage_timer.measure(TYPESCRIPT_FUNCTIONS_STAGE, () => {
			const nodes = this.functions();
			nodes.sort((left, right) => left.identity.start - right.identity.start);
			return nodes;
		});
		return this._metadata.normalized([], functions);
	}
}
