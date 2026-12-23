import { TypeScriptNamespaceAliases } from "src/parser/typescript-aliases/type_script_namespace_aliases";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import { TypeScriptArrayDestructuredAliases } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/alias-analysis/type_script_array_destructured_aliases";
import { TypeScriptClassAliasDeclarationCollector } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/alias-analysis/type_script_class_alias_declaration_collector";
import { TypeScriptDestructuredAliases } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/alias-analysis/type_script_destructured_aliases";
import { ImportedNames } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/imported_names";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { ImportedNamesContract } from "src/shared_services_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptClassAliasesContract,
	TypeScriptNamespaceAliasesContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _class alias collection_, _alias access resolution_. **/
export class TypeScriptClassAliases implements TypeScriptClassAliasesContract {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _source_file: ts.SourceFile;
	private readonly _local_class_names: ReadonlySet<string>;
	private readonly _imported_names: ImportedNamesContract;
	private readonly _namespace_aliases: TypeScriptNamespaceAliasesContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _module variable declaration collection_. **/
	private module_variables(statements: readonly ts.Statement[]): ts.VariableDeclaration[] {
		const declarations: ts.VariableDeclaration[] = [];
		for (const statement of statements) {
			this.append_module_variables(statement, declarations);
		}
		return declarations;
	}

	/** Responsibilities: _module variable traversal_. **/
	private append_module_variables(node: ts.Node, declarations: ts.VariableDeclaration[]): void {
		if (
			this._typescript.callable_declaration.function_like(node).visit(
				() => true,
				() => false,
			)
		) {
			return;
		}
		if (
			this._typescript.declaration_structure.class_like(node).visit(
				() => true,
				() => false,
			)
		) {
			return;
		}
		if (this.append_node_variables(node, declarations)) {
			return;
		}
		this._typescript.traversal.for_each_child(node, (child) => this.append_module_variables(child, declarations));
	}

	/** Responsibilities: _node variable extraction_. **/
	private append_node_variables(node: ts.Node, declarations: ts.VariableDeclaration[]): boolean {
		const statement_found = this._typescript.member_declaration.variable_statement(node).visit(
			(statement) => {
				declarations.push(...statement.declarationList.declarations);
				return true;
			},
			() => false,
		);
		if (statement_found) {
			return true;
		}
		return this._typescript.member_declaration.variable_declaration_list(node).visit(
			(declaration_list) => {
				declarations.push(...declaration_list.declarations);
				return true;
			},
			() => false,
		);
	}

	/** Responsibilities: _imported class alias collection_. **/
	private append_imported_names(names: Set<string>): void {
		for (const imported of this._imported_names.collect()) {
			names.add(imported);
		}
	}

	/** Responsibilities: _destructured class alias collection_. **/
	private append_destructured_aliases(names: Set<string>, declarations: readonly ts.VariableDeclaration[]): void {
		const destructured_aliases = new TypeScriptDestructuredAliases(
			names,
			this._expression_names,
			this._namespace_aliases,
			this._typescript,
		);
		const array_destructured_aliases = new TypeScriptArrayDestructuredAliases(
			names,
			this._expression_names,
			this._namespace_aliases,
			this._typescript,
		);
		const collector = new TypeScriptClassAliasDeclarationCollector({
			names,
			expression_names: this._expression_names,
			namespace_aliases: this._namespace_aliases,
			destructured_aliases,
			array_destructured_aliases,
			typescript: this._typescript,
		});
		collector.append_aliases(declarations);
	}

	/** Responsibilities: _singleton alias resolver initialization_. **/
	public constructor(
		source_file: ts.SourceFile,
		local_class_names: ReadonlySet<string>,
		expression_names: ExpressionNamesContract,
		module_bindings: ModuleBindingAdapterProtocol,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._expression_names = expression_names;
		this._source_file = source_file;
		this._local_class_names = local_class_names;
		this._typescript = typescript;
		this._imported_names = new ImportedNames(source_file, module_bindings);
		this._namespace_aliases = new TypeScriptNamespaceAliases(source_file, expression_names, typescript);
	}

	/** Responsibilities: _collection class reference aliases_. **/
	public names(): ReadonlySet<string> {
		const names = new Set(this._local_class_names);
		this.append_imported_names(names);
		const declarations = this.module_variables(this._source_file.statements);
		this.append_destructured_aliases(names, declarations);
		return names;
	}

	/** Responsibilities: _classification project class alias_. **/
	public name(name: string): boolean {
		return this.names().has(name);
	}

	/** Responsibilities: _classification qualified class access_. **/
	public access(expression: ts.Expression): boolean {
		const target = this._namespace_aliases.target(expression);
		return target !== "";
	}
}
