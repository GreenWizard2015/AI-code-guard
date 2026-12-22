import type { CallableDefinition, ParsedFile } from "src/analysis/metrics/types";
import type { RemainingViolationOptions } from "src/model_types";
import type { DirectoryFileSet } from "src/project_analysis_types";
import type { ViolationContract } from "src/reporting_protocols";
import type { LintStageDuration } from "src/runtime_types";
import type { CacheLookup, CacheStatistic } from "src/runtime_types";
import type { CallableAsyncOperation, CallableOperation } from "src/runtime_types";
import type { CallableMapValueAppender } from "src/runtime_types";
import type { ProjectSourceIOContract, SourceFileAstContract } from "src/source_protocols";
import type { LintSourceRecordData } from "src/source_types";
import type { SourceReference, SourceReferenceRelation } from "src/source_types";
import type { CodingRuleSourceData } from "src/source_types";
import type { RuleParametersContract } from "src/type_script_reference_protocols";
import type {
	AstClassNode,
	AstLanguage,
	AstParseIssue,
	AstSourceSpan,
	AstTypeKind,
	NormalizedAstFile,
} from "src/types";
import type { AstCallableNode } from "src/types";
import type { ParseLanguage } from "src/types";
import type { CommentScanResult } from "src/types";
import type { LintRunStatistics, TestPathKind } from "src/types";
import type { TypeScriptTypeNameLookupContract } from "src/typescript_runtime_protocols";
import type {
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectAliasDeclarationIndexContract,
} from "src/typescript_runtime_protocols";
import type { TypeScriptAstNodeCollection } from "src/typescript_runtime_types";
import type ts from "typescript";

/** Responsibilities: _comment line data_, _comment scanner state_. **/
export type CommentLineScan = {
	readonly in_block_comment: boolean;
	readonly python: boolean;
	readonly line: string;
};

/** Responsibilities: _comment scan result_. **/
export interface CommentLineScannerContract {
	scan_comment_segments(input: CommentLineScan): CommentScanResult;
}

/** Responsibilities: _static expression binding operations_. **/
export interface StaticExpressionBindingsContract {
	append_source(node: ts.VariableDeclaration): boolean;
	append(values: Map<string, string>, node: ts.VariableDeclaration): boolean;
	append_assignment(node: ts.BinaryExpression): boolean;
}

/** Responsibilities: _static expression operation resolution_. **/
export interface StaticExpressionOperationsContract {
	expression_bindings(
		append_value: CallableMapValueAppender,
		expression_aliases: TypeScriptExpressionAliasesContract,
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
	): StaticExpressionBindingsContract;
	unwrapped(expression: ts.Expression): ts.Expression;
	append(values: Map<string, string>, name: string, initializer: ts.Expression): boolean;
	literal(values: ReadonlyMap<string, string>, expression: ts.Expression): string;
}

/** Responsibilities: _static expression value resolution_. **/
export interface StaticExpressionValuesContract {
	value(expression: ts.Expression, node: ts.Node): string;
}

/** Responsibilities: _define project source statistics_. **/
export interface LintProjectContextContract {
	source_record(file: string): LintSourceRecordData;
	files(): readonly LintSourceRecordData[];
	statistics(): LintRunStatistics;
	source_io(): ProjectSourceIOContract;
}

/** Responsibilities: _property method ownership_. **/
export interface PropertyOwnerCallbacksContract {
	call_owner(expression: ts.Expression, owner: string): string;
	method_owner(expression: ts.AccessExpression, owner: string): string;
}

/** Responsibilities: _lint stage measurement_. **/
export interface LintStageTimerContract {
	cache_lookup(lookup: CacheLookup): void;
	cache_statistics(): readonly CacheStatistic[];
	add_duration(duration: LintStageDuration): void;
	start_measurement(): number;
	finish_measurement(stage_name: string, start_time: number): void;
	measure<T>(stage_name: string, operation: CallableOperation<T>): T;
	measure_async<T>(stage_name: string, operation: CallableAsyncOperation<T>): Promise<T>;
	durations(): readonly LintStageDuration[];
	format(): string;
}

/** Responsibilities: _test path classification_. **/
export interface TestPathSyntaxContract {
	classify(file: string): ReadonlySet<TestPathKind>;
	category_for_path(path: string, labels: readonly string[]): string;
}

