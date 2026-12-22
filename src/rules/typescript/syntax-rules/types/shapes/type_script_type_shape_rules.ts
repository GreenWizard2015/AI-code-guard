import type { RuleContextContract } from "src/linting/types";
import { INDEX_SIGNATURE, INTERFACE_RULE_ID, UNBOUNDED_TYPE } from "src/parser/internals/constants";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import { TypeScriptOpenTypeAnalysis } from "src/rules/typescript/syntax-rules/types/shapes/type_script_open_type_analysis";
import type { TypeShapeMemberKind } from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeShapeCounts } from "src/types";
import type { TypeScriptTypeAliasesContract, TypeScriptTypeShapeRulesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _type shape classification_, _type rule reporting_. **/
export class TypeScriptTypeShapeRules implements TypeScriptTypeShapeRulesContract {
	private readonly _type_aliases: TypeScriptTypeAliasesContract;
	private readonly _open_type_analysis: TypeScriptOpenTypeAnalysis;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;

	/** Responsibilities: _callable member classification_. **/
	private member_kind(member: ts.TypeElement): TypeShapeMemberKind {
		const call_signature = this._typescript.callable_declaration.call_signature_declaration(member).visit(() => true, () => false);
		const method_signature = this._typescript.callable_declaration.method_signature(member).visit(() => true, () => false);
		const property = this._typescript.member_declaration.property_signature(member).visit((value) => value, () => undefined);
		let property_callable = false;
		if (property !== undefined && property.type !== undefined) {
			property_callable = this._typescript.callable_declaration.function_type_node(property.type).visit(() => true, () => false);
		}
		const index_signature = this._typescript.declaration_structure.index_signature_declaration(member).visit(() => true, () => false);
		return {
			callable: call_signature || method_signature || property_callable,
			data: index_signature || (property !== undefined && !property_callable),
			method: method_signature,
		};
	}

	/** Responsibilities: _type member count_. **/
	private _count_member(counts: TypeShapeCounts, type_member: ts.TypeElement): TypeShapeCounts {
		const kind = this.member_kind(type_member);
		return {
			callables: counts.callables + Number(kind.callable),
			data: counts.data + Number(kind.data),
			methods: counts.methods + Number(kind.method),
		};
	}

	/** Responsibilities: _callable shape counts_. **/
	private _counts(alias: ts.TypeAliasDeclaration): TypeShapeCounts {
		if (!this._type_nodes.is_type_literal(alias.type)) {
			return { callables: 0, data: 0, methods: 0 };
		}
		let counts: TypeShapeCounts = { callables: 0, data: 0, methods: 0 };
		for (const member of alias.type.members) {
			counts = this._count_member(counts, member);
		}
		return counts;
	}

	/** Responsibilities: _interface shape classification_. **/
	private _interface_shape(candidate: ts.TypeAliasDeclaration, test_file: boolean): boolean {
		if (test_file) {
			return false;
		}
		if (!this._type_nodes.is_type_literal(candidate.type)) {
			return false;
		}
		const counts = this._counts(candidate);
		const has_methods = counts.methods > 0;
		const callable_only = counts.callables > 3 && counts.data === 0;
		const empty_shape = counts.callables === 0 && counts.data === 0;
		return has_methods || callable_only || empty_shape;
	}

	/** Responsibilities: _type diagnostic selection_. **/
	private _diagnostic_ids(type_candidate: ts.Node, test_file: boolean): string[] {
		const rule_ids: string[] = [];
		if (this._open_type_analysis.unbounded(type_candidate)) {
			rule_ids.push(UNBOUNDED_TYPE);
		}
		if (this._open_type_analysis.index_signature(type_candidate)) {
			rule_ids.push(INDEX_SIGNATURE);
			return rule_ids;
		}
		if (this._open_type_analysis.record_signature(type_candidate)) {
			rule_ids.push(INDEX_SIGNATURE);
		}
		this._typescript.member_declaration.type_alias_declaration(type_candidate).visit((alias) => {
				if (this._interface_shape(alias, test_file)) {
					rule_ids.push(INTERFACE_RULE_ID);
				}
			}, () => undefined);
		return rule_ids;
	}

	/** Responsibilities: _type shape initialization_. **/
	public constructor(type_aliases: TypeScriptTypeAliasesContract, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._type_aliases = type_aliases;
		this._typescript = ast_adapters.typescript;
		this._type_nodes = ast_adapters.module_analysis.type_nodes;
		this._open_type_analysis = new TypeScriptOpenTypeAnalysis(this._type_aliases, ast_adapters);
	}

	/** Responsibilities: _type rule application_. **/
	public append_type_rules(candidate: ts.Node, context: RuleContextContract): void {
		const source = context.state().source;
		if (candidate === source.source_file) {
			this._open_type_analysis.collect(source.source_file);
		}
		for (const rule_id of this._diagnostic_ids(candidate, source.test_file)) {
			context.for_node(candidate).append_rule(rule_id);
		}
	}
}
