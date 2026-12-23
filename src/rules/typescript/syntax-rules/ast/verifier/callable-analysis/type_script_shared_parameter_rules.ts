import type { SharedParameterTypeSource } from "src/analysis/metrics/types";
import { SharedParameterAdapter } from "src/analysis/shared_parameter/shared_parameter_adapter";
import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { ADAPTER_PROTOCOL_SUFFIX, TYPESCRIPT_CACHE_OWNER } from "src/constants";
import type {
	ClassMatchingRequest,
	ClassMethodDiagnosticRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/callable-analysis/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { AstCallableNode, AstClassNode, NormalizedAstFile } from "src/types";
import type { ClassParameterAnalysis, TypeScriptSharedParameterTypeIndex } from "src/typescript_analysis_types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import ts from "typescript";

/** Responsibilities: _class method parameter analysis_, _source type identity index_. **/
export class TypeScriptSharedParameterRules implements ASTSourceRuleContract {
	private readonly _type_sources: WeakMap<ts.SourceFile, TypeScriptSharedParameterTypeIndex>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _source type identity lookup_. **/
	private type_sources(
		source_file: ts.SourceFile,
		normalized_ast: NormalizedAstFile,
	): TypeScriptSharedParameterTypeIndex {
		const cached = this._type_sources.get(source_file);
		if (cached !== undefined) {
			return cached;
		}
		const type_sources = new Map<string, SharedParameterTypeSource>();
		for (const class_node of normalized_ast.source.classes) {
			type_sources.set(class_node.identity.name, {
				file: source_file.fileName,
				name: class_node.identity.name,
			});
		}
		for (const declaration of normalized_ast.references.type_declarations) {
			type_sources.set(declaration.name, { file: source_file.fileName, name: declaration.name });
		}
		this._type_sources.set(source_file, type_sources);
		return type_sources;
	}

	/** Responsibilities: _class parameter request construction_. **/
	private class_analysis_context(request: TypeScriptNodeVerificationRequest): ClassParameterAnalysis {
		const state = request.context.state();
		return {
			node: request.node,
			context: request.context,
			source_file: state.source.source_file,
			normalized_ast: state.source.normalized_ast,
			file: state.source.file,
			test_file: state.source.test_file,
			project_types: state.project.project_names.project_type_names,
		};
	}

	/** Responsibilities: _adapter class method lookup_. **/
	private class_method_nodes(methods: AstCallableNode[], adapter_implementation: boolean): AstCallableNode[] {
		if (!adapter_implementation) {
			return methods;
		}
		return methods.filter((method) => !this.node_type_guard(method));
	}

	/** Responsibilities: _shared parameter diagnostics_. **/
	private append_method_diagnostics(request: ClassMethodDiagnosticRequest): void {
		const { analysis, method_nodes } = request;
		if (method_nodes.length === 0) {
			return;
		}
		analysis.context.state().analysis.stage_timer.measure("rule.shared-parameter.typescript-class-methods", () => {
			const adapter = new SharedParameterAdapter({
				file: analysis.file,
				kind: "method",
				nodes: method_nodes,
				type_sources: this.type_sources(analysis.source_file, analysis.normalized_ast),
				project_types: analysis.project_types,
				reference_aliases: analysis.normalized_ast.references.reference_aliases,
				language: TYPESCRIPT_CACHE_OWNER,
			});
			const violations = adapter.violations();
			for (const violation of violations) {
				analysis.context.append_violation(violation);
			}
		});
	}

	/** Responsibilities: _AdapterProtocol implementation ownership_. **/
	private adapter_protocol_class(
		declaration: ts.Node,
		class_name: string,
		interface_names: readonly string[],
	): boolean {
		if (class_name.endsWith(ADAPTER_PROTOCOL_SUFFIX)) {
			return true;
		}
		if (interface_names.some((interface_name) => interface_name.endsWith(ADAPTER_PROTOCOL_SUFFIX))) {
			return true;
		}
		return this._typescript.declaration_structure.class_like(declaration).visit(
			(class_declaration) => {
				const heritage_clauses = class_declaration.heritageClauses;
				if (heritage_clauses === undefined) {
					return false;
				}
				return heritage_clauses.some(
					(heritage_clause) =>
						heritage_clause.token === ts.SyntaxKind.ImplementsKeyword &&
						heritage_clause.types.some((implemented_type) =>
							implemented_type.expression.getText().endsWith(ADAPTER_PROTOCOL_SUFFIX),
						),
				);
			},
			() => false,
		);
	}

	/** Responsibilities: _node type guard_. **/
	private node_type_guard(method: AstCallableNode): boolean {
		if (!method.identity.name.startsWith("is_")) {
			return false;
		}
		return method.signature.typed_arguments.some((argument) => argument.name === "node" && argument.type === "ts.Node");
	}

	/** Responsibilities: _class declaration identification_. **/
	private class_declaration_name(declaration: ts.Node): string {
		return this._typescript.declaration_structure.class_like(declaration).visit(
			(class_declaration) => {
				if (class_declaration.name !== undefined) {
					return class_declaration.name.text;
				}
				return "";
			},
			() =>
				this._typescript.declaration_structure.interface_declaration(declaration).visit(
					(interface_declaration) => interface_declaration.name.text,
					() => "",
				),
		);
	}

	/** Responsibilities: _class declaration matching_. **/
	private matches_class_declaration(
		declaration_line: number,
		declaration_name: string,
		candidate_line: number,
		candidate_name: string,
	): boolean {
		if (candidate_line !== declaration_line) {
			return false;
		}
		return declaration_name.length === 0 || candidate_name === declaration_name;
	}

	/** Responsibilities: _matching class diagnostics_. **/
	private append_matching_class(request: ClassMatchingRequest): boolean {
		const { analysis, class_node, declaration_line, declaration_name } = request;
		if (
			!this.matches_class_declaration(
				declaration_line,
				declaration_name,
				class_node.identity.start,
				class_node.identity.name,
			)
		) {
			return false;
		}
		if (class_node.classification.extends_external_class) {
			return true;
		}
		this.append_candidate_diagnostics(analysis, class_node);
		return true;
	}

	/** Responsibilities: _matching class candidate diagnostics_. **/
	private append_candidate_diagnostics(analysis: ClassParameterAnalysis, class_node: AstClassNode): void {
		const adapter_implementation = this.adapter_protocol_class(
			analysis.node,
			class_node.identity.name,
			class_node.structure.interfaces,
		);
		const method_nodes = this.class_method_nodes(class_node.structure.methods, adapter_implementation);
		this.append_method_diagnostics({ analysis, method_nodes });
	}

	/** Responsibilities: _class parameter diagnostics_. **/
	private append_class(analysis: ClassParameterAnalysis): void {
		if (analysis.test_file) {
			return;
		}
		const declaration_line = analysis.source_file.getLineAndCharacterOfPosition(
			analysis.node.getStart(analysis.source_file),
		).line;
		const declaration_name = this.class_declaration_name(analysis.node);
		for (const class_node of analysis.normalized_ast.source.classes) {
			const class_handled = this.append_matching_class({
				analysis,
				class_node,
				declaration_line,
				declaration_name,
			});
			if (class_handled) {
				return;
			}
		}
	}

	/** Responsibilities: _shared parameter verifier initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._typescript = typescript;
		this._type_sources = new WeakMap();
	}

	/** Responsibilities: _shared parameter rule activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _class declaration dispatch_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		const is_class = this._typescript.declaration_structure.class_like(request.node).visit(
			() => true,
			() => false,
		);
		const is_interface = this._typescript.declaration_structure.interface_declaration(request.node).visit(
			() => true,
			() => false,
		);
		if (is_class || is_interface) {
			this.append_class(this.class_analysis_context(request));
		}
	}
}
