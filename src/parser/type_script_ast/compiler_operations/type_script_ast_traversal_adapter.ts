import type {
	TypeScriptAstTraversalAdapterProtocol,
	TypeScriptSourceTransformAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { CallableTypeScriptAstChildVisitor } from "src/type_script_module_match_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _AST traversal_, _source transformation_. **/
export class TypeScriptAstTraversalAdapter
	implements TypeScriptAstTraversalAdapterProtocol, TypeScriptSourceTransformAdapterProtocol
{
	/** Responsibilities: _direct child visitation_. **/
	public for_each_child(parent_node: ts.Node, visit: CallableTypeScriptAstChildVisitor): void {
		ts.forEachChild(parent_node, visit);
	}

	/** Responsibilities: _syntax-tree transformation_. **/
	public visit_each_child<T extends ts.Node>(child_node: T, visitor: ts.Visitor, context: ts.TransformationContext): T {
		return ts.visitEachChild(child_node, visitor, context);
	}

	/** Responsibilities: _expression transformation_. **/
	public visit_expression(node: ts.Expression, visitor: ts.Visitor): ts.Expression {
		const visited = ts.visitNode(node, visitor, ts.isExpression);
		if (visited === undefined) {
			return node;
		}
		return visited;
	}

	/** Responsibilities: _transformation result creation_. **/
	public transformation_result(
		source: ts.SourceFile,
		transformers: readonly ts.TransformerFactory<ts.SourceFile>[],
	): ts.TransformationResult<ts.SourceFile> {
		return ts.transform(source, [...transformers]);
	}

	/** Responsibilities: _source-file printing_. **/
	public print_file(source: ts.SourceFile): string {
		return ts.createPrinter().printFile(source);
	}

	/** Responsibilities: _TypeScript module transpilation_. **/
	public transpile_module(
		module_source: string,
		module_file_name: string,
		transformers: readonly ts.TransformerFactory<ts.SourceFile>[],
	): string {
		return ts.transpileModule(module_source, {
			compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
			fileName: module_file_name,
			transformers: { after: [...transformers] },
		}).outputText;
	}
}
