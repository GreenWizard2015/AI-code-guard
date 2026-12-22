import { DOCUMENTATION_EXTERNAL_MODULE_ACCESS_MESSAGE } from "documentation_validation/constants";
import type {
	TypeScriptExampleModuleCatalogContract,
	TypeScriptModuleImportPolicyContract,
} from "documentation_validation/protocols";
import { DOCUMENTATION_FUNCTIONS_MODULE_NAME } from "src/constants";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _module allowlist_, _example import resolution_. **/
class TypeScriptModuleImportPolicy implements TypeScriptModuleImportPolicyContract {
	private readonly _module_catalog: TypeScriptExampleModuleCatalogContract;
	private readonly _path: string;
	private readonly _source: ts.SourceFile;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _local module allowlist lookup_. **/
	private local_module_name(name: string): boolean {
		if (name.startsWith(".")) {
			return true;
		}
		if (name.startsWith("src/")) {
			return true;
		}
		if (name.startsWith("tests/")) {
			return true;
		}
		return name === DOCUMENTATION_FUNCTIONS_MODULE_NAME;
	}

	/** Responsibilities: _source module import validation_. **/
	private import_issue(specifier: ts.Expression): string {
		if (!this._expression_literals.is_string_literal(specifier)) {
			return `${this._path}: ${DOCUMENTATION_EXTERNAL_MODULE_ACCESS_MESSAGE}`;
		}
		const name = specifier.text;
		if (!this.local_module_name(name)) {
			return `${this._path}: ${DOCUMENTATION_EXTERNAL_MODULE_ACCESS_MESSAGE}`;
		}
		const request = { specifier: name, parent_path: this._path };
		if (name.startsWith("tests/") && this._module_catalog.module(request).length === 0) {
			return `${this._path}: imports must target an example source module`;
		}
		return "";
	}

	/** Responsibilities: _dynamic import validation_. **/
	private dynamic_import_issue(node: ts.CallExpression): string {
		const specifier = node.arguments[0];
		if (specifier === undefined || !this._expression_literals.is_string_literal(specifier)) {
			return `${this._path}: dynamic imports require a literal example-module path`;
		}
		const request = { specifier: specifier.text, parent_path: this._path };
		if (this._module_catalog.module(request).length === 0) {
			return `${this._path}: dynamic imports must target an example source module`;
		}
		return "";
	}

	/** Responsibilities: _require call validation_. **/
	private require_issue(node: ts.Node): string {
		if (!this._expression_shape.is_call_expression(node)) {
			return "";
		}
		const expression = node.expression;
		if (!this._expression_shape.is_identifier(expression) || expression.text !== "require") {
			return "";
		}
		const argument = node.arguments[0];
		if (argument === undefined || !this._expression_literals.is_string_literal(argument)) {
			return `${this._path}: ${DOCUMENTATION_EXTERNAL_MODULE_ACCESS_MESSAGE}`;
		}
		if (this.local_module_name(argument.text)) {
			return "";
		}
		return `${this._path}: ${DOCUMENTATION_EXTERNAL_MODULE_ACCESS_MESSAGE}`;
	}

	/** Responsibilities: _module import policy setup_. **/
	public constructor(
		module_catalog: TypeScriptExampleModuleCatalogContract,
		path: string,
		source: ts.SourceFile,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._module_catalog = module_catalog;
		this._path = path;
		this._source = source;
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
		this._traversal = ast_adapters.compiler.traversal;
		this._expression_literals = ast_adapters.expressions.literals;
		this._expression_shape = ast_adapters.expressions.shape;
	}

	/** Responsibilities: _module access violations_. **/
	public issues(): readonly string[] {
		const issues: string[] = [];
		const visit = (node: ts.Node): void => {
			if (this._module_bindings.is_import_declaration(node)) {
				issues.push(this.import_issue(node.moduleSpecifier));
			}
			if (this._module_bindings.is_export_declaration(node)) {
				if (node.moduleSpecifier !== undefined) {
					issues.push(this.import_issue(node.moduleSpecifier));
				}
			}
			if (this._expression_shape.is_call_expression(node)) {
				if (this._module_bindings.dynamic_import_call(node)) {
					issues.push(this.dynamic_import_issue(node));
				}
			}
			issues.push(this.require_issue(node));
			this._traversal.for_each_child(node, visit);
		};
		visit(this._source);
		return issues.filter((issue) => issue.length > 0);
	}
}

export { TypeScriptModuleImportPolicy };
