import {
	FUNCTIONS_FILE_TYPE_DECLARATION_RULE,
	FUNCTION_MODULE_NAMES,
	MAX_IMPORT_FAN_OUT,
	NODE_EXECUTABLE_SHEBANG,
	RESPONSIBILITY_ACTION_EXTENSIONS,
	RESPONSIBILITY_ACTION_WORDS,
	RESPONSIBILITY_CONDITION_WORDS,
	RESPONSIBILITY_NOUN_WORDS,
} from "src/constants";
import { LintFileName } from "src/core/context/lint_file_name";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import type { ViolationContract } from "src/reporting_protocols";
import { FunctionPlacementRules } from "src/rules/architecture/function_placement_rules";
import { ResponsibilityRules } from "src/rules/architecture/responsibility_rules";
import { ResponsibilityWording } from "src/rules/architecture/responsibility_wording";
import type { ModulePlacementContext } from "src/rules/architecture/types";
import { SingletonCollector } from "src/rules/singleton_collector";
import { TypeScriptReexports } from "src/rules/type_script_reexports";
import type {
	TypeScriptSemanticImportSource,
	TypeScriptSemanticSourceContext,
} from "src/rules/typescript/syntax-rules/ast/types";
import type { TypeScriptSemanticClassNamesContract } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptModuleImportAdapterProtocol,
	TypeScriptModuleSyntaxAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import type { AstClassNode, NormalizedAstFile } from "src/types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _source file semantic diagnostics_, _source responsibility verification_. **/
export class TypeScriptFileSemanticRules implements TypeScriptSemanticClassNamesContract {
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _module_import: TypeScriptModuleImportAdapterProtocol;
	private readonly _module_syntax: TypeScriptModuleSyntaxAdapterProtocol;
	private readonly _function_placement: FunctionPlacementRules;
	private readonly _responsibilities: ResponsibilityRules;
	private readonly _reexports: TypeScriptReexports;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _source module specifiers_. **/
	private append_module_specifier(imports: Set<string>, statement: ts.Statement): void {
		this._module_import.import_declaration(statement).visit(
			(declaration) => {
				this._module_syntax.string_literal(declaration.moduleSpecifier).visit(
					(specifier) => imports.add(specifier.text),
					() => undefined,
				);
				return undefined;
			},
			() =>
				this._module_import.import_equals_declaration(statement).visit(
					(declaration) =>
						this._module_import.external_module_reference(declaration.moduleReference).visit(
							(reference) =>
								this._module_syntax.string_literal(reference.expression).visit(
									(specifier) => imports.add(specifier.text),
									() => undefined,
								),
							() => undefined,
						),
					() => undefined,
				),
		);
	}

	/** Responsibilities: _module import analysis_, _re-export analysis_. **/
	private source_import_violations(source: TypeScriptSemanticImportSource): ViolationContract[] {
		const violations: ViolationContract[] = [];
		const imports = new Set<string>();
		for (const statement of source.source_file.statements) {
			this.append_module_specifier(imports, statement);
		}
		if (imports.size > MAX_IMPORT_FAN_OUT) {
			const rule = new DiagnosticRule("import-fan-out");
			violations.push(rule.violation(source.file, 1));
		}
		this._reexports.append(violations, source.file, source.source_file);
		return violations;
	}

	/** Responsibilities: _free function violation collection_. **/
	private function_placement_violations(
		placement: ModulePlacementContext,
		normalized_ast: NormalizedAstFile,
	): ViolationContract[] {
		const { file, violations, functions, entry_point } = placement;
		const file_name = new LintFileName(file);
		if (file_name.functions_file() && !file_name.test()) {
			const rule = new DiagnosticRule(FUNCTIONS_FILE_TYPE_DECLARATION_RULE);
			for (const declaration of normalized_ast.references.type_declarations) {
				violations.push(rule.violation(file, declaration.line + 1));
			}
		}
		this._function_placement.append(violations, file, functions, entry_point);
		return violations;
	}

	/** Responsibilities: _semantic violation collection_. **/
	private source_semantic_violations(source_context: TypeScriptSemanticSourceContext): ViolationContract[] {
		const { source, rule_scope } = source_context;
		const violations = this.source_import_violations(source);
		let entry_point = source.source_file.getFullText().startsWith(NODE_EXECUTABLE_SHEBANG);
		if (rule_scope.project_scope()) {
			const analysis = rule_scope.project_analysis();
			entry_point = analysis
				.scanner()
				.entry_point_files()
				.has(this._path_adapter.resolve(analysis.root(), source.file));
		}
		const placement: ModulePlacementContext = {
			violations: [],
			file: source.file,
			functions: source.normalized_ast.source.functions,
			entry_point,
		};
		violations.push(...this.function_placement_violations(placement, source.normalized_ast));
		return violations;
	}

	/** Responsibilities: _semantic rule initialization_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies, path_adapter: NodePathAdapterProtocol) {
		this._ast_adapters = ast_adapters;
		this._module_import = ast_adapters.typescript.module_import;
		this._module_syntax = ast_adapters.typescript.syntax;
		this._path_adapter = path_adapter;
		this._function_placement = new FunctionPlacementRules(FUNCTION_MODULE_NAMES, path_adapter);
		this._responsibilities = new ResponsibilityRules(
			new ResponsibilityWording(
				new Set([...RESPONSIBILITY_ACTION_WORDS, ...RESPONSIBILITY_ACTION_EXTENSIONS]),
				RESPONSIBILITY_CONDITION_WORDS,
				RESPONSIBILITY_NOUN_WORDS,
			),
		);
		this._reexports = new TypeScriptReexports(
			new DiagnosticRule("reexports"),
			ast_adapters.declarations.named,
			ast_adapters.typescript,
		);
	}

	/** Responsibilities: _source class-name collection_. **/
	public class_names(class_declarations: readonly AstClassNode[]): ReadonlySet<string> {
		return new Set(class_declarations.map((class_node) => class_node.identity.name));
	}

	/** Responsibilities: _source semantic diagnostic collection_. **/
	public collect_violations(request: TypeScriptNodeVerificationRequest): ViolationContract[] {
		const { source, project } = request.context.state();
		const violations = this.source_semantic_violations({ source, rule_scope: project.rule_scope });
		const class_names = this.class_names(source.normalized_ast.source.classes);
		const singleton_collector = new SingletonCollector({
			file: source.file,
			local_class_names: class_names,
			normalized_ast: source.normalized_ast,
			source_file: source.source_file,
			expression_names: new TypeScriptExpressionNames(),
			ast_adapters: this._ast_adapters,
		});
		violations.push(...singleton_collector.collect_violations(false));
		violations.push(
			...this._responsibilities.collect(source.file, source.normalized_ast.module_declarations.responsibility_targets),
		);
		return violations;
	}

	/** Responsibilities: _source semantic diagnostic publication_. **/
	public append(request: TypeScriptNodeVerificationRequest): void {
		for (const violation of this.collect_violations(request)) {
			request.context.append_violation(violation);
		}
	}
}
