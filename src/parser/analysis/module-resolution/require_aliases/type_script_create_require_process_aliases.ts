import { GET_BUILTIN_MODULE_NAME, GLOBAL_THIS_NAME } from "src/constants";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { MutableLoaderBindings } from "src/worker_types";
import ts from "typescript";

/** Responsibilities: _Node process imports_, _local process aliases_. **/
export class TypeScriptCreateRequireProcessAliases {
	private readonly _bindings: MutableLoaderBindings;
	private readonly _expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	private readonly _process_module = "node:process";

	/** Responsibilities: _destructured alias name_. **/
	private binding_name(element: ts.BindingElement): string {
		const property_name = element.propertyName;
		if (property_name === undefined) {
			return element.name.getText();
		}
		return property_name.getText().replaceAll(/["']/gu, "");
	}

	/** Responsibilities: _identifier process alias propagation_. **/
	private append_identifier_aliases(alias_name: string, source_name: string): void {
		if (source_name === "process" || this._bindings.process_objects.has(source_name)) {
			this._bindings.process_objects.add(alias_name);
		}
		if (source_name === GLOBAL_THIS_NAME || this._bindings.global_objects.has(source_name)) {
			this._bindings.global_objects.add(alias_name);
		}
		if (this._bindings.builtin_methods.has(source_name)) {
			this._bindings.builtin_methods.add(alias_name);
		}
	}

	/** Responsibilities: _property process alias_. **/
	private property_alias(alias_name: string, initializer: ts.Expression): void {
		if (!this._expression_adapters.shape.is_property_access(initializer)) {
			return;
		}
		const property_access = initializer;
		if (!this._expression_adapters.shape.is_identifier(property_access.expression)) {
			return;
		}
		const receiver_name = property_access.expression.text;
		const global_receiver = receiver_name === GLOBAL_THIS_NAME || this._bindings.global_objects.has(receiver_name);
		if (property_access.name.text === "process" && global_receiver) {
			this._bindings.process_objects.add(alias_name);
		}
		const process_receiver = receiver_name === "process" || this._bindings.process_objects.has(receiver_name);
		if (property_access.name.text === GET_BUILTIN_MODULE_NAME && process_receiver) {
			this._bindings.builtin_methods.add(alias_name);
		}
	}

	/** Responsibilities: _named process import aliases_. **/
	private append_process_bindings(named_bindings: ts.NamedImportBindings): void {
		if (named_bindings.kind === ts.SyntaxKind.NamespaceImport) {
			this._bindings.process_objects.add(named_bindings.name.text);
			return;
		}
		for (const element of named_bindings.elements) {
			let imported_name = element.name.text;
			const property_name = element.propertyName;
			if (property_name !== undefined) {
				imported_name = property_name.text;
			}
			if (imported_name === GET_BUILTIN_MODULE_NAME) {
				this._bindings.builtin_methods.add(element.name.text);
			}
		}
	}

	/** Responsibilities: _process alias initialization_. **/
	public constructor(bindings: MutableLoaderBindings, expression_adapters: TypeScriptAstExpressionAdapterDependencies) {
		this._bindings = bindings;
		this._expression_adapters = expression_adapters;
	}

	/** Responsibilities: _Node process import aliases_. **/
	public append_import_aliases(declaration: ts.ImportDeclaration): void {
		const module_specifier = declaration.moduleSpecifier;
		if (!this._expression_adapters.literals.is_string_literal(module_specifier)) {
			return;
		}
		if (module_specifier.text !== this._process_module) {
			return;
		}
		const clause = declaration.importClause;
		if (clause === undefined) {
			return;
		}
		if (clause.name !== undefined) {
			this._bindings.process_objects.add(clause.name.text);
		}
		if (clause.namedBindings !== undefined) {
			this.append_process_bindings(clause.namedBindings);
		}
	}

	/** Responsibilities: _local process variable aliases_. **/
	public append_variable_alias(declaration: ts.VariableDeclaration): void {
		if (declaration.name.kind !== ts.SyntaxKind.Identifier || declaration.initializer === undefined) {
			return;
		}
		const alias_name = declaration.name.text;
		const initializer = declaration.initializer;
		this.property_alias(alias_name, initializer);
		if (!this._expression_adapters.shape.is_identifier(initializer)) {
			return;
		}
		this.append_identifier_aliases(alias_name, initializer.text);
	}

	/** Responsibilities: _destructured process aliases_. **/
	public append_destructured_aliases(pattern: ts.ObjectBindingPattern, source_name: string): void {
		const process_alias = source_name === "process" || this._bindings.process_objects.has(source_name);
		const global_alias = source_name === GLOBAL_THIS_NAME || this._bindings.global_objects.has(source_name);
		if (process_alias === false && global_alias === false) {
			return;
		}
		for (const element of pattern.elements) {
			if (element.name.kind !== ts.SyntaxKind.Identifier) {
				continue;
			}
			const imported_name = this.binding_name(element);
			if (process_alias && imported_name === GET_BUILTIN_MODULE_NAME) {
				this._bindings.builtin_methods.add(element.name.text);
			}
			if (global_alias && imported_name === "process") {
				this._bindings.process_objects.add(element.name.text);
			}
		}
	}
}
