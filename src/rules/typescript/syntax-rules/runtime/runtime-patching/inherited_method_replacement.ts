import type { SourceFileResolverContract } from "src/core/project-source/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { ResolvedTypeScriptDeclarationKind } from "src/type_script_module_protocols";
import type { TypeScriptModuleSymbolReference } from "src/type_script_module_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import ts from "typescript";

/** Responsibilities: _imported base class state_, _override classification_. **/
export class InheritedMethodReplacement {
	private readonly _declaration: ts.ClassLikeDeclaration;
	private readonly _module_resolver: TypeScriptModuleExportsContract;
	private readonly _source_resolver: SourceFileResolverContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _imported_class_names: Set<string>;
	private readonly _namespace_imports: Map<string, string>;

	/** Responsibilities: _project class import resolution_. **/
	private project_class(reference: TypeScriptModuleSymbolReference): boolean {
		if (reference.file.length === 0) {
			return false;
		}
		const resolved = this._module_resolver.resolve(reference);
		if (resolved.file.length === 0 || !this._source_resolver.contains_source_file(resolved.file)) {
			return false;
		}
		return this._module_resolver.symbol_kind(resolved) === ResolvedTypeScriptDeclarationKind.Class;
	}

	/** Responsibilities: _imported base class matching_. **/
	private imported_class(expression: ts.Expression): boolean {
		return this._typescript.syntax.identifier(expression).visit(
			(identifier) => this._imported_class_names.has(identifier.text),
			() =>
				this._typescript.expression_shape.property_access_expression(expression).visit(
					(property_access) =>
						this._typescript.syntax.identifier(property_access.expression).visit(
							(namespace) => {
								const module_file = this._namespace_imports.get(namespace.text);
								if (module_file === undefined) {
									return false;
								}
								return this.project_class({ file: module_file, name: property_access.name.text });
							},
							() => false,
						),
					() => false,
				),
		);
	}

	/** Responsibilities: _named class import registration_. **/
	private append_named_imports(module_file: string, bindings: ts.NamedImports): void {
		for (const element of bindings.elements) {
			const property_name = element.propertyName;
			let imported_name = element.name.text;
			if (property_name !== undefined) {
				imported_name = property_name.text;
			}
			if (this.project_class({ file: module_file, name: imported_name })) {
				this._imported_class_names.add(element.name.text);
			}
		}
	}

	/** Responsibilities: _import clause registration_. **/
	private append_import_clause(module_file: string, clause: ts.ImportClause): void {
		const default_name = clause.name;
		if (default_name !== undefined && this.project_class({ file: module_file, name: "default" })) {
			this._imported_class_names.add(default_name.text);
		}
		const bindings = clause.namedBindings;
		if (bindings === undefined) {
			return;
		}
		this._typescript.module_import.namespace_import(bindings).visit(
			(namespace_import) => {
				this._namespace_imports.set(namespace_import.name.text, module_file);
			},
			() =>
				this._typescript.module_import.named_imports(bindings).visit(
					(named_imports) => this.append_named_imports(module_file, named_imports),
					() => undefined,
				),
		);
	}

	/** Responsibilities: _import declaration processing_. **/
	private append_import_names(statement: ts.ImportDeclaration): void {
		this._typescript.syntax.string_literal(statement.moduleSpecifier).visit(
			(module_specifier) => {
				const import_clause = statement.importClause;
				if (import_clause === undefined) {
					return;
				}
				const module_file = this._module_resolver.module_symbol(
					this._declaration.getSourceFile().fileName,
					module_specifier.text,
				);
				this.append_import_clause(module_file, import_clause);
			},
			() => undefined,
		);
	}

	/** Responsibilities: _override modifier detection_. **/
	private has_override_modifier(member: ts.HasModifiers): boolean {
		const modifiers = member.modifiers;
		if (modifiers === undefined) {
			return false;
		}
		return modifiers.some((modifier) => modifier.kind === ts.SyntaxKind.OverrideKeyword);
	}

	/** Responsibilities: _inherited replacement state_. **/
	public constructor(
		declaration: ts.ClassLikeDeclaration,
		module_resolver: TypeScriptModuleExportsContract,
		source_resolver: SourceFileResolverContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._declaration = declaration;
		this._module_resolver = module_resolver;
		this._source_resolver = source_resolver;
		this._typescript = typescript;
		this._imported_class_names = new Set<string>();
		this._namespace_imports = new Map<string, string>();
	}

	/** Responsibilities: _source imported class names_. **/
	public collect_imported_names(): void {
		for (const statement of this._declaration.getSourceFile().statements) {
			this._typescript.module_import.import_declaration(statement).visit(
				(declaration) => this.append_import_names(declaration),
				() => undefined,
			);
		}
	}

	/** Responsibilities: _imported base class matching_. **/
	public extends_imported_class(): boolean {
		const clauses = this._declaration.heritageClauses;
		if (clauses === undefined) {
			return false;
		}
		return clauses.some((clause) => {
			if (clause.token !== ts.SyntaxKind.ExtendsKeyword) {
				return false;
			}
			return clause.types.some((type) => this.imported_class(type.expression));
		});
	}

	/** Responsibilities: _inherited callable override detection_. **/
	public overrides_member(): boolean {
		return this._declaration.members.some((member) => {
			const method_override = this._typescript.callable_declaration.method_declaration(member).visit(
				(method) => this.has_override_modifier(method),
				() => undefined,
			);
			if (method_override !== undefined) {
				return method_override;
			}
			const get_override = this._typescript.callable_declaration.getter_declaration(member).visit(
				(accessor) => this.has_override_modifier(accessor),
				() => undefined,
			);
			if (get_override !== undefined) {
				return get_override;
			}
			return this._typescript.callable_declaration.setter_declaration(member).visit(
				(accessor) => this.has_override_modifier(accessor),
				() => false,
			);
		});
	}
}
