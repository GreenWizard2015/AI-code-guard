import { PYTHON_RESOLVED_STATUS, PYTHON_UNRESOLVED_STATUS } from "src/constants";
import type {
	ModuleApiImportsState,
	TypeScriptModuleNameResolution,
} from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_ambient_api_binding_protocols";
import type {
	CallableGlobalApiModule,
	CallableImportedBindingUsage,
} from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/types";
import { GLOBAL_THIS_IDENTIFIER } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/constants";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _module import state_, _global API usage_. **/
export class TypeScriptModuleApiCallContext {
	private readonly _state: ModuleApiImportsState;
	private readonly _shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _imported_binding_usage: CallableImportedBindingUsage;
	private readonly _global_api_module: CallableGlobalApiModule;

	/** Responsibilities: _module binding resolution_. **/
	private module_for_binding(module_binding: ts.Identifier): TypeScriptModuleNameResolution {
		const module_name = this._state.module_names.get(module_binding.text);
		if (module_name === undefined) {
			return { kind: PYTHON_UNRESOLVED_STATUS, module_name: "" };
		}
		const direct_import = this._state.direct_imports.has(module_binding.text);
		if (direct_import) {
			const binding_used = this._imported_binding_usage(module_binding, this._state);
			if (!binding_used) {
				return { kind: PYTHON_UNRESOLVED_STATUS, module_name: "" };
			}
		}
		return { kind: PYTHON_RESOLVED_STATUS, module_name };
	}

	/** Responsibilities: _access chain target lookup_. **/
	private access_chain_target(access_chain: ts.Expression): ts.Expression {
		let target = access_chain;
		while (true) {
			if (this._shape.is_property_access(target) || this._shape.is_element_access(target)) {
				target = target.expression;
				continue;
			}
			return target;
		}
	}

	/** Responsibilities: _module call resolver setup_. **/
	public constructor(
		state: ModuleApiImportsState,
		shape: TypeScriptAstExpressionShapeAdapterProtocol,
		imported_binding_usage: CallableImportedBindingUsage,
		global_api_module: CallableGlobalApiModule,
	) {
		this._state = state;
		this._shape = shape;
		this._imported_binding_usage = imported_binding_usage;
		this._global_api_module = global_api_module;
	}

	/** Responsibilities: _module API call resolution_. **/
	public resolve_direct_call(binding: ts.Identifier): TypeScriptModuleNameResolution {
		if (!this._state.namespaces.has(binding.text) && !this._state.functions.has(binding.text)) {
			return { kind: PYTHON_UNRESOLVED_STATUS, module_name: "" };
		}
		return this.module_for_binding(binding);
	}

	/** Responsibilities: _namespace module call resolution_. **/
	public resolve_namespace_call(call_expression: ts.Expression): TypeScriptModuleNameResolution {
		const target = this.access_chain_target(call_expression);
		if (this._shape.is_identifier(target) && target.text === GLOBAL_THIS_IDENTIFIER) {
			const global_api = this._global_api_module(call_expression, target);
			if (global_api.kind === PYTHON_RESOLVED_STATUS) {
				return global_api;
			}
		}
		if (!this._shape.is_identifier(target) || !this._state.namespaces.has(target.text)) {
			return { kind: PYTHON_UNRESOLVED_STATUS, module_name: "" };
		}
		return this.module_for_binding(target);
	}
}
