import { NODE_MODULE_CONTRACT } from "src/constants";
import { TypeScriptCreateRequireProcessAliases } from "src/parser/analysis/module-resolution/require_aliases/type_script_create_require_process_aliases";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type { MutableLoaderBindings } from "src/worker_types";
import ts from "typescript";

/** Responsibilities: _createRequire factory bindings_, _module namespace aliases_. **/
export class TypeScriptCreateRequireFactoryAliases {
	private readonly _source_file: ts.SourceFile;
	private readonly _bindings: MutableLoaderBindings;
	private readonly _process_aliases: TypeScriptCreateRequireProcessAliases;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;

	/** Responsibilities: _named factory binding collection_. **/
	private append_named_bindings(named_bindings: ts.NamedImportBindings): void {
		if (named_bindings.kind === ts.SyntaxKind.NamespaceImport) {
			this._bindings.namespaces.add(named_bindings.name.text);
			return;
		}
		for (const element of named_bindings.elements) {
			let imported_name = element.name.text;
			const property_name = element.propertyName;
			if (property_name !== undefined) {
				imported_name = property_name.text;
			}
			if (imported_name === NODE_MODULE_CONTRACT.create_require) {
				this._bindings.factories.add(element.name.text);
			}
		}
	}

	/** Responsibilities: _module import alias collection_. **/
	private append_module_clause(clause: ts.ImportClause): void {
		if (clause.name !== undefined) {
			this._bindings.namespaces.add(clause.name.text);
		}
		if (clause.namedBindings !== undefined) {
			this.append_named_bindings(clause.namedBindings);
		}
	}

	/** Responsibilities: _module import alias collection_. **/
	private append_import_bindings(declaration: ts.ImportDeclaration): void {
		this._process_aliases.append_import_aliases(declaration);
		const module_specifier = declaration.moduleSpecifier;
		if (!this._expression_literals.is_string_literal(module_specifier)) {
			return;
		}
		if (module_specifier.text !== NODE_MODULE_CONTRACT.specifier) {
			return;
		}
		const clause = declaration.importClause;
		if (clause !== undefined) {
			this.append_module_clause(clause);
		}
	}

	/** Responsibilities: _factory alias tree traversal_. **/
	private factory_binding_traversal(syntax_node: ts.Node): void {
		if (this._module_bindings.is_import_declaration(syntax_node)) {
			this.append_import_bindings(syntax_node);
		}
		if (this._member_declarations.is_variable_declaration(syntax_node)) {
			this.append_namespace_alias(syntax_node);
			this.append_variable_alias(syntax_node);
		}
		syntax_node.forEachChild((child) => this.factory_binding_traversal(child));
	}

	/** Responsibilities: _local loader alias bindings_. **/
	private append_variable_alias(variable: ts.VariableDeclaration): void {
		this._process_aliases.append_variable_alias(variable);
		const initializer = variable.initializer;
		if (initializer === undefined) {
			return;
		}
		if (variable.name.kind !== ts.SyntaxKind.Identifier) {
			return;
		}
		if (!this._expression_shape.is_identifier(initializer)) {
			return;
		}
		this.append_factory_alias(variable.name.text, initializer.text);
	}

	/** Responsibilities: _factory alias propagation_. **/
	private append_factory_alias(alias_name: string, source_name: string): void {
		if (this._bindings.factories.has(source_name)) {
			this._bindings.factories.add(alias_name);
		}
		if (this._bindings.namespaces.has(source_name)) {
			this._bindings.namespaces.add(alias_name);
		}
		if (source_name === "require" || this._bindings.requires.has(source_name)) {
			this._bindings.requires.add(alias_name);
		}
	}

	/** Responsibilities: _namespace destructured factory aliases_. **/
	private append_namespace_alias(declaration: ts.VariableDeclaration): void {
		if (declaration.name.kind !== ts.SyntaxKind.ObjectBindingPattern) {
			return;
		}
		const initializer = declaration.initializer;
		if (initializer === undefined || !this._expression_shape.is_identifier(initializer)) {
			return;
		}
		const source_name = initializer.text;
		if (this._bindings.namespaces.has(source_name)) {
			this.append_binding_aliases(declaration.name);
		}
		this._process_aliases.append_destructured_aliases(declaration.name, source_name);
	}

	/** Responsibilities: _destructured createRequire factory aliases_. **/
	private append_binding_aliases(pattern: ts.ObjectBindingPattern): void {
		for (const element of pattern.elements) {
			if (element.name.kind !== ts.SyntaxKind.Identifier) {
				continue;
			}
			let imported_name = element.name.text;
			const property_name = element.propertyName;
			if (property_name !== undefined) {
				imported_name = property_name.getText().replaceAll(/["']/gu, "");
			}
			if (imported_name === NODE_MODULE_CONTRACT.create_require) {
				this._bindings.factories.add(element.name.text);
			}
		}
	}

	/** Responsibilities: _factory binding resolution_. **/
	private resolve(): void {
		let previous_binding_count = -1;
		let binding_count = 0;
		while (previous_binding_count !== binding_count) {
			previous_binding_count = binding_count;
			this.factory_binding_traversal(this._source_file);
			binding_count =
				this._bindings.factories.size +
				this._bindings.namespaces.size +
				this._bindings.requires.size +
				this._bindings.builtin_methods.size +
				this._bindings.process_objects.size +
				this._bindings.global_objects.size;
		}
	}

	/** Responsibilities: _binding value accumulation_. **/
	private append_values<Value>(target: Set<Value>, source: ReadonlySet<Value>): void {
		for (const value of source) {
			target.add(value);
		}
	}

	/** Responsibilities: _factory resolver initialization_. **/
	public constructor(source_file: ts.SourceFile, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._source_file = source_file;
		this._expression_literals = ast_adapters.expressions.literals;
		this._expression_shape = ast_adapters.expressions.shape;
		this._member_declarations = ast_adapters.declarations.members;
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
		this._bindings = {
			factories: new Set<string>(),
			namespaces: new Set<string>(),
			requires: new Set<string>(),
			builtin_methods: new Set<string>(),
			process_objects: new Set<string>(),
			global_objects: new Set<string>(),
		};
		this._process_aliases = new TypeScriptCreateRequireProcessAliases(this._bindings, ast_adapters.expressions);
	}

	/** Responsibilities: _all loader binding categories_. **/
	public bindings(): MutableLoaderBindings {
		const bindings: MutableLoaderBindings = {
			factories: new Set<string>(),
			namespaces: new Set<string>(),
			requires: new Set<string>(),
			builtin_methods: new Set<string>(),
			process_objects: new Set<string>(),
			global_objects: new Set<string>(),
		};
		this.append_to(bindings);
		return bindings;
	}

	/** Responsibilities: _loader binding accumulation_. **/
	public append_to(bindings: MutableLoaderBindings): void {
		this.resolve();
		this.append_values(bindings.factories, this._bindings.factories);
		this.append_values(bindings.namespaces, this._bindings.namespaces);
		this.append_values(bindings.requires, this._bindings.requires);
		this.append_values(bindings.builtin_methods, this._bindings.builtin_methods);
		this.append_values(bindings.process_objects, this._bindings.process_objects);
		this.append_values(bindings.global_objects, this._bindings.global_objects);
	}
}
