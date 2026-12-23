import type {
	FactoryMethodCandidate,
	FactoryMethodLookup,
	FactoryReturnQuery,
	ImportedHelperFactoryInstanceRequest,
	ImportedHelperProcessSource,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_usage_types";
import type { ProcessAnalysisResultContract } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import { FoundCallbackValue as FoundProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import { FoundCallbackValue as MissingProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _factory source lookup_, _instance behavior_. **/
export class ImportedFactoryAnalysis {
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _factory class declaration lookup_. **/
	private factory_class(
		source: ts.SourceFile,
		exported_name: string,
	): ProcessAnalysisResultContract<ts.ClassDeclaration> {
		for (const statement of source.statements) {
			const result = this._typescript.declaration_structure.class_declaration(statement).visit(
				(declaration) => {
					if (this.class_matches_export(declaration, exported_name)) {
						return new FoundProcessAnalysisResult(declaration);
					}
					return new MissingProcessAnalysisResult();
				},
				() => new MissingProcessAnalysisResult(),
			);
			const has_match = result.visit(
				() => false,
				() => true,
			);
			if (has_match) {
				return result;
			}
		}
		return new MissingProcessAnalysisResult();
	}

	/** Responsibilities: _factory class export match_. **/
	private class_matches_export(statement: ts.ClassDeclaration, exported_name: string): boolean {
		if (exported_name === "default") {
			const modifiers = statement.modifiers;
			if (modifiers === undefined) {
				return false;
			}
			return modifiers.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword);
		}
		const class_name = statement.name;
		if (class_name === undefined) {
			return false;
		}
		return class_name.text === exported_name;
	}

	/** Responsibilities: _factory method static classification_. **/
	private factory_static(member: ts.MethodDeclaration): boolean {
		const modifiers = member.modifiers;
		if (modifiers === undefined) {
			return false;
		}
		return modifiers.some((modifier) => modifier.kind === ts.SyntaxKind.StaticKeyword);
	}

	/** Responsibilities: _factory method candidate selection_. **/
	private matching_factory_method(
		member: ts.ClassElement,
		candidate: FactoryMethodCandidate,
	): ProcessAnalysisResultContract<ts.MethodDeclaration> {
		return this._typescript.callable_declaration.method_declaration(member).visit(
			(method) =>
				this._typescript.syntax.identifier(method.name).visit(
					(name) => {
						if (name.text !== candidate.factory_name) {
							return new MissingProcessAnalysisResult();
						}
						if (this.factory_static(method) !== candidate.static_factory) {
							return new MissingProcessAnalysisResult();
						}
						return new FoundProcessAnalysisResult(method);
					},
					() => new MissingProcessAnalysisResult(),
				),
			() => new MissingProcessAnalysisResult(),
		);
	}

	/** Responsibilities: _factory method selection_. **/
	private factory_method(query: FactoryMethodLookup): ProcessAnalysisResultContract<ts.MethodDeclaration> {
		const candidate: FactoryMethodCandidate = {
			factory_name: query.factory_name,
			static_factory: query.static_factory,
		};
		for (const member of query.declaration.members) {
			const factory_method = this.matching_factory_method(member, candidate);
			const has_match = factory_method.visit(
				() => false,
				() => true,
			);
			if (has_match) {
				return factory_method;
			}
		}
		return new MissingProcessAnalysisResult();
	}

	/** Responsibilities: _class instance return syntax_. **/
	private return_class_instance(statement: ts.ReturnStatement, expected_type_name: string): boolean {
		const expression = statement.expression;
		if (expression === undefined) {
			return false;
		}
		return this._typescript.expression_construction.new_expression(expression).visit(
			(new_expression) =>
				this._typescript.syntax.identifier(new_expression.expression).visit(
					(identifier) => identifier.text === expected_type_name,
					() => false,
				),
			() => false,
		);
	}

	/** Responsibilities: _class return search_. **/
	private contains_class_return(candidate_node: ts.Node, root_body: ts.Block, factory_type_name: string): boolean {
		if (candidate_node !== root_body) {
			const nested_callable = this._typescript.callable_declaration.function_like(candidate_node).visit(
				() => true,
				() => false,
			);
			if (nested_callable) {
				return false;
			}
		}
		const matches_return = this._typescript.statement.return_statement(candidate_node).visit(
			(statement) => this.return_class_instance(statement, factory_type_name),
			() => false,
		);
		if (matches_return) {
			return true;
		}
		return this.child_returns_class(candidate_node, root_body, factory_type_name);
	}

	/** Responsibilities: _child class return search_. **/
	private child_returns_class(parent_node: ts.Node, factory_body: ts.Block, nested_type_name: string): boolean {
		let found = false;
		this._typescript.traversal.for_each_child(parent_node, (child) => {
			if (found) {
				return;
			}
			found = this.contains_class_return(child, factory_body, nested_type_name);
		});
		return found;
	}

	/** Responsibilities: _factory instance return search_. **/
	private returns_instance(query: FactoryReturnQuery): boolean {
		const body = query.factory.body;
		if (body === undefined) {
			return false;
		}
		return this.contains_class_return(body, body, query.class_name);
	}

	/** Responsibilities: _factory instance analysis initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._typescript = typescript;
	}

	/** Responsibilities: _class factory instance result_. **/
	public factory_makes_instance(query: FactoryMethodLookup): boolean {
		const class_name = query.declaration.name;
		if (class_name === undefined) {
			return false;
		}
		return this.factory_method(query).visit(
			() => false,
			(factory) => this.returns_instance({ factory, class_name: class_name.text }),
		);
	}

	/** Responsibilities: _factory instance behavior_. **/
	public source(
		request: ImportedHelperFactoryInstanceRequest,
	): ProcessAnalysisResultContract<ImportedHelperProcessSource> {
		if (request.imported.exported_name === "*") {
			return new MissingProcessAnalysisResult();
		}
		const class_result = this.factory_class(request.imported.source, request.imported.exported_name);
		return class_result.visit(
			() => new MissingProcessAnalysisResult(),
			(declaration) => {
				const makes_instance = this.factory_makes_instance({
					declaration,
					factory_name: request.factory_call.name.text,
					static_factory: request.static_factory,
				});
				if (makes_instance) {
					return new FoundProcessAnalysisResult(request.imported);
				}
				return new MissingProcessAnalysisResult();
			},
		);
	}
}
