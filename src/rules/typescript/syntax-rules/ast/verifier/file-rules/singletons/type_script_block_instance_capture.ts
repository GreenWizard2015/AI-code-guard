import { BlockVariableEscapeAnalysis } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/block_variable_escape_analysis";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptBlockInstanceCaptureContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _module state_, _closure ownership_. **/
export class TypeScriptBlockInstanceCapture implements TypeScriptBlockInstanceCaptureContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _variable declarations_. **/
	private append_variable_declarations(node: ts.Node, declarations: ts.VariableDeclaration[]): void {
		const function_boundary = this._typescript.callable_declaration.function_like(node).visit(() => true, () => false);
		if (function_boundary) {
			return;
		}
		const class_boundary = this._typescript.declaration_structure.class_like(node).visit(() => true, () => false);
		if (class_boundary) {
			return;
		}
		if (this.append_node_declarations(node, declarations)) {
			return;
		}
		this._typescript.traversal.for_each_child(node, (child) =>
			this.append_variable_declarations(child, declarations),
		);
	}

	/** Responsibilities: _node declaration extraction_. **/
	private append_node_declarations(node: ts.Node, declarations: ts.VariableDeclaration[]): boolean {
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

	/** Responsibilities: _block source initialization_. **/
	public constructor(source_file: ts.SourceFile, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._source_file = source_file;
		this._typescript = ast_adapters.typescript;
	}

	/** Responsibilities: _module variable declarations_. **/
	public module_variables(statements: readonly ts.Statement[]): ts.VariableDeclaration[] {
		const declarations: ts.VariableDeclaration[] = [];
		for (const statement of statements) {
			const is_block = this._typescript.statement.block(statement).visit(() => true, () => false);
			if (!is_block) {
				this.append_variable_declarations(statement, declarations);
			}
		}
		return declarations;
	}

	/** Responsibilities: _module variable names_. **/
	public module_variable_names(declarations: readonly ts.VariableDeclaration[]): ReadonlySet<string> {
		const names = new Set<string>();
		for (const declaration of declarations) {
			this._typescript.syntax.identifier(declaration.name).visit(
				(name) => names.add(name.text),
				() => undefined,
			);
		}
		return names;
	}

	/** Responsibilities: _block instance variables_. **/
	public escaped_variables(block: ts.Block, names: ReadonlySet<string>): ts.VariableDeclaration[] {
		const declarations: ts.VariableDeclaration[] = [];
		this.append_variable_declarations(block, declarations);
		return declarations.filter((declaration) => {
			if (declaration.initializer === undefined) {
				return false;
			}
			return this._typescript.syntax.identifier(declaration.name).visit(
				(name) => {
					const analysis = new BlockVariableEscapeAnalysis(
						this._source_file,
						name.text,
						names,
						this._typescript,
					);
					return analysis.escapes_block(block);
				},
				() => false,
			);
		});
	}
}
