import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstTraversalAdapterProtocol,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _import path extraction_, _dynamic specifier recognition_. **/
export class TypeScriptImportSpecifierCollector {
	private readonly _source_file: ts.SourceFile;
	private readonly _include_commonjs_imports: boolean;
	private readonly _require_aliases: ReadonlySet<string>;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _expression_shapes: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _literal module specifier_. **/
	private literal_specifier(node: ts.Expression): string {
		if (!this._expression_literals.is_string_literal(node)) {
			return "";
		}
		return node.text;
	}

	/** Responsibilities: _first literal module argument_. **/
	private literal_argument(arguments_list: readonly ts.Expression[]): string {
		for (const argument of arguments_list) {
			return this.literal_specifier(argument);
		}
		return "";
	}

	/** Responsibilities: _import equals specifier_. **/
	private import_equals_specifier(node: ts.ImportEqualsDeclaration): string {
		const module_reference = node.moduleReference;
		if (!this._module_bindings.external_module_reference(module_reference)) {
			return "";
		}
		return this._typescript.module_import.external_module_reference(module_reference).visit(
			(external_reference) => {
				const expression = external_reference.expression;
				if (expression === undefined) {
					return "";
				}
				return this.literal_specifier(expression);
			},
			() => "",
		);
	}

	/** Responsibilities: _call import specifier_. **/
	private call_specifier(node: ts.CallExpression): string {
		if (this._typescript.binding_analysis.dynamic_import_call(node)) {
			return this.literal_argument(node.arguments);
		}
		if (!this._include_commonjs_imports) {
			return "";
		}
		return this.require_specifier(node.expression, node.arguments);
	}

	/** Responsibilities: _CommonJS module specifier_. **/
	private require_specifier(expression: ts.Expression, require_arguments: readonly ts.Expression[]): string {
		if (!this._expression_shapes.is_identifier(expression)) {
			return "";
		}
		if (expression.text !== "require" && !this._require_aliases.has(expression.text)) {
			return "";
		}
		return this.literal_argument(require_arguments);
	}

	/** Responsibilities: _recursive import collection_. **/
	private append(imports: string[], candidate_node: ts.Node): void {
		const specifier = this.specifier(candidate_node);
		if (specifier.length > 0) {
			imports.push(specifier);
		}
		this._traversal.for_each_child(candidate_node, (child) => this.append(imports, child));
	}

	/** Responsibilities: _declared module specifier_. **/
	private declared_specifier(declaration_node: ts.Node): string {
		if (this._module_bindings.is_import_declaration(declaration_node)) {
			return this.literal_specifier(declaration_node.moduleSpecifier);
		}
		if (this._module_bindings.is_export_declaration(declaration_node)) {
			const module_specifier = declaration_node.moduleSpecifier;
			if (module_specifier !== undefined) {
				return this.literal_specifier(module_specifier);
			}
		}
		return "";
	}

	/** Responsibilities: _source file initialization_. **/
	public constructor(
		source_file: ts.SourceFile,
		require_aliases: ReadonlySet<string>,
		ast_adapters: TypeScriptAstAdapterDependencies,
		include_commonjs_imports = false,
	) {
		this._source_file = source_file;
		this._include_commonjs_imports = include_commonjs_imports;
		this._require_aliases = require_aliases;
		this._expression_literals = ast_adapters.expressions.literals;
		this._expression_shapes = ast_adapters.expressions.shape;
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
		this._traversal = ast_adapters.compiler.traversal;
		this._typescript = ast_adapters.typescript;
	}

	/** Responsibilities: _node module specifier_. **/
	public specifier(syntax_node: ts.Node): string {
		const declared_specifier = this.declared_specifier(syntax_node);
		if (declared_specifier.length > 0) {
			return declared_specifier;
		}
		const import_equals_specifier = this._typescript.module_import.import_equals_declaration(syntax_node).visit(
			(declaration) => this.import_equals_specifier(declaration),
			() => undefined,
		);
		if (import_equals_specifier !== undefined) {
			return import_equals_specifier;
		}
		if (this._expression_shapes.is_call_expression(syntax_node)) {
			return this.call_specifier(syntax_node);
		}
		return "";
	}

	/** Responsibilities: _source module specifiers_. **/
	public collect(): string[] {
		const imports: string[] = [];
		this.append(imports, this._source_file);
		return imports;
	}
}
