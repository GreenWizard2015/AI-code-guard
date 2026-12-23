import { NODE_MODULE_CONTRACT } from "src/constants";
import type { TypeScriptCreateRequireLoaderAliasIndexContract } from "src/parser/analysis/module-resolution/protocols";
import type {
	LoaderNameQuery,
	LoaderNameTraversal,
	LoaderNamesBySource,
} from "src/parser/analysis/module-resolution/types";
import type { TypeScriptCreateRequireLoaderAliasIndexOptions } from "src/parser/analysis/module-resolution/types";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { FactoryCreatedLoaderQuery } from "src/type_script_create_require_import_collector_types";
import type { LoaderBindings } from "src/worker_types";
import type ts from "typescript";

/** Responsibilities: _createRequire loader alias inventory_, _source-scoped name cache_. **/
export class TypeScriptCreateRequireLoaderAliasIndex implements TypeScriptCreateRequireLoaderAliasIndexContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _bindings: LoaderBindings;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _declaration_members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _loader_names: LoaderNamesBySource;

	/** Responsibilities: _factory-created loader_. **/
	private factory_created_loader(query: FactoryCreatedLoaderQuery): boolean {
		if (!this._expression_shape.is_call_expression(query.initializer)) {
			return false;
		}
		return this.factory_loader(query.initializer.expression);
	}

	/** Responsibilities: _loader alias detection_. **/
	private aliases_loader(initializer: ts.Expression, names: ReadonlySet<string>): boolean {
		if (!this._expression_shape.is_identifier(initializer)) {
			return false;
		}
		return names.has(initializer.text);
	}

	/** Responsibilities: _local loader alias binding_. **/
	private local_loader_alias(query: LoaderNameTraversal): void {
		if (!this._declaration_members.is_variable_declaration(query.syntax_node)) {
			return;
		}
		const declaration = query.syntax_node;
		if (!this._expression_shape.is_identifier(declaration.name)) {
			return;
		}
		if (declaration.initializer === undefined) {
			return;
		}
		const factory_created = this.factory_created_loader({
			initializer: declaration.initializer,
			bindings: query.bindings,
		});
		const aliases_loader = this.aliases_loader(declaration.initializer, query.names);
		if (factory_created || aliases_loader) {
			query.names.add(declaration.name.text);
		}
	}

	/** Responsibilities: _local loader alias traversal_. **/
	private local_loader_aliases(query: LoaderNameTraversal): void {
		this.local_loader_alias(query);
		query.syntax_node.forEachChild((child) =>
			this.local_loader_aliases({ syntax_node: child, bindings: query.bindings, names: query.names }),
		);
	}

	/** Responsibilities: _loader name inventory_. **/
	private collect_loader_names(query: LoaderNameQuery): ReadonlySet<string> {
		const names = new Set<string>();
		let previous_size = -1;
		while (previous_size !== names.size) {
			previous_size = names.size;
			this.local_loader_aliases({ syntax_node: query.source_file, bindings: query.bindings, names });
		}
		return names;
	}

	/** Responsibilities: _loader alias index initialization_. **/
	public constructor(options: TypeScriptCreateRequireLoaderAliasIndexOptions) {
		this._source_file = options.source_file;
		this._bindings = options.bindings;
		this._expression_shape = options.ast_adapters.expressions.shape;
		this._declaration_members = options.ast_adapters.declarations.members;
		this._loader_names = new WeakMap();
	}

	/** Responsibilities: _createRequire factory classification_. **/
	public factory_loader(expression: ts.Expression): boolean {
		if (this._expression_shape.is_identifier(expression)) {
			return this._bindings.factories.has(expression.text);
		}
		if (!this._expression_shape.is_property_access(expression)) {
			return false;
		}
		const property_access = expression;
		if (!this._expression_shape.is_identifier(property_access.expression)) {
			return false;
		}
		if (!this._bindings.namespaces.has(property_access.expression.text)) {
			return false;
		}
		return property_access.name.text === NODE_MODULE_CONTRACT.create_require;
	}

	/** Responsibilities: _cached loader alias names_. **/
	public names(): ReadonlySet<string> {
		const cached = this._loader_names.get(this._source_file);
		if (cached !== undefined) {
			return cached;
		}
		const names = this.collect_loader_names({ source_file: this._source_file, bindings: this._bindings });
		this._loader_names.set(this._source_file, names);
		return names;
	}
}
