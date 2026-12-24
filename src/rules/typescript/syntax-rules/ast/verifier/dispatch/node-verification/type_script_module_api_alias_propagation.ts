import type { ModuleApiImportsState } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_ambient_api_binding_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _local imported alias resolution_, _module API alias propagation_. **/
export class TypeScriptModuleApiAliasPropagation {
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _state: ModuleApiImportsState;
	private readonly _source_file: ts.SourceFile;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _imported alias target_. **/
	private alias_target(initializer: ts.Expression): string {
		const initializer_is_call = this._typescript.expression_construction.call_expression(initializer).visit(
			() => true,
			() => false,
		);
		if (initializer_is_call) {
			return "";
		}
		const target = this.alias_root(initializer);
		if (!this._shape.is_identifier(target)) {
			return "";
		}
		return target.text;
	}

	/** Responsibilities: _alias binding propagation_. **/
	private propagate_alias(alias_name: string, target_name: string): boolean {
		let changed = false;
		if (this._state.namespaces.has(target_name) && !this._state.namespaces.has(alias_name)) {
			this._state.namespaces.add(alias_name);
			changed = true;
		}
		if (this._state.functions.has(target_name) && !this._state.functions.has(alias_name)) {
			this._state.functions.add(alias_name);
			changed = true;
		}
		const module_name = this._state.module_names.get(target_name);
		if (module_name !== undefined && !this._state.module_names.has(alias_name)) {
			this._state.module_names.set(alias_name, module_name);
			changed = true;
		}
		return changed;
	}

	/** Responsibilities: _variable alias collection_. **/
	private append_alias(node: ts.Node): boolean {
		if (!this._members.is_variable_declaration(node) || !this._shape.is_identifier(node.name)) {
			return false;
		}
		const initializer = node.initializer;
		if (initializer === undefined) {
			return false;
		}
		const target_name = this.alias_target(initializer);
		return this.propagate_alias(node.name.text, target_name);
	}

	/** Responsibilities: _alias propagation dependencies_. **/
	public constructor(
		adapters: TypeScriptAstAdapterDependencies,
		source_file: ts.SourceFile,
		state: ModuleApiImportsState,
	) {
		this._members = adapters.declarations.members;
		this._shape = adapters.expressions.shape;
		this._typescript = adapters.typescript;
		this._source_file = source_file;
		this._state = state;
	}

	/** Responsibilities: _property alias root expression_. **/
	public alias_root(initializer: ts.Expression): ts.Expression {
		let target = initializer;
		while (this._shape.is_property_access(target) || this._shape.is_element_access(target)) {
			if (this._shape.is_property_access(target)) {
				target = target.expression;
			} else if (this._shape.is_element_access(target)) {
				target = target.expression;
			}
		}
		return target;
	}

	/** Responsibilities: _source alias closure_. **/
	public propagate(): void {
		let changed = true;
		while (changed) {
			changed = false;
			const visit = (node: ts.Node): void => {
				if (this.append_alias(node)) {
					changed = true;
				}
				node.forEachChild(visit);
			};
			this._source_file.forEachChild(visit);
		}
	}
}
