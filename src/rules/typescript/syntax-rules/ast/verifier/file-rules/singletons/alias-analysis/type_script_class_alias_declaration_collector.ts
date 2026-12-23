import type { TypeScriptClassAliasDeclarationCollectorRequest } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/alias-analysis/type_script_class_alias_declaration_collector_types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptArrayDestructuredAliasesContract,
	TypeScriptDestructuredAliasesContract,
} from "src/typescript_analysis_protocols";
import type { TypeScriptNamespaceAliasesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _class declaration aliases_, _destructured aliases_. **/
export class TypeScriptClassAliasDeclarationCollector {
	private readonly _names: Set<string>;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _namespace_aliases: TypeScriptNamespaceAliasesContract;
	private readonly _destructured_aliases: TypeScriptDestructuredAliasesContract;
	private readonly _array_destructured_aliases: TypeScriptArrayDestructuredAliasesContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _alias iteration_. **/
	private append_iteration(items: readonly ts.VariableDeclaration[]): boolean {
		let changed = false;
		for (const declaration of items) {
			let alias_added = this.append_alias(declaration);
			if (!alias_added) {
				alias_added = this._destructured_aliases.object_aliases(declaration);
			}
			if (!alias_added) {
				alias_added = this._array_destructured_aliases.array_aliases(declaration);
			}
			if (alias_added) {
				changed = true;
			}
		}
		return changed;
	}

	/** Responsibilities: _class alias target resolution_. **/
	private alias_target(initializer: ts.Expression): string {
		return this._typescript.syntax
			.identifier(this._expression_names.unwrap_transparent_expression(initializer))
			.visit(
				(identifier) => identifier.text,
				() => this._namespace_aliases.target(this._expression_names.unwrap_transparent_expression(initializer)),
			);
	}

	/** Responsibilities: _class alias name registration_. **/
	private register_alias(name: string, initializer: ts.Expression): boolean {
		const target = this.alias_target(initializer);
		if (target.length === 0 || this._names.has(name)) {
			return false;
		}
		const initializer_is_identifier = this._typescript.syntax.identifier(
			this._expression_names.unwrap_transparent_expression(initializer),
		).visit(
			() => true,
			() => false,
		);
		if (!initializer_is_identifier) {
			this._names.add(target);
		}
		if (!this._names.has(target)) {
			return false;
		}
		this._names.add(name);
		return true;
	}

	/** Responsibilities: _alias collection dependencies_. **/
	public constructor(request: TypeScriptClassAliasDeclarationCollectorRequest) {
		this._names = request.names;
		this._expression_names = request.expression_names;
		this._namespace_aliases = request.namespace_aliases;
		this._destructured_aliases = request.destructured_aliases;
		this._array_destructured_aliases = request.array_destructured_aliases;
		this._typescript = request.typescript;
	}

	/** Responsibilities: _class alias registration_. **/
	public append_alias(declaration: ts.VariableDeclaration): boolean {
		const initializer = declaration.initializer;
		if (initializer === undefined) {
			return false;
		}
		return this._typescript.syntax.identifier(declaration.name).visit(
			(name) => this.register_alias(name.text, initializer),
			() => false,
		);
	}

	/** Responsibilities: _transitive class alias registration_. **/
	public append_aliases(items: readonly ts.VariableDeclaration[]): void {
		this._destructured_aliases.register_sources(items);
		this._array_destructured_aliases.register_sources(items);
		while (this.append_iteration(items)) {
			// Resolve chained aliases until a complete pass adds none.
		}
	}
}
