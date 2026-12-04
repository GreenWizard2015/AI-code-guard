import { INDEX_SIGNATURE, INTERFACE_RULE_ID, UNBOUNDED_TYPE } from "src/parser/internals/constants";
import { TypeScriptTypeAliases } from "src/parser/typescript-aliases/type_script_type_aliases";
import { TypeScriptOpenTypeAnalysis } from "src/rules/typescript/syntax-rules/types/shapes/type_script_open_type_analysis";
import type { RuleContextContract, TypeShapeCounts } from "src/types";
import type { TypeScriptTypeShapeRulesContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _type shape classification_, _type rule reporting_. **/
export class TypeScriptTypeShapeRules implements TypeScriptTypeShapeRulesContract {
	private readonly _type_aliases: TypeScriptTypeAliases;
	private readonly _open_type_analysis: TypeScriptOpenTypeAnalysis;

	/** Responsibilities: _callable member classification_. **/
	private _callable_member(member: ts.TypeElement): boolean {
		if (ts.isCallSignatureDeclaration(member) || ts.isMethodSignature(member)) {
			return true;
		}
		if (!ts.isPropertySignature(member) || member.type === undefined) {
			return false;
		}
		return ts.isFunctionTypeNode(member.type);
	}

	/** Responsibilities: _type member count_. **/
	private _count_member(counts: TypeShapeCounts, type_member: ts.TypeElement): TypeShapeCounts {
		let callables = counts.callables;
		let data = counts.data;
		let methods = counts.methods;
		if (ts.isMethodSignature(type_member)) {
			methods += 1;
		}
		if (this._callable_member(type_member)) {
			callables += 1;
		} else if (ts.isPropertySignature(type_member) || ts.isIndexSignatureDeclaration(type_member)) {
			data += 1;
		}
		return { callables, data, methods };
	}

	/** Responsibilities: _callable shape counts_. **/
	private _counts(alias: ts.TypeAliasDeclaration): TypeShapeCounts {
		if (!ts.isTypeLiteralNode(alias.type)) {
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
		if (test_file || !ts.isTypeLiteralNode(candidate.type)) {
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
		if (ts.isTypeAliasDeclaration(type_candidate)) {
			if (this._interface_shape(type_candidate, test_file)) {
				rule_ids.push(INTERFACE_RULE_ID);
			}
		}
		return rule_ids;
	}

	/** Responsibilities: _type shape initialization_. **/
	public constructor() {
		this._type_aliases = new TypeScriptTypeAliases();
		this._open_type_analysis = new TypeScriptOpenTypeAnalysis(this._type_aliases);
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
