import { JEST_GLOBALS_MODULE } from "src/constants";
import type { CallableVariableStatementVisit } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest test name aliases_, _Jest hook name aliases_. **/
export class TypeScriptTestFrameworkNames {
	private readonly _source_file: ts.SourceFile;
	private readonly _defaults: readonly string[];
	private readonly _names: Set<string>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _variable statement traversal_. **/
	private visit_variable_statements(visit: CallableVariableStatementVisit): void {
		const walk = (node: ts.Node): void => {
			this._typescript.member_declaration.variable_statement(node).visit(
				 (statement) => visit(statement),
				 () => undefined,
			);
			this._typescript.traversal.for_each_child(node, walk);
		};
		walk(this._source_file);
	}

	/** Responsibilities: _ES import alias collection_. **/
	private append_import_aliases(): void {
		for (const statement of this._source_file.statements) {
			this._typescript.module_import.import_declaration(statement).visit(
				 (declaration) => this.append_import_declaration(declaration),
				 () => undefined,
			);
		}
	}

	/** Responsibilities: _named Jest import aliases_. **/
	private append_import_declaration(statement: ts.ImportDeclaration): void {
		this._typescript.syntax.string_literal(statement.moduleSpecifier).visit(
			 (specifier) => {
				if (specifier.text !== JEST_GLOBALS_MODULE) {
					return;
				}
				const import_clause = statement.importClause;
				if (import_clause === undefined || import_clause.namedBindings === undefined) {
					return;
				}
				this._typescript.module_import.named_imports(import_clause.namedBindings).visit(
					 (named_imports) => this.append_named_imports(named_imports),
					 () => undefined,
				);
			},
			 () => undefined,
		);
	}

	/** Responsibilities: _Jest named import aliases_. **/
	private append_named_imports(bindings: ts.NamedImports): void {
		for (const element of bindings.elements) {
			if (this.contains(this.imported_name(element))) {
				this._names.add(element.name.text);
			}
		}
	}

	/** Responsibilities: _aliased import identity_. **/
	private imported_name(element: ts.ImportSpecifier): string {
		if (element.propertyName !== undefined) {
			return element.propertyName.text;
		}
		return element.name.text;
	}

	/** Responsibilities: _CommonJS alias collection_. **/
	private append_require_aliases(): void {
		this.visit_variable_statements((statement) => {
			for (const declaration of statement.declarationList.declarations) {
				this.append_require_declaration(declaration);
			}
		});
	}

	/** Responsibilities: _CommonJS destructuring aliases_. **/
	private append_require_declaration(require_binding: ts.VariableDeclaration): void {
		if (!this.valid_require_binding(require_binding)) {
			return;
		}
		this._typescript.declaration_structure.object_binding_pattern(require_binding.name).visit(
			 (binding_pattern) => {
				for (const element of binding_pattern.elements) {
					this.append_required_alias(element);
				}
			},
			 () => undefined,
		);
	}

	/** Responsibilities: _CommonJS imported Jest alias_. **/
	private append_required_alias(element: ts.BindingElement): void {
		const property_name = element.propertyName;
		if (property_name === undefined) {
			return;
		}
		this._typescript.syntax.identifier(element.name).visit(
			 (binding_name) => {
				this._typescript.syntax.identifier(property_name).visit(
					 (property_identifier) => {
						if (this.contains(property_identifier.text)) {
							this._names.add(binding_name.text);
						}
					},
					 () => undefined,
				);
			},
			 () => undefined,
		);
	}

	/** Responsibilities: _CommonJS Jest module validation_. **/
	private required_jest_module(call: ts.CallExpression): boolean {
		const required_module = call.arguments.at(0);
		if (required_module === undefined) {
			return false;
		}
		return this._typescript.syntax.string_literal(required_module).visit(
			(module_name) => module_name.text === JEST_GLOBALS_MODULE,
			() => false,
		);
	}

	/** Responsibilities: _CommonJS Jest import validation_. **/
	private valid_require_binding(candidate: ts.VariableDeclaration): boolean {
		const initializer = candidate.initializer;
		if (initializer === undefined) {
			return false;
		}
		return this._typescript.expression_construction.call_expression(initializer).visit(
			(call) => this._typescript.syntax.identifier(call.expression).visit(
				(callee) => callee.text === "require" && this.required_jest_module(call),
				() => false,
			),
			() => false,
		);
	}

	/** Responsibilities: _local alias propagation pass_. **/
	private append_alias_pass(): boolean {
		let changed = false;
		this.visit_variable_statements((statement) => {
			for (const declaration of statement.declarationList.declarations) {
				if (!this.local_alias(declaration)) {
					continue;
				}
				this._typescript.syntax.identifier(declaration.name).visit(
					 (name) => {
						this._names.add(name.text);
						changed = true;
					},
					 () => undefined,
				);
			}
		});
		return changed;
	}

	/** Responsibilities: _local alias identity_. **/
	private local_alias(declaration: ts.VariableDeclaration): boolean {
		const initializer = declaration.initializer;
		if (initializer === undefined) {
			return false;
		}
		return this._typescript.syntax.identifier(declaration.name).visit(
			 (name) =>
				this._typescript.syntax.identifier(initializer).visit(
					 (initializer) => !this._names.has(name.text) && this._names.has(initializer.text),
					 () => false,
				),
			 () => false,
		);
	}

	/** Responsibilities: _source file binding_. **/
	public constructor(
		source_file: ts.SourceFile,
		defaults: readonly string[],
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._source_file = source_file;
		this._defaults = defaults;
		this._names = new Set(defaults);
		this._typescript = typescript;
	}

	/** Responsibilities: _framework alias lookup_. **/
	public names(): ReadonlySet<string> {
		this.append_import_aliases();
		this.append_require_aliases();
		let aliases_added = true;
		while (aliases_added) {
			aliases_added = this.append_alias_pass();
		}
		return this._names;
	}

	/** Responsibilities: _framework name membership_. **/
	public contains(name: string): boolean {
		for (const default_name of this._defaults) {
			if (default_name === name) {
				return true;
			}
		}
		return false;
	}
}