/** Responsibilities: _integration test path policy_. **/
export interface TestIntegrationPathSyntaxContract extends TestPathSyntaxContract {
	inside_integration_tree(file: string): boolean;
	integration_path_misplaced(file: string): boolean;
	integration_import_present(import_specifiers: readonly string[]): boolean;
}

/** Responsibilities: _keyed source reference indexing_. **/
export interface SourceReferenceIndexContract<TKey extends {}> {
	add_implementation(key: TKey, reference: SourceReference): void;
	add_usage(key: TKey, reference: SourceReference): void;
	add_usage_once(key: TKey, file: string, line: number): void;
	references_for(key: TKey, relation: SourceReferenceRelation): readonly SourceReference[];
	repeated_usages(minimum_repetitions: number): readonly SourceReference[];
}

/** Responsibilities: _dynamic binding name resolution_. **/
export interface DynamicBindingNamesContract {
	collection(expression: ts.Expression, source_file: ts.SourceFile): boolean;
	collection_names(source_file: ts.SourceFile): ReadonlySet<string>;
}

/** Responsibilities: _fake object callable members_. **/
export interface FakeObjectContract {
	callable_member(property: ts.ObjectLiteralElementLike): boolean;
	fake_object(node: ts.Node): boolean;
}

/** Responsibilities: _external contract type resolution_, _per-source import identity caching_. **/
export interface ExternalImportedTypesContract {
	imports_external_name(source_file: ts.SourceFile, local_name: string): boolean;
	external_contract_type(source_file: ts.SourceFile, type_node: ts.TypeNode): boolean;
}

/** Responsibilities: _Gitignore matcher access_. **/
/** Responsibilities: _module placement findings_, _member destination lookup_. **/
export interface PlacementAnalysisContract {
	target(): string;
	valid(): boolean;
	member_location(kind: string): string;
	parameters(members: string): RuleParametersContract;
}

/** Responsibilities: _source file naming_. **/
export interface FileNameRulesContract {
	append(violations: ViolationContract[], file: string, classes: readonly AstClassNode[]): void;
	append_numeric(violations: ViolationContract[], file: string): void;
	expected_file_name(class_name: string, file: string): string;
}

/** Responsibilities: _directory rule aggregation_. **/
export interface DirectoryRulesContract {
	collect_directory_violations(
		files: string[],
		repo_root: string,
		class_counts: ReadonlyMap<string, readonly AstClassNode[]>,
		source_asts: ReadonlyMap<string, NormalizedAstFile>,
		directory_files: DirectoryFileSet,
	): ViolationContract[];
}

/** Responsibilities: _text rule evaluation_. **/
export interface NonEnglishSourceTextRulesContract {
	text_file_violations(file: string, text: string): ViolationContract[];
}

/** Responsibilities: _TypeScript any/unknown type diagnostics_. **/
export type AnyTypeDiagnosticsContext = {
	readonly violations: ViolationContract[];
	readonly file: string;
	readonly functions: readonly AstCallableNode[];
	readonly methods: readonly AstCallableNode[];
	readonly classes: readonly AstClassNode[];
};

/** Responsibilities: _callable parameter type input_, _parameter diagnostics output_. **/
export type AnyTypeParameterDiagnosticsContext = {
	readonly violations: ViolationContract[];
	readonly file: string;
	readonly line: number;
	readonly name: string;
	readonly type: string;
};

/** Responsibilities: _TypeScript any/unknown type diagnostics_. **/
export type AnyTypeFieldDiagnosticsContext = {
	readonly violations: ViolationContract[];
	readonly file: string;
	readonly classes: readonly AstClassNode[];
};

/** Responsibilities: _type alias resolution_. **/
export interface TypeAliasResolverContract {
	resolve(name: string): string;
}

/** Responsibilities: _TypeScript any/unknown type diagnostics_. **/
export interface AnyTypesContract {
	append_any_info(context: AnyTypeDiagnosticsContext): void;
	append_field_infos(context: AnyTypeFieldDiagnosticsContext): void;
}

/** Responsibilities: _contract-name alias registration_. **/
export interface ObjectLiteralTypeNameLookupContract extends TypeScriptTypeNameLookupContract {
	register_alias(name: string): void;
}

