import { PYTHON_RESOLVED_STATUS, PYTHON_UNRESOLVED_STATUS } from "src/constants";
import type { TypeScriptAmbientApiBindingsAdapterProtocol } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_ambient_api_binding_protocols";
import type {
	ModuleApiImportsState,
	TypeScriptModuleNameResolution,
} from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_ambient_api_binding_protocols";
import { TypeScriptAmbientApiBindingsAdapter } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_ambient_api_bindings_adapter";
import { TypeScriptModuleApiCallContext } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_module_api_call_context";
import { TypeScriptModuleApiImports } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_module_api_imports";
import { GLOBAL_THIS_IDENTIFIER } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/constants";
import { TypeScriptIntegrationBindingUsage } from "src/rules/typescript/syntax-rules/ast/verifier/type_script_integration_binding_usage";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAnalysisAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _module API calls_, _binding usage tracking_, _source import state cache_. **/
export class TypeScriptModuleApiCallAnalysis {
	private readonly _imports_by_source: WeakMap<ts.SourceFile, ModuleApiImportsState>;
	private readonly _adapter_bundle: TypeScriptAstAdapterDependencies;
	private readonly _module_analysis: TypeScriptModuleAnalysisAdapterProtocol;
	private readonly _shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _usage_by_source: WeakMap<ts.SourceFile, TypeScriptIntegrationBindingUsage>;
	private readonly _ambient_usage: WeakMap<ts.SourceFile, TypeScriptIntegrationBindingUsage>;
	private readonly _ambient_api_bindings: TypeScriptAmbientApiBindingsAdapterProtocol;

	/** Responsibilities: _import binding usage_. **/
	private import_reference(imported_binding: ts.Identifier, state: ModuleApiImportsState): boolean {
		const source_file = imported_binding.getSourceFile();
		let usage = this._usage_by_source.get(source_file);
		if (usage === undefined) {
			usage = new TypeScriptIntegrationBindingUsage(source_file, state.direct_imports, this._adapter_bundle);
			this._usage_by_source.set(source_file, usage);
		}
		return usage.import_reference(imported_binding);
	}

	/** Responsibilities: _access chain target lookup_. **/
	private access_chain_target(access_chain: ts.Expression): ts.Expression {
		let target = access_chain;
		while (true) {
			if (this._shape.is_property_access(target)) {
				target = target.expression;
				continue;
			}
			if (this._shape.is_element_access(target)) {
				target = target.expression;
				continue;
			}
			break;
		}
		return target;
	}

	/** Responsibilities: _global object API resolution_. **/
	private global_api_module(global_access: ts.Expression, target: ts.Identifier): TypeScriptModuleNameResolution {
		let current = global_access;
		while (this._shape.is_property_access(current) || this._shape.is_element_access(current)) {
			if (current.expression === target) {
				if (this._shape.is_property_access(current)) {
					return { kind: PYTHON_RESOLVED_STATUS, module_name: `${GLOBAL_THIS_IDENTIFIER}.${current.name.text}` };
				}
				return { kind: PYTHON_UNRESOLVED_STATUS, module_name: "" };
			}
			current = current.expression;
		}
		return { kind: PYTHON_UNRESOLVED_STATUS, module_name: "" };
	}

	/** Responsibilities: _ambient API call exclusion_. **/
	private ambient_call_target(candidate: ts.Identifier): boolean {
		let current: ts.Node = candidate;
		while (current.parent !== undefined) {
			current = current.parent;
			if (!this._shape.is_call_expression(current)) {
				continue;
			}
			return this.access_chain_target(current.expression) === candidate;
		}
		return false;
	}

	/** Responsibilities: _ambient binding reference usage_. **/
	private ambient_reference_used(ambient_binding: ts.Identifier): boolean {
		const source_file = ambient_binding.getSourceFile();
		let usage = this._ambient_usage.get(source_file);
		if (usage === undefined) {
			usage = new TypeScriptIntegrationBindingUsage(
				source_file,
				this._ambient_api_bindings.bindings(source_file),
				this._adapter_bundle,
			);
			this._ambient_usage.set(source_file, usage);
		}
		return usage.import_reference(ambient_binding);
	}

	/** Responsibilities: _module call dependencies_. **/
	public constructor(adapters: TypeScriptAstAdapterDependencies) {
		this._imports_by_source = new WeakMap();
		this._adapter_bundle = adapters;
		this._module_analysis = adapters.typescript.module_analysis;
		this._shape = adapters.expressions.shape;
		this._usage_by_source = new WeakMap();
		this._ambient_usage = new WeakMap();
		this._ambient_api_bindings = new TypeScriptAmbientApiBindingsAdapter(adapters);
	}

	/** Responsibilities: _module API call resolution_. **/
	public call_module(call: ts.CallExpression, state: ModuleApiImportsState): TypeScriptModuleNameResolution {
		const resolver = new TypeScriptModuleApiCallContext(
			state,
			this._shape,
			(binding, imported_state) => this.import_reference(binding, imported_state),
			(expression, target) => this.global_api_module(expression, target),
		);
		if (this._shape.is_identifier(call.expression)) {
			return resolver.resolve_direct_call(call.expression);
		}
		return resolver.resolve_namespace_call(call.expression);
	}

	/** Responsibilities: _module call lookup_. **/
	public module_name(call: ts.CallExpression): TypeScriptModuleNameResolution {
		const source_file = call.getSourceFile();
		let state = this._imports_by_source.get(source_file);
		if (state === undefined) {
			const imports = new TypeScriptModuleApiImports(this._adapter_bundle, source_file, this._ambient_api_bindings);
			imports.collect_imports();
			state = imports.resolve_aliases();
			this._imports_by_source.set(source_file, state);
		}
		return this.call_module(call, state);
	}

	/** Responsibilities: _ambient TypeScript API resolution_. **/
	public ambient_api_resolution(identifier: ts.Identifier): TypeScriptModuleNameResolution {
		let module_name = `${GLOBAL_THIS_IDENTIFIER}.${identifier.text}`;
		if (identifier.text === GLOBAL_THIS_IDENTIFIER && this._shape.is_property_access(identifier.parent)) {
			if (identifier.parent.expression === identifier) {
				module_name = `${GLOBAL_THIS_IDENTIFIER}.${identifier.parent.name.text}`;
			}
		}
		if (this._module_analysis.named_node_name(identifier)) {
			return { kind: PYTHON_UNRESOLVED_STATUS, module_name: "" };
		}
		if (this.ambient_call_target(identifier) || !this.ambient_reference_used(identifier)) {
			return { kind: PYTHON_UNRESOLVED_STATUS, module_name: "" };
		}
		return { kind: PYTHON_RESOLVED_STATUS, module_name };
	}
}
