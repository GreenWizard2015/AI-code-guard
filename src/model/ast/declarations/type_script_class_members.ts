import { TypeScriptCallbackAliases } from "src/model/ast/declarations/type_script_callback_aliases";
import { TypeScriptTypeNode } from "src/model/typescript/type_script_type_node";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { CallbackKind } from "src/types";
import type { CallbackCounts } from "src/types";
import type { TypeScriptClassMembersContract } from "src/typescript_analysis_protocols";
import type ts from "typescript";

/** Responsibilities: _class member extraction_, _interface type member extraction_. **/
export class TypeScriptClassMembers implements TypeScriptClassMembersContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;

	/** Responsibilities: _callback initializer classification_. **/
	private callback_initializer_kind(initializer: ts.Expression): CallbackKind {
		if (this._callables.is_arrow_function(initializer) || this._callables.is_function_expression(initializer)) {
			return "inline";
		}
		if (this._expression_shape.is_identifier(initializer)) {
			const aliases = new TypeScriptCallbackAliases(
				this._source_file,
				initializer.text,
				new Set<string>(),
				this._ast_adapters,
			);
			return aliases.kind();
		}
		return "none";
	}

	/** Responsibilities: _class callback member classification_. **/
	private callback_kind(member: ts.ClassElement): CallbackKind {
		if (!this._members.is_property_declaration(member)) {
			return "none";
		}
		if (member.initializer !== undefined) {
			return this.callback_initializer_kind(member.initializer);
		}
		if (member.type !== undefined) {
			const type_node = new TypeScriptTypeNode(member.type, this._type_nodes);
			const details = type_node.details();
			if (details.is_function) {
				return "typed";
			}
		}
		return "none";
	}

	/** Responsibilities: _initialization source file usage_. **/
	public constructor(source_file: ts.SourceFile, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._source_file = source_file;
		this._ast_adapters = ast_adapters;
		this._callables = ast_adapters.declarations.callables;
		this._members = ast_adapters.declarations.members;
		this._expression_shape = ast_adapters.expressions.shape;
		this._type_nodes = ast_adapters.module_analysis.type_nodes;
	}

	/** Responsibilities: _inline callback count_. **/
	public callback_counts(node: ts.ClassLikeDeclaration): CallbackCounts {
		let total = 0;
		let inline = 0;
		for (const member of node.members) {
			const kind = this.callback_kind(member);
			if (kind === "none") {
				continue;
			}
			total += 1;
			if (kind === "inline") {
				inline += 1;
			}
		}
		return { total, inline };
	}
}
