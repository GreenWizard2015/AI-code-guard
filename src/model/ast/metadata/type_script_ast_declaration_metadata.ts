import ts from "typescript";

import type { TypeScriptAstDeclarationMetadataOptions, TypeScriptMetadataSpans } from "src/model/types";
import type { TypeMember } from "src/parser/types";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstDeclarationAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { AstSourceSpan, AstTypeMemberRecord, AstTypeMembers } from "src/types";

/** Responsibilities: _TypeScript declaration spans_, _type-member metadata_. **/
export class TypeScriptAstDeclarationMetadata {
	private readonly _source_file: ts.SourceFile;
	private readonly _stage_timer: LintStageTimerContract;
	private readonly _declarations: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _expressions: TypeScriptAstExpressionAdapterDependencies;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;

	/** Responsibilities: _referenced type-name extraction_. **/
	private referenced_type_name(type_node: ts.TypeNode): string {
		if (!this._type_nodes.is_type_reference(type_node)) {
			return "";
		}
		if (!this._expressions.shape.is_identifier(type_node.typeName)) {
			return "";
		}
		return type_node.typeName.text;
	}

	/** Responsibilities: _declaration source range_. **/
	private statement_span(statement: ts.Statement): AstSourceSpan {
		const start = this._source_file.getLineAndCharacterOfPosition(statement.getStart(this._source_file));
		const end = this._source_file.getLineAndCharacterOfPosition(statement.end);
		return {
			start_line: start.line,
			start_column: start.character,
			end_line: end.line,
			end_column: end.character,
		};
	}

	/** Responsibilities: _constant span collection_. **/
	private append_constant_spans(statements: readonly ts.Statement[], spans: AstSourceSpan[]): void {
		for (const statement of statements) {
			if (this._declarations.members.is_variable_statement(statement)) {
				if ((statement.declarationList.flags & ts.NodeFlags.Const) !== 0) {
					spans.push(this.statement_span(statement));
				}
				continue;
			}
			if (!this._declarations.named.is_module_declaration(statement) || statement.body === undefined) {
				continue;
			}
			if (this._declarations.named.is_module_block(statement.body)) {
				this.append_constant_spans(statement.body.statements, spans);
			}
		}
	}

	/** Responsibilities: _module constant spans_. **/
	private module_constant_spans(): AstSourceSpan[] {
		const spans: AstSourceSpan[] = [];
		this.append_constant_spans(this._source_file.statements, spans);
		return spans;
	}

	/** Responsibilities: _named type-member declaration_. **/
	private named_type_member(name: ts.PropertyName, type_node: ts.TypeNode): TypeMember[] {
		if (!this._expressions.shape.is_identifier(name)) {
			return [];
		}
		const type_name = this.referenced_type_name(type_node);
		return [{ name: name.text, type: type_name }];
	}

	/** Responsibilities: _type-member declaration_. **/
	private type_member(member: ts.TypeElement): TypeMember[] {
		if (this._declarations.members.is_property_signature(member)) {
			if (member.type === undefined) {
				return [];
			}
			return this.named_type_member(member.name, member.type);
		}
		if (this._declarations.members.is_method_signature(member)) {
			if (member.type === undefined) {
				return [];
			}
			return this.named_type_member(member.name, member.type);
		}
		return [];
	}

	/** Responsibilities: _declared type members_. **/
	private type_member_types(declaration: ts.Node): AstTypeMemberRecord {
		if (this._type_nodes.is_type_literal(declaration)) {
			const members = declaration.members.flatMap((member) => this.type_member(member));
			return new Map(members.map((member) => [member.name, member.type]));
		}
		if (!this._declarations.named.is_interface_declaration(declaration)) {
			return new Map();
		}
		const members = declaration.members.flatMap((member) => this.type_member(member));
		return new Map(members.map((member) => [member.name, member.type]));
	}

	/** Responsibilities: _module type spans_. **/
	private module_type_spans(): AstSourceSpan[] {
		const spans: AstSourceSpan[] = [];
		for (const statement of this._source_file.statements) {
			if (this._declarations.named.is_type_alias(statement)) {
				spans.push(this.statement_span(statement));
				continue;
			}
			if (this._declarations.named.is_enum_declaration(statement)) {
				spans.push(this.statement_span(statement));
			}
		}
		return spans;
	}

	/** Responsibilities: _module protocol spans_. **/
	private module_protocol_spans(): AstSourceSpan[] {
		const spans: AstSourceSpan[] = [];
		for (const statement of this._source_file.statements) {
			if (this._declarations.named.is_interface_declaration(statement)) {
				spans.push(this.statement_span(statement));
			}
		}
		return spans;
	}

	/** Responsibilities: _TypeScript declaration metadata inputs_. **/
	public constructor(options: TypeScriptAstDeclarationMetadataOptions, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._source_file = options.source_file;
		this._stage_timer = options.stage_timer;
		this._declarations = ast_adapters.declarations;
		this._expressions = ast_adapters.expressions;
		this._type_nodes = ast_adapters.module_analysis.type_nodes;
	}

	/** Responsibilities: _source type-member index_. **/
	public collect_type_members(): AstTypeMembers {
		const members: AstTypeMembers = new Map();
		for (const statement of this._source_file.statements) {
			if (this._declarations.named.is_interface_declaration(statement)) {
				members.set(statement.name.text, this.type_member_types(statement));
				continue;
			}
			if (!this._declarations.named.is_type_alias(statement)) {
				continue;
			}
			if (this._type_nodes.is_type_literal(statement.type)) {
				members.set(statement.name.text, this.type_member_types(statement.type));
			}
		}
		return members;
	}

	/** Responsibilities: _timed module declaration metadata_. **/
	public metadata_spans(prefix: string): TypeScriptMetadataSpans {
		return {
			module_constant_spans: this._stage_timer.measure(`${prefix}.module-constant-spans`, () =>
				this.module_constant_spans(),
			),
			module_type_spans: this._stage_timer.measure(`${prefix}.module-type-spans`, () => this.module_type_spans()),
			module_protocol_spans: this._stage_timer.measure(`${prefix}.module-protocol-spans`, () =>
				this.module_protocol_spans(),
			),
		};
	}
}
