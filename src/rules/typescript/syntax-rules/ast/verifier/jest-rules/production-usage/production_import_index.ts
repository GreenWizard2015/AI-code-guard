import { ProductionModuleImportCollector } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/production-usage/production_module_import_collector";
import type {
	JestProductionImportAstAdapters,
	ProductionImportIndexContract,
	ProductionImportIndexOptions,
} from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/production-usage/types";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import {
	ResolvedTypeScriptDeclarationKind,
	type TypeScriptModuleResolverContract,
} from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _production imports_, _TestFixture imports_. **/
export class ProductionImportIndex implements ProductionImportIndexContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _resolver: TypeScriptModuleResolverContract;
	private readonly _names: Set<string>;
	private readonly _namespaces: Map<string, string>;
	private readonly _test_fixture_names: Set<string>;
	private readonly _binding_collector: ProductionModuleImportCollector;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;

	/** Responsibilities: _namespace production symbol lookup_. **/
	private namespace_symbol(module_path: string, exported_name: string): boolean {
		const resolved = this._resolver.resolve({ file: module_path, name: exported_name });
		const kind = this._resolver.symbol_kind(resolved);
		return kind === ResolvedTypeScriptDeclarationKind.Class || kind === ResolvedTypeScriptDeclarationKind.Function;
	}

	/** Responsibilities: _namespace property receiver lookup_. **/
	private namespace_property(expression: ts.PropertyAccessExpression): boolean {
		if (!this._expression_shape.is_identifier(expression.expression)) {
			return false;
		}
		const module_path = this._namespaces.get(expression.expression.text);
		return module_path !== undefined && this.namespace_symbol(module_path, expression.name.text);
	}

	/** Responsibilities: _namespace element receiver lookup_. **/
	private namespace_element(expression: ts.ElementAccessExpression): boolean {
		if (!this._expression_literals.is_string_literal(expression.argumentExpression)) {
			return false;
		}
		const module_path = this._namespaces.get(expression.expression.getText(this._source_file));
		return module_path !== undefined && this.namespace_symbol(module_path, expression.argumentExpression.text);
	}

	/** Responsibilities: _namespace receiver access traversal_. **/
	private namespace_access_base(access_candidate: ts.Expression): ts.Expression {
		if (this._expression_shape.is_property_access(access_candidate)) {
			return access_candidate.expression;
		}
		if (this._expression_shape.is_element_access(access_candidate)) {
			return access_candidate.expression;
		}
		return access_candidate;
	}

	/** Responsibilities: _production import index initialization_. **/
	public constructor(options: ProductionImportIndexOptions, ast_adapters: JestProductionImportAstAdapters) {
		this._source_file = options.source_file;
		this._resolver = options.resolver;
		this._names = new Set();
		this._namespaces = new Map();
		this._test_fixture_names = new Set();
		this._binding_collector = new ProductionModuleImportCollector(
			options,
			ast_adapters,
			this._names,
			this._namespaces,
			this._test_fixture_names,
		);
		this._expression_shape = ast_adapters.expressions.shape;
		this._expression_literals = ast_adapters.expressions.literals;
	}

	/** Responsibilities: _production import indexing_. **/
	public collect(): ReadonlySet<string> {
		for (const statement of this._source_file.statements) {
			this._binding_collector.append_import(statement);
		}
		return this._names;
	}

	/** Responsibilities: _TestFixture import name access_. **/
	public fixture_import_names(): ReadonlySet<string> {
		return this._test_fixture_names;
	}

	/** Responsibilities: _namespace production call lookup_. **/
	public namespace_receiver(expression: ts.Expression): boolean {
		let current = expression;
		while (true) {
			if (this._expression_shape.is_property_access(current) && this.namespace_property(current)) {
				return true;
			}
			if (this._expression_shape.is_element_access(current) && this.namespace_element(current)) {
				return true;
			}
			const receiver = this.namespace_access_base(current);
			if (receiver === current) {
				return false;
			}
			current = receiver;
		}
	}

	/** Responsibilities: _imported production call lookup_. **/
	public imported_receiver(expression: ts.Expression): boolean {
		let current = expression;
		while (true) {
			if (this._expression_shape.is_property_access(current)) {
				current = current.expression;
				continue;
			}
			if (this._expression_shape.is_element_access(current)) {
				current = current.expression;
				continue;
			}
			return this._expression_shape.is_identifier(current) && this._names.has(current.text);
		}
	}
}
