import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import type { RuleContextContract } from "src/linting/types";
import { TypeScriptClassFieldMetadata } from "src/model/type_script_class_field_metadata";
import type { TypeScriptProjectBoundaryReporterContract } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/boundaries/protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { AstClassNode } from "src/types";
import type { TypeScriptClassFieldMetadataContract } from "src/typescript_analysis_protocols";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _callable boundary rules_, _public field boundary rules_. **/
export class TypeScriptProjectBoundaryRules implements ASTSourceRuleContract {
	private readonly _field_metadata: WeakMap<ts.SourceFile, TypeScriptClassFieldMetadataContract>;
	private readonly _reporter: TypeScriptProjectBoundaryReporterContract;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _class boundary checks_. **/
	private append_class(class_request: TypeScriptNodeVerificationRequest): void {
		const { node, context } = class_request;
		const {
			source: { source_file, normalized_ast },
		} = context.state();
		const line = source_file.getLineAndCharacterOfPosition(node.getStart(source_file)).line;
		let name = "";
		if (this._callables.is_class_like(node)) {
			const declaration_name = node.name;
			if (declaration_name !== undefined) {
				name = declaration_name.text;
			}
		} else if (this._named_declarations.is_interface_declaration(node)) {
			name = node.name.text;
		}
		this.append_class_candidate(line, name, normalized_ast.source.classes, context);
	}

	/** Responsibilities: _matching class boundary dispatch_. **/
	private append_class_candidate(
		class_source_line: number,
		class_name: string,
		class_summaries: readonly AstClassNode[],
		class_context: RuleContextContract,
	): void {
		for (const candidate of class_summaries) {
			if (candidate.identity.start !== class_source_line) {
				continue;
			}
			if (class_name.length > 0 && candidate.identity.name !== class_name) {
				continue;
			}
			this._reporter.append(class_context, candidate.structure.methods, candidate.field_analysis.fields);
			return;
		}
	}

	/** Responsibilities: _function boundary checks_. **/
	private append_function(function_request: TypeScriptNodeVerificationRequest): void {
		const { node, context } = function_request;
		const {
			source: { source_file, normalized_ast },
		} = context.state();
		const line = source_file.getLineAndCharacterOfPosition(node.getStart(source_file)).line;
		const name = this.function_name(node, source_file);
		const callable = normalized_ast.source.functions.find(
			(candidate) => candidate.identity.start === line && candidate.identity.name === name,
		);
		if (callable !== undefined) {
			this._reporter.append(context, [callable], []);
		}
	}

	/** Responsibilities: _function boundary name_. **/
	private function_name(node: ts.Node, source_file: ts.SourceFile): string {
		if (this._callables.is_function_declaration(node)) {
			const name = node.name;
			if (name !== undefined) {
				return name.text;
			}
		}
		if (this._members.is_variable_declaration(node)) {
			return node.name.getText(source_file);
		}
		return "";
	}

	/** Responsibilities: _type alias field checks_. **/
	private append_type_alias(type_alias_request: TypeScriptNodeVerificationRequest): void {
		if (!this._named_declarations.is_type_alias(type_alias_request.node)) {
			return;
		}
		const {
			source: { source_file },
		} = type_alias_request.context.state();
		let metadata = this._field_metadata.get(source_file);
		if (metadata === undefined) {
			metadata = new TypeScriptClassFieldMetadata(source_file, this._ast_adapters);
			this._field_metadata.set(source_file, metadata);
		}
		this._reporter.append(type_alias_request.context, [], metadata.type_alias_fields(type_alias_request.node));
	}

	/** Responsibilities: _project boundary cache setup_. **/
	public constructor(
		reporter: TypeScriptProjectBoundaryReporterContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._field_metadata = new WeakMap();
		this._reporter = reporter;
		this._ast_adapters = ast_adapters;
		this._callables = ast_adapters.declarations.callables;
		this._members = ast_adapters.declarations.members;
		this._named_declarations = ast_adapters.declarations.named;
	}

	/** Responsibilities: _project boundary dispatch_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		if (request.context.state().source.test_file) {
			return;
		}
		const node = request.node;
		if (this._callables.is_class_like(node) || this._named_declarations.is_interface_declaration(node)) {
			this.append_class(request);
			return;
		}
		if (this._callables.is_function_declaration(node) || this._members.is_variable_declaration(node)) {
			this.append_function(request);
			return;
		}
		if (this._named_declarations.is_type_alias(node)) {
			this.append_type_alias(request);
		}
	}

	/** Responsibilities: _project boundary activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}
}