/** Responsibilities: _object result detection_. **/
export interface ObjectLiteralReturnsContract {
	append_violations(
		violations: ViolationContract[],
		file: string,
		source_file: ts.SourceFile,
		index: TypeScriptAstNodeCollection,
	): void;
	object_return(node: ts.ReturnStatement, contract_names: TypeScriptTypeNameLookupContract): boolean;
}

/** Responsibilities: _callable object alias binding_. **/
export interface ObjectCallableBindingContract {
	collect(): ReadonlySet<string>;
}

/** Responsibilities: _private member key resolution_. **/
export interface PrivateMemberKeysContract {
	member_name(member: ts.ClassElement, source_file: ts.SourceFile): string;
	access_key(access: ts.ElementAccessExpression): string;
}

/** Responsibilities: _source syntax analysis_. **/
export interface SyntaxContract {
	syntax_issues(source_file: ts.SourceFile): readonly ts.DiagnosticWithLocation[];
	type_kind(node: ts.TypeNode): AstTypeKind;
	split_lines(text: string): string[];
	append_parse_issues(
		violations: ViolationContract[],
		file: string,
		issues: AstParseIssue[],
		language: ParseLanguage,
	): void;
}

/** Responsibilities: _file violation collection_. **/
export interface CodingRuleLinterContract {
	lint_python(source_ast: SourceFileAstContract, stage_timer: LintStageTimerContract): ViolationContract[];
	lint_typescript(source_ast: SourceFileAstContract, stage_timer: LintStageTimerContract): ViolationContract[];
}

/** Responsibilities: _file violation collection_. **/
export interface FileViolationCollectorContract {
	append_remaining_violations(options: RemainingViolationOptions, coding_rule_linter: CodingRuleLinterContract): void;
	append_directory(options: FileDirectoryViolationOptions): void;
}

/** Responsibilities: _file directory diagnostic inputs_. **/
export type FileDirectoryViolationOptions = {
	readonly violations: ViolationContract[];
	readonly source: LintSourceRecordData;
	readonly file: string;
	readonly text: string;
	readonly project_root: string;
	readonly stage_timer: LintStageTimerContract;
};

/** Responsibilities: _directory code lines_. **/
export interface DirectoryCommentSegmentsContract {
	count_code_lines(text: string, python: boolean, docstring_spans: readonly AstSourceSpan[]): number;
}

/** Responsibilities: _method contract rule collection_. **/
export interface CallableNamingRulesContract {
	append(violations: ViolationContract[], nodes: readonly AstCallableNode[]): void;
	append_flag_parameters(violations: ViolationContract[], nodes: readonly AstCallableNode[]): void;
}

/** Responsibilities: _module declaration separation_. **/
export interface ModuleDeclarationsRuleContract {
	append(violations: ViolationContract[], file: string, ast: NormalizedAstFile): void;
	declaration_module(file: string): boolean;
}

/** Responsibilities: _callable method count access_. **/
export interface CallableMethodCountsContract {
	append(definition: CallableDefinition): void;
	count(name: string, language: AstLanguage): number;
}

/** Responsibilities: _callable reference matching_. **/
export interface CallableReferenceMatcherContract {
	file_references(file: ParsedFile, method_count: number): boolean;
	external_files(excluded_file: string, method_count: number, candidate_files: ReadonlySet<string>): Set<string>;
}

/** Responsibilities: _callable definition usage reporting_. **/
export interface CallableDefinitionUsageContract {
	collect_violations(): ViolationContract[];
}

/** Responsibilities: _object literal alias collection_. **/
export interface ObjectLiteralAliasesContract {
	contains(expression: ts.Expression, source: ts.Node): boolean;
}

/** Responsibilities: _object callable alias collection_. **/
export interface ObjectCallableAliasesContract {
	contains(name: ts.Identifier, source: ts.Node): boolean;
}

/** Responsibilities: _imported name collection_. **/
export interface ImportedNamesContract {
	collect(): ReadonlySet<string>;
	name(name: string): boolean;
}

/** Responsibilities: _coding source snapshot access_. **/
export interface CodingRuleSourceContract {
	snapshot(): CodingRuleSourceData;
}
