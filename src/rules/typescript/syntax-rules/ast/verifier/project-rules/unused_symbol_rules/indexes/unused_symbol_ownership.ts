import { TYPESCRIPT_CACHE_OWNER } from "src/constants";
import type {
	UnusedSymbolParameterShadowContract,
	UnusedSymbolPropertyOwnershipContract,
} from "src/contracts/protocols/global_analysis_protocols";
import type { UnusedSymbolReceiverContract } from "src/contracts/protocols/lint_runtime_protocols";
import { MathAdapter } from "src/core/math_adapter";
import type {
	UnusedFieldOwner,
	UnusedParameterInterval,
	UnusedParameterIntervalCache,
	UnusedSourceImportCache,
	UnusedSymbolDefinition,
} from "src/core/unused_symbol_types";
import { UnusedSymbolSourceOwnership } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/definitions/unused_symbol_source_ownership";
import { UnusedFieldOwnershipIndex } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_field_ownership_index";
import type { UnusedSymbolOwnershipOptions } from "src/rules/unused_symbol_rule_types";
import type { ProjectSourceScanContract } from "src/source_protocols";
import type { LintSourceRecordData } from "src/source_types";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstTraversalContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _field owner resolution_, _parameter shadow detection_, _parameter interval indexing_. **/
export class UnusedSymbolOwnership
	implements UnusedSymbolParameterShadowContract, UnusedSymbolPropertyOwnershipContract
{
	private readonly _scanner: ProjectSourceScanContract;
	private readonly _available_files: Set<string>;
	private readonly _import_cache: UnusedSourceImportCache;
	private readonly _receiver: UnusedSymbolReceiverContract;
	private readonly _callable_declarations: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _fields: UnusedFieldOwnershipIndex;
	private readonly _parameter_intervals: UnusedParameterIntervalCache;
	private readonly _building_parameter_intervals: Map<string, UnusedParameterInterval[]>;

	/** Responsibilities: _function-like parameter interval collection_. **/
	private append_function_parameters(source_file: ts.SourceFile, node: ts.Node): void {
		const executable = this._callable_declarations.executable_function_like(node);
		executable.evaluate(
			() => false,
			(declaration) => {
				this.append_parameter_interval(
					source_file.getLineAndCharacterOfPosition(node.getStart(source_file)).line + 1,
					source_file.getLineAndCharacterOfPosition(declaration.end).line + 1,
					declaration.parameters,
				);
				return true;
			},
		);
	}

	/** Responsibilities: _parameter declaration interval insertion_. **/
	private append_parameter_interval(start: number, end: number, parameters: readonly ts.ParameterDeclaration[]): void {
		const interval: UnusedParameterInterval = { start, end };
		for (const parameter of parameters) {
			if (parameter.name.kind !== ts.SyntaxKind.Identifier) {
				continue;
			}
			let intervals = this._building_parameter_intervals.get(parameter.name.text);
			if (intervals === undefined) {
				intervals = [];
				this._building_parameter_intervals.set(parameter.name.text, intervals);
			}
			intervals.push(interval);
		}
	}

	/** Responsibilities: _parameter interval coalescing_. **/
	private merge_parameter_intervals(): void {
		const math_adapter = new MathAdapter();
		for (const [name, intervals] of this._building_parameter_intervals) {
			intervals.sort((first, second) => first.start - second.start || first.end - second.end);
			const merged: UnusedParameterInterval[] = [];
			for (const interval of intervals) {
				const previous = merged.at(-1);
				if (previous === undefined || interval.start > previous.end + 1) {
					merged.push({ ...interval });
					continue;
				}
				merged.pop();
				merged.push({ start: previous.start, end: math_adapter.max(previous.end, interval.end) });
			}
			this._building_parameter_intervals.set(name, merged);
		}
	}

	/** Responsibilities: _parameter interval index_. **/
	private parameter_index(
		source_file: ts.SourceFile,
		traversal: TypeScriptAstTraversalContract,
	): Map<string, UnusedParameterInterval[]> {
		const cached = this._parameter_intervals.get(source_file);
		if (cached !== undefined) {
			return cached;
		}
		const index = new Map<string, UnusedParameterInterval[]>();
		this._building_parameter_intervals.clear();
		traversal.visit((traversal_node) => {
			this.append_function_parameters(source_file, traversal_node.node);
		});
		this.merge_parameter_intervals();
		for (const [name, intervals] of this._building_parameter_intervals) {
			index.set(name, [...intervals]);
		}
		this._parameter_intervals.set(source_file, index);
		return index;
	}

	/** Responsibilities: _bounded parameter interval search_. **/
	private search_parameter_interval(
		intervals: readonly UnusedParameterInterval[],
		target_line: number,
		low: number,
		high: number,
	): boolean {
		const math_adapter = new MathAdapter();
		if (low > high) {
			return false;
		}
		const middle = math_adapter.floor((low + high) / 2);
		const interval = intervals[middle];
		if (interval === undefined) {
			return false;
		}
		if (target_line < interval.start) {
			return this.search_parameter_interval(intervals, target_line, low, middle - 1);
		}
		if (target_line > interval.end) {
			return this.search_parameter_interval(intervals, target_line, middle + 1, high);
		}
		return true;
	}

	/** Responsibilities: _ownership resolver initialization_. **/
	public constructor(options: UnusedSymbolOwnershipOptions) {
		this._scanner = options.scanner;
		this._available_files = options.available_files;
		this._import_cache = options.import_cache;
		this._receiver = options.receiver;
		this._callable_declarations = options.callable_declarations;
		this._fields = new UnusedFieldOwnershipIndex(options.definitions_by_file);
		this._parameter_intervals = new WeakMap<ts.SourceFile, Map<string, UnusedParameterInterval[]>>();
		this._building_parameter_intervals = new Map<string, UnusedParameterInterval[]>();
	}

	/** Responsibilities: _parameter shadow result_. **/
	public parameter_shadow(source: LintSourceRecordData, name: string, source_line: number): boolean {
		if (source.language !== TYPESCRIPT_CACHE_OWNER) {
			return false;
		}
		const intervals = this.parameter_index(source.typescript_ast.source_file_node(), source.traversal).get(name);
		return intervals !== undefined && this.search_parameter_interval(intervals, source_line, 0, intervals.length - 1);
	}

	/** Responsibilities: _property field ownership_. **/
	public property_usage_owners(
		source: LintSourceRecordData,
		receiver: ts.Expression,
		name: string,
	): readonly UnusedFieldOwner[] {
		const source_ownership = new UnusedSymbolSourceOwnership({
			source,
			scanner: this._scanner,
			available_files: this._available_files,
			import_cache: this._import_cache,
			receiver: this._receiver,
			fields: this._fields,
			callable_declarations: this._callable_declarations,
		});
		const owned = source_ownership.property_owners(receiver);
		if (owned.length > 0) {
			return owned;
		}
		return this._fields.fields_named(name);
	}

	/** Responsibilities: _contract field ownership_. **/
	public contract_fields(definition: UnusedSymbolDefinition): readonly UnusedFieldOwner[] {
		if (definition.owner_kind !== "class") {
			return [];
		}
		return this._fields.fields_named(definition.name);
	}
}
