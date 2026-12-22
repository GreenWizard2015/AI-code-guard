import { TYPESCRIPT_CACHE_OWNER } from "src/constants";
import type {
	UnusedSymbolElementAccess,
	UnusedSymbolPropertyOwnershipContract,
	UnusedSymbolPropertyUsageIndexContract,
	UnusedSymbolUsageStoreContract,
} from "src/contracts/protocols/global_analysis_protocols";
import type { UnusedSymbolDefinition } from "src/core/unused_symbol_types";
import { TypeScriptAstDispatchPhase } from "src/parser/analysis/protocols";
import type { TypeScriptAstNodeObserverRegistryContract } from "src/parser/analysis/protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { UnusedSymbolObjectPropertyUsage } from "src/rules/unused_symbol_rule_types";
import type { LintSourceRecordData } from "src/source_types";
import { SyntaxKind } from "typescript";
import type ts from "typescript";

/** Responsibilities: _property reference indexing_, _contract field usage lookup_, _unused field resolution_. **/
export class UnusedSymbolPropertyUsageIndex implements UnusedSymbolPropertyUsageIndexContract {
	private readonly _usage_store: UnusedSymbolUsageStoreContract;
	private readonly _ownership: UnusedSymbolPropertyOwnershipContract;
	private readonly _node_dispatcher: TypeScriptAstNodeObserverRegistryContract<LintSourceRecordData>;
	private readonly _contract_usage: Map<string, boolean>;
	private readonly _expression_adapters: TypeScriptAstExpressionAdapterDependencies;

	/** Responsibilities: _field usage reference insertion_. **/
	private add_field_usage(source: LintSourceRecordData, receiver: ts.Expression, name: string): void {
		const owners = this._ownership.property_usage_owners(source, receiver, name);
		for (const owner of owners) {
			this._usage_store.record_field_usage({ owner, name });
		}
	}

	/** Responsibilities: _literal element access references_. **/
	private element_access_usage(input: UnusedSymbolElementAccess): void {
		const argument = input.access.argumentExpression;
		if (argument === undefined || !this._expression_adapters.literals.is_string_literal(argument)) {
			return;
		}
		this.add_field_usage(input.source, input.access.expression, argument.text);
	}

	/** Responsibilities: _object property usage resolution_. **/
	private object_property_usage(usage: UnusedSymbolObjectPropertyUsage): void {
		if (this._expression_adapters.shape.is_property_assignment(usage.property)) {
			if (this._expression_adapters.shape.is_identifier(usage.property.name)) {
				this.add_field_usage(usage.source, usage.property.parent, usage.property.name.text);
				return;
			}
			if (this._expression_adapters.literals.is_string_literal(usage.property.name)) {
				this.add_field_usage(usage.source, usage.property.parent, usage.property.name.text);
			}
			return;
		}
		if (!this._expression_adapters.shape.is_shorthand_assignment(usage.property)) {
			return;
		}
		this.add_field_usage(usage.source, usage.property.parent, usage.property.name.text);
	}

	/** Responsibilities: _property access dispatch_. **/
	private property_usage(record: LintSourceRecordData, access_candidate: ts.Node): void {
		if (this._expression_adapters.shape.is_property_access(access_candidate)) {
			this.add_field_usage(record, access_candidate.expression, access_candidate.name.text);
			return;
		}
		if (this._expression_adapters.shape.is_element_access(access_candidate)) {
			this.element_access_usage({ source: record, access: access_candidate });
			return;
		}
		if (this._expression_adapters.shape.is_property_assignment(access_candidate)) {
			this.object_property_usage({ source: record, property: access_candidate });
			return;
		}
		if (this._expression_adapters.shape.is_shorthand_assignment(access_candidate)) {
			this.object_property_usage({ source: record, property: access_candidate });
		}
	}

	/** Responsibilities: _contract field usage lookup_. **/
	private contract_usage_present(definition: UnusedSymbolDefinition): boolean {
		const cached = this._contract_usage.get(definition.name);
		if (cached !== undefined) {
			return cached;
		}
		let used = false;
		for (const owner of this._ownership.contract_fields(definition)) {
			if (this._usage_store.field_usage_present({ owner, name: definition.name })) {
				used = true;
				break;
			}
		}
		this._contract_usage.set(definition.name, used);
		return used;
	}

	/** Responsibilities: _property usage dependencies_. **/
	public constructor(
		usage_store: UnusedSymbolUsageStoreContract,
		ownership: UnusedSymbolPropertyOwnershipContract,
		node_dispatcher: TypeScriptAstNodeObserverRegistryContract<LintSourceRecordData>,
		expression_adapters: TypeScriptAstExpressionAdapterDependencies,
	) {
		this._usage_store = usage_store;
		this._ownership = ownership;
		this._contract_usage = new Map<string, boolean>();
		this._node_dispatcher = node_dispatcher;
		this._expression_adapters = expression_adapters;
		this._node_dispatcher.register(
			TypeScriptAstDispatchPhase.ProjectIndex,
			[
				SyntaxKind.PropertyAccessExpression,
				SyntaxKind.ElementAccessExpression,
				SyntaxKind.PropertyAssignment,
				SyntaxKind.ShorthandPropertyAssignment,
			],
			({ node }, source) => {
				this.property_usage(source, node);
			},
		);
	}

	/** Responsibilities: _TypeScript property traversal_. **/
	public add_source(source: LintSourceRecordData): void {
		if (source.language !== TYPESCRIPT_CACHE_OWNER) {
			return;
		}
		this._node_dispatcher.dispatch(
			TypeScriptAstDispatchPhase.ProjectIndex,
			source.traversal,
			source.typescript_ast.source_file_node(),
			source,
		);
	}

	/** Responsibilities: _field contract usage_. **/
	public usage_present(definition: UnusedSymbolDefinition): boolean {
		if (
			this._usage_store.field_usage_present({
				owner: { file: definition.file, owner: definition.owner },
				name: definition.name,
			})
		) {
			return true;
		}
		if (definition.owner_kind !== "class") {
			return false;
		}
		return this.contract_usage_present(definition);
	}
}
