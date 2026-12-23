import type {
	CompositePathResolution,
	WorkerEntryPathRequest,
	WorkerUrlPathAlternatives,
	WorkerUrlPathsContract,
} from "src/core/project-source/types";
import { WorkerUrlSelectorPaths } from "src/core/project-source/worker_url_selector_paths";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _Worker URL paths_, _static path alternatives_. **/
export class WorkerUrlPaths implements WorkerUrlPathsContract {
	private readonly _alternatives_by_expression: WorkerUrlPathAlternatives;
	private readonly _selector_paths: WorkerUrlSelectorPaths;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _static path alternative lookup_. **/
	private cached_paths(candidate: ts.Expression): readonly string[] {
		const cached = this._alternatives_by_expression.get(candidate);
		if (cached !== undefined) {
			return cached;
		}
		const paths = this.calculate_paths(candidate);
		this._alternatives_by_expression.set(candidate, paths);
		return paths;
	}

	/** Responsibilities: _Worker URL argument lookup_. **/
	private url_argument(url_construction: ts.Expression): ts.Expression {
		return this._typescript.expression_construction.new_expression(url_construction).visit(
			(new_expression) => this.url_constructor_argument(new_expression),
			() => url_construction,
		);
	}

	/** Responsibilities: _URL constructor argument lookup_. **/
	private url_constructor_argument(url_construction: ts.NewExpression): ts.Expression {
		return this._typescript.syntax.identifier(url_construction.expression).visit(
			(constructor_name) => {
				if (constructor_name.text !== "URL") {
					return url_construction;
				}
				const arguments_list = url_construction.arguments;
				if (arguments_list === undefined) {
					return url_construction;
				}
				const first_argument = arguments_list.at(0);
				if (first_argument === undefined) {
					return url_construction;
				}
				return first_argument;
			},
			() => url_construction,
		);
	}

	/** Responsibilities: _conditional Worker URL paths_. **/
	private conditional_paths(expression: ts.ConditionalExpression): readonly string[] {
		const when_true = this.cached_paths(expression.whenTrue);
		const when_false = this.cached_paths(expression.whenFalse);
		return [...when_true, ...when_false];
	}

	/** Responsibilities: _static path expression analysis_. **/
	private calculate_paths(candidate: ts.Expression): readonly string[] {
		const literal_paths = this.literal_paths(candidate);
		if (literal_paths.length > 0) {
			return literal_paths;
		}
		const composite_paths = this.composite_paths(candidate);
		if (composite_paths.matched) {
			return composite_paths.paths;
		}
		return [];
	}

	/** Responsibilities: _composite static path alternatives_. **/
	private composite_paths(composite_expression: ts.Expression): CompositePathResolution {
		const missing: CompositePathResolution = { matched: false, paths: [] };
		return this._typescript.expression_shape.parenthesized_expression(composite_expression).visit(
			(parenthesized) => ({ matched: true, paths: this.cached_paths(parenthesized.expression) }),
			() =>
				this._typescript.expression_construction.binary_expression(composite_expression).visit(
					(binary_expression) => ({ matched: true, paths: this.binary_paths(binary_expression) }),
					() =>
						this._typescript.syntax.template_expression(composite_expression).visit(
							(template_expression) => ({ matched: true, paths: this.template_paths(template_expression) }),
							() =>
								this._typescript.expression_construction.conditional_expression(composite_expression).visit(
									(conditional_expression) => ({
										matched: true,
										paths: this.conditional_paths(conditional_expression),
									}),
									() => missing,
								),
						),
				),
		);
	}

	/** Responsibilities: _literal path alternatives_. **/
	private literal_paths(literal_expression: ts.Expression): readonly string[] {
		const string_paths = this._typescript.syntax.string_literal_like(literal_expression).visit(
			(literal) => [literal.text],
			() => [],
		);
		if (string_paths.length > 0) {
			return string_paths;
		}
		return this._typescript.syntax.plain_template_literal(literal_expression).visit(
			(literal) => [literal.text],
			() => [],
		);
	}

	/** Responsibilities: _path concatenation alternatives_. **/
	private binary_paths(binary_expression: ts.BinaryExpression): readonly string[] {
		if (binary_expression.operatorToken.kind !== ts.SyntaxKind.PlusToken) {
			return [];
		}
		const prefixes = this.cached_paths(binary_expression.left);
		const suffixes = this.cached_paths(binary_expression.right);
		if (suffixes.length === 0) {
			return prefixes;
		}
		const paths: string[] = [];
		for (const prefix of prefixes) {
			for (const suffix of suffixes) {
				paths.push(`${prefix}${suffix}`);
			}
		}
		return paths;
	}

	/** Responsibilities: _template path alternatives_. **/
	private template_paths(template_expression: ts.TemplateExpression): readonly string[] {
		let path = template_expression.head.text;
		for (const span of template_expression.templateSpans) {
			path += span.literal.text;
		}
		return [path];
	}

	/** Responsibilities: _path cache initialization_. **/
	public constructor(dependencies: TypeScriptModuleAdapterDependencies) {
		this._alternatives_by_expression = new WeakMap();
		this._typescript = dependencies;
		this._selector_paths = new WorkerUrlSelectorPaths(dependencies, this);
	}

	/** Responsibilities: _Worker URL path alternatives_. **/
	public paths(expression: ts.Expression): readonly string[] {
		const argument = this.url_argument(expression);
		return this.cached_paths(argument);
	}

	/** Responsibilities: _Worker entry URL alternatives_. **/
	public entry_paths(request: WorkerEntryPathRequest): readonly string[] {
		const paths = this.paths(request.expression);
		if (paths.length > 0) {
			return paths;
		}
		return this._selector_paths.entry_paths(request);
	}
}
