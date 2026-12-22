import type { PrivateAccessAnalysisOptions } from "src/contracts/types/type_script_rule_group_types";
import type { TypeScriptAstOptions } from "src/model/types";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import type { TypeScriptAstCompilerDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { TypeScriptStaticExpressionOperations } from "src/parser/type_script_static_expression_operations";
import { TypeScriptStaticKeyAliases } from "src/parser/type_script_static_key_aliases";
import { TypeScriptStaticArrayKeys } from "src/parser/typescript-aliases/callables/static-array/type_script_static_array_keys";
import type { ViolationContract } from "src/reporting_protocols";
import type { PrivateAccessAnalysis } from "src/rules/typescript/syntax-rules/ast/verifier/inherited-state/private_access_analysis";
import { PrivateMemberKeys } from "src/rules/typescript/syntax-rules/ast/verifier/inherited-state/private_member_keys";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import type ts from "typescript";

/** Responsibilities: _analysis test fixture_, _violation collection_. **/
export class PrivateAccessAnalysisTestFixture {
	private readonly _options: TypeScriptAstOptions;
	private readonly _source_file: ts.SourceFile;
	private readonly _static_expression_operations: TypeScriptStaticExpressionOperations;
	private readonly _member_keys: PrivateMemberKeys;
	private readonly _violations: ViolationContract[];
	private readonly _registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	private readonly _compiler_adapters: TypeScriptAstCompilerDependencies;

	/** Responsibilities: _private access fixture initialization_. **/
	public constructor(source_text: string, ast_fixture: TypeScriptAstFileFixture) {
		this._options = ast_fixture.options("src/vault.ts", source_text);
		this._source_file = this._options.source.source_file;
		this._compiler_adapters = this._options.ast_adapters.compiler;
		const declarations = this._options.declarations;
		const aliases = this._options.aliases;
		this._static_expression_operations = new TypeScriptStaticExpressionOperations(
			aliases.expression_names,
			this._options.ast_adapters.expressions,
		);
		this._member_keys = new PrivateMemberKeys(
			aliases.static_expression_values,
			new TypeScriptStaticKeyAliases(
				{
					declaration_index: declarations.declaration_index,
					expression_names: aliases.expression_names,
					expression_aliases: aliases.expression_aliases,
					static_expression_values: aliases.static_expression_values,
					object_literals: this._compiler_adapters.factories,
					expression_adapters: this._options.ast_adapters.expressions,
				},
			),
			new TypeScriptStaticArrayKeys(
				declarations.declaration_index,
				aliases.expression_names,
				this._options.ast_adapters.expressions,
			),
			this._options.ast_adapters.expressions,
		);
		this._violations = [];
		this._registry_constructor = ast_fixture.registry_factory();
	}

	/** Responsibilities: _private access production options_. **/
	public options(): PrivateAccessAnalysisOptions {
		return {
			source_file: this._source_file,
			static_expression_operations: this._static_expression_operations,
			traversal: this._options.source.traversal,
			ast_adapters: this._options.ast_adapters,
			path_adapter: this._options.source.path_adapter,
			traversal_adapter: this._options.traversal_adapter,
			stage_timer: this._options.source.stage_timer,
		};
	}

	/** Responsibilities: _private access member keys_. **/
	public member_keys(): PrivateMemberKeys {
		return this._member_keys;
	}

	/** Responsibilities: _observer registry factory_. **/
	public registry_factory(): TypeScriptAstNodeObserverRegistryConstructorContract {
		return this._registry_constructor;
	}

	/** Responsibilities: _compiler traversal adapter access_. **/
	public ast_adapters(): TypeScriptAstOptions["ast_adapters"] {
		return this._options.ast_adapters;
	}

	/** Responsibilities: _path adapter access_. **/
	public path_adapter(): TypeScriptAstOptions["source"]["path_adapter"] {
		return this._options.source.path_adapter;
	}

	/** Responsibilities: _private access analysis_. **/
	public analyze(rule: PrivateAccessAnalysis): ViolationContract[] {
		const traversal = this._options.source.traversal;
		traversal.visit(({ node }) => rule.append_node(node));
		rule.append_private_access(this._violations, this._source_file.fileName);
		return this._violations;
	}

	/** Responsibilities: _private access stage timer_. **/
	public stage_timer(): LintStageTimerContract {
		return this._options.source.stage_timer;
	}
}
