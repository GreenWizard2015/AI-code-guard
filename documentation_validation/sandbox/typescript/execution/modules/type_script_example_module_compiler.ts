import type {
	DocumentationExampleSourceFile,
} from "documentation_validation/types";
import type { TypeScriptExampleModuleRequestContext } from "documentation_validation/sandbox/typescript/execution/modules/types";
import { TYPESCRIPT_CACHE_OWNER } from "src/constants";
import type ts from "typescript";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCompilerDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";

/** Responsibilities: _documentation test syntax adaptation_, _virtual module transpilation_. **/
class TypeScriptExampleModuleCompiler {
	private readonly _matcher_names: ReadonlyMap<string, string>;
	private readonly _compiler_adapters: TypeScriptAstCompilerDependencies;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _expectation call identification_. **/
	private expectation_call(expression: ts.Expression): boolean {
		if (!this._expression_shape.is_call_expression(expression)) {
			return false;
		}
		if (!this._expression_shape.is_identifier(expression.expression)) {
			return false;
		}
		return expression.expression.text === "expect";
	}

	/** Responsibilities: _Jest API member adaptation_. **/
	private api_member(receiver: ts.Expression, member: string): string {
		if (
			member === "spyOn" &&
			this._expression_shape.is_identifier(receiver) &&
			receiver.text === "jest"
		) {
			return "spy_on";
		}
		if (this.expectation_call(receiver)) {
			const replacement = this._matcher_names.get(member);
			if (replacement !== undefined) {
				return replacement;
			}
		}
		return "";
	}

	/** Responsibilities: _documentation test syntax adaptation_. **/
	private test_source_transformer(): ts.TransformerFactory<ts.SourceFile> {
		return (context) => {
			const visit: ts.Visitor = (node) => {
				if (this._expression_shape.is_property_access(node)) {
					const replacement = this.api_member(node.expression, node.name.text);
					if (replacement.length > 0) {
						return this._compiler_adapters.factories.update_property_access(node, replacement);
					}
				}
				return this._compiler_adapters.traversal.visit_each_child(node, visit, context);
			};
			return (root) => this._compiler_adapters.traversal.visit_each_child(root, visit, context);
		};
	}

	/** Responsibilities: _test source formatting_. **/
	private print_test_source(source: ts.SourceFile): string {
		const transformed = this._compiler_adapters.source_transforms.transformation_result(
			source,
			[this.test_source_transformer()],
		);
		let output = source.text;
		try {
			for (const transformed_source of transformed.transformed) {
				output = this._compiler_adapters.source_transforms.print_file(transformed_source);
			}
		} finally {
			transformed.dispose();
		}
		return output;
	}

	/** Responsibilities: _virtual module request construction_. **/
	private module_request(
		specifier: ts.Expression,
		visit: ts.Visitor,
		request_context: TypeScriptExampleModuleRequestContext,
	): ts.ObjectLiteralExpression {
		const transformed_specifier = this._compiler_adapters.traversal.visit_expression(specifier, visit);
		const request_specifier = transformed_specifier ?? specifier;
		const parent_path_literal = this._compiler_adapters.factories.string_literal(request_context.parent_path);
		const properties = [
			this._compiler_adapters.factories.property_assignment("specifier", request_specifier),
			this._compiler_adapters.factories.property_assignment("parent_path", parent_path_literal),
		];
		return this._compiler_adapters.factories.object_literal(properties);
	}

	/** Responsibilities: _virtual module record access_. **/
	private module_exports(request: ts.ObjectLiteralExpression): ts.Expression {
		const module_record = this._compiler_adapters.factories.call_expression(
			this._compiler_adapters.factories.property_access_expression(
				this._compiler_adapters.factories.identifier("require"),
				"module_record",
			),
			[request],
		);
		return this._compiler_adapters.factories.property_access_expression(module_record, "exports");
	}

	/** Responsibilities: _nested require argument transformation_. **/
	private exported_module_call(
		node: ts.CallExpression,
		visit: ts.Visitor,
		request_context: TypeScriptExampleModuleRequestContext,
	): ts.Expression {
		for (const specifier of node.arguments) {
			return this.module_exports(this.module_request(specifier, visit, request_context));
		}
		return node;
	}

	/** Responsibilities: _require call classification_. **/
	private module_require_call(node: ts.CallExpression): boolean {
		if (!this._expression_shape.is_identifier(node.expression)) {
			return false;
		}
		return node.expression.text === "require";
	}

	/** Responsibilities: _virtual module require transformation_. **/
	private module_require_transformer(
		parent_path: string,
	): ts.TransformerFactory<ts.SourceFile> {
		const request_context: TypeScriptExampleModuleRequestContext = { parent_path };
		return (context) => {
			const visit: ts.Visitor = (node) => {
				if (this._expression_shape.is_call_expression(node)) {
					if (this.module_require_call(node)) {
						return this.exported_module_call(node, visit, request_context);
					}
				}
				return this._compiler_adapters.traversal.visit_each_child(node, visit, context);
			};
			return (root) => this._compiler_adapters.traversal.visit_each_child(root, visit, context);
		};
	}

	/** Responsibilities: _compiler matcher configuration_. **/
	public constructor(matcher_names: ReadonlyMap<string, string>, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._matcher_names = matcher_names;
		this._compiler_adapters = ast_adapters.compiler;
		this._expression_shape = ast_adapters.expressions.shape;
	}

	/** Responsibilities: _documentation test source adaptation_. **/
	public adapted_test_source(source_file: DocumentationExampleSourceFile): string {
		const path_segments = source_file.path.replaceAll("\\", "/").split("/");
		if (!path_segments.includes("tests")) {
			return source_file.text;
		}
		const source = this._compiler_adapters.source_files.source_file(
			source_file.path,
			source_file.text,
			true,
			TYPESCRIPT_CACHE_OWNER,
		);
		return this.print_test_source(source);
	}

	/** Responsibilities: _module transpilation_. **/
	public emitted_source(source_file: DocumentationExampleSourceFile): string {
		const adapted_text = this.adapted_test_source(source_file);
		const emitted = this._compiler_adapters.source_transforms.transpile_module(
			adapted_text,
			source_file.path,
			[this.module_require_transformer(source_file.path)],
		);
		return emitted.replace(/^#![^\r\n]*(?:\r?\n|$)/u, "");
	}
}

export { TypeScriptExampleModuleCompiler };
