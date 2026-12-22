import type { RuleContextContract } from "src/linting/types";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import type { ViolationContract } from "src/reporting_protocols";
import { ObjectLiteralReturns } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/object_literal_returns";
import type {
	ObjectLiteralReturnAnalysisContract,
	ObjectLiteralReturnFakeObjectCacheContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/protocols";
import type { ObjectLiteralReturnsContract } from "src/shared_services_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { ObjectReturnNodes } from "src/typescript_analysis_types";
import type { TypeScriptAstNodeCollection } from "src/typescript_runtime_types";

/** Responsibilities: _object return analysis_, _fake object construction_. **/
export class ObjectLiteralReturnAnalysis implements ObjectLiteralReturnAnalysisContract {
	private readonly _fake_object_cache: ObjectLiteralReturnFakeObjectCacheContract;
	private readonly _expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _analysis initialization_. **/
	public constructor(
		fake_object_cache: ObjectLiteralReturnFakeObjectCacheContract,
		expression_adapters: TypeScriptAstExpressionAdapterDependencies,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._fake_object_cache = fake_object_cache;
		this._expression_adapters = expression_adapters;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _object return checker construction_. **/
	public object_literal_returns(context: RuleContextContract, nodes: ObjectReturnNodes): ObjectLiteralReturnsContract {
		const { project_names } = context.state().project;
		const local_aliases = new Set(nodes.aliases.map((alias) => alias.name.text));
		const expression_names = new TypeScriptExpressionNames();
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(this._ast_adapters);
		return new ObjectLiteralReturns({
			project_contract_names: project_names.project_contract_names,
			project_interface_names: project_names.project_interface_names,
			project_class_names: project_names.project_class_names,
			local_type_aliases: local_aliases,
			fake_object: this._fake_object_cache.fake_object(context),
			expression_names,
			declaration_index,
			expression_adapters: this._expression_adapters,
			ast_adapters: this._ast_adapters,
		});
	}

	/** Responsibilities: _object literal return violations_. **/
	public append_violations(context: RuleContextContract, nodes: ObjectReturnNodes): void {
		const { file, source_file } = context.state().source;
		const checker = this.object_literal_returns(context, nodes);
		const violations: ViolationContract[] = [];
		const index: TypeScriptAstNodeCollection = {
			type_aliases: nodes.aliases,
			return_statements: nodes.returns,
			function_like: [],
			declaration_candidates: [],
		};
		try {
			checker.append_violations(violations, file, source_file, index);
			for (const violation of violations) {
				context.append_violation(violation);
			}
		} finally {
			this._fake_object_cache.clear(context);
		}
	}
}
