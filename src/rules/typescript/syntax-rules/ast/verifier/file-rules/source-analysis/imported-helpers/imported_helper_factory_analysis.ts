import { ImportedFactoryAnalysis } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/imported_factory_analysis";
import type {
	ImportedHelperFactoryLookupRequest,
	ImportedHelperLookupRequest,
	ImportedHelperProcessSource,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_usage_types";
import type {
	ProcessAnalysisResultContract,
	ProcessValueAnalysisHostContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import { FoundCallbackValue as FoundProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import { FoundCallbackValue as MissingProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _imported helper factory lookup_, _factory instance recognition_. **/
export class ImportedHelperFactoryAnalysis {
	private readonly _binding_lookup: ProcessValueAnalysisHostContract;
	private readonly _process_sources: ReadonlyMap<string, ImportedHelperProcessSource>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _factory_instances: ImportedFactoryAnalysis;

	/** Responsibilities: _factory owner source lookup_. **/
	private factory_owner_source(
		request: ImportedHelperFactoryLookupRequest,
		factory_call: ts.PropertyAccessExpression,
		factory_owner: ts.Identifier,
	): ProcessAnalysisResultContract<ImportedHelperProcessSource> {
		const helper_source = this.helper_source_for({
			name: factory_owner.text,
			location: request.call,
			visited: new Set(),
		});
		return helper_source.visit(
			() => {
				const imported_instance = request.instances.get(factory_owner.text);
				if (imported_instance === undefined) {
					return new MissingProcessAnalysisResult();
				}
				return this._factory_instances.source({
					factory_call,
					imported: imported_instance,
					static_factory: false,
				});
			},
			(imported) => this._factory_instances.source({ factory_call, imported, static_factory: true }),
		);
	}

	/** Responsibilities: _helper initializer alias traversal_. **/
	private follow_helper_initializer(
		initializer_lookup: ImportedHelperLookupRequest,
		value: ts.Expression,
	): ProcessAnalysisResultContract<ImportedHelperProcessSource> {
		return this._typescript.syntax.identifier(value).visit(
			(identifier) => this.follow_helper_alias(initializer_lookup, identifier.text),
			() => new MissingProcessAnalysisResult(),
		);
	}

	/** Responsibilities: _helper alias tracking_. **/
	private follow_helper_alias(
		alias_lookup: ImportedHelperLookupRequest,
		alias_name: string,
	): ProcessAnalysisResultContract<ImportedHelperProcessSource> {
		const next_visited = new Set(alias_lookup.visited);
		next_visited.add(alias_lookup.name);
		return this.helper_source_for({
			name: alias_name,
			location: alias_lookup.location,
			visited: next_visited,
		});
	}

	/** Responsibilities: _factory analysis initialization_. **/
	public constructor(
		binding_lookup: ProcessValueAnalysisHostContract,
		process_sources: ReadonlyMap<string, ImportedHelperProcessSource>,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._binding_lookup = binding_lookup;
		this._process_sources = process_sources;
		this._typescript = typescript;
		this._factory_instances = new ImportedFactoryAnalysis(typescript);
	}

	/** Responsibilities: _helper source lookup_. **/
	public helper_source_for(
		lookup: ImportedHelperLookupRequest,
	): ProcessAnalysisResultContract<ImportedHelperProcessSource> {
		if (lookup.visited.has(lookup.name)) {
			return new MissingProcessAnalysisResult();
		}
		const source = this._process_sources.get(lookup.name);
		if (source !== undefined) {
			return new FoundProcessAnalysisResult(source);
		}
		const initializer = this._binding_lookup.variable_initializer(lookup.name, lookup.location, new Set());
		return initializer.visit(
			() => new MissingProcessAnalysisResult(),
			(value) => this.follow_helper_initializer(lookup, value),
		);
	}

	/** Responsibilities: _helper factory instance lookup_. **/
	public factory_returns_helper(
		request: ImportedHelperFactoryLookupRequest,
	): ProcessAnalysisResultContract<ImportedHelperProcessSource> {
		const factory_call = request.call.expression;
		return this._typescript.expression_shape.property_access_expression(factory_call).visit(
			(property_access) =>
				this._typescript.syntax.identifier(property_access.expression).visit(
					(owner) => this.factory_owner_source(request, property_access, owner),
					() => new MissingProcessAnalysisResult(),
				),
			() => new MissingProcessAnalysisResult(),
		);
	}
}
