import { TypeScriptImportedHelperAliasIndex } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_alias_index";
import { TypeScriptImportedHelperInstanceIndex } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_instance_index";
import type {
	CallableProcessArgumentCheck,
	ImportedHelperProcessSource,
	ImportedHelperUsageIndexRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_usage_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _imported helper usage index_, _scope usage queries_. **/
export class TypeScriptImportedHelperUsageIndex {
	private readonly _scopes: readonly ts.Node[];
	private readonly _aliases: ReadonlySet<string>;
	private readonly _instances: ReadonlyMap<string, ImportedHelperProcessSource>;
	private readonly _process_argument: CallableProcessArgumentCheck;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _helper alias reference traversal_. **/
	private identifier_in_helper(node: ts.Node): boolean {
		const is_helper_alias = this._typescript.syntax.identifier(node).visit(
			(identifier) => this._aliases.has(identifier.text),
			() => false,
		);
		if (is_helper_alias) {
			return true;
		}
		let found = false;
		this._typescript.traversal.for_each_child(node, (child) => {
			if (found) {
				return;
			}
			found = this.identifier_in_helper(child);
		});
		return found;
	}

	/** Responsibilities: _helper call classification_. **/
	private imported_helper_call(expression: ts.Expression): boolean {
		if (this.identifier_in_helper(expression)) {
			return true;
		}
		return this._typescript.expression_shape.property_access_expression(expression).visit(
			(property_access) =>
				this._typescript.syntax.identifier(property_access.expression).visit(
					(identifier) => this._instances.has(identifier.text),
					() => false,
				),
			() => false,
		);
	}

	/** Responsibilities: _process argument search_. **/
	private call_has_process(call: ts.CallExpression): boolean {
		for (const argument of call.arguments) {
			if (this._process_argument(argument, call)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _helper usage index initialization_. **/
	public constructor(request: ImportedHelperUsageIndexRequest, typescript: TypeScriptModuleAdapterDependencies) {
		this._typescript = typescript;
		this._scopes = request.scopes;
		this._process_argument = request.process_argument;
		const aliases = new TypeScriptImportedHelperAliasIndex(
			{
				scopes: request.scopes,
				required_names: request.process_required_names,
			},
			this._typescript,
		);
		aliases.build();
		const instances = new TypeScriptImportedHelperInstanceIndex(
			{
				scopes: request.scopes,
				helper_source_for: request.helper_source_for,
				factory_returns_helper: request.factory_returns_helper,
			},
			this._typescript,
		);
		instances.build();
		this._aliases = aliases.aliases();
		this._instances = instances.instances();
	}

	/** Responsibilities: _one scope helper usage_. **/
	public scope_uses_process(scope: ts.Node): boolean {
		let found = false;
		const visit = (node: ts.Node): void => {
			if (found) {
				return;
			}
			this._typescript.expression_construction.call_expression(node).visit(
				(call) => {
					if (this.imported_helper_call(call.expression)) {
						found = this.call_has_process(call);
					}
				},
				() => undefined,
			);
			this._typescript.traversal.for_each_child(node, visit);
		};
		visit(scope);
		return found;
	}

	/** Responsibilities: _process helper usage_. **/
	public helper_usage_detected(): boolean {
		for (const scope of this._scopes) {
			if (this.scope_uses_process(scope)) {
				return true;
			}
		}
		return false;
	}
}
