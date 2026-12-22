import type { RuleContract } from "src/reporting_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import { TypeScriptReexportViolationCollector } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/declarations/type_script_reexport_violation_collector";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstNamedDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptReexportsContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _import alias collection_, _reexport violation detection_. **/
export class TypeScriptReexports implements TypeScriptReexportsContract {
	private readonly _rule: RuleContract;
	private readonly _declarations: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _reexport diagnostic initialization_. **/
	public constructor(
		rule: RuleContract,
		declarations: TypeScriptAstNamedDeclarationAdapterProtocol,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._rule = rule;
		this._declarations = declarations;
		this._typescript = typescript;
	}

	/** Responsibilities: _aggregation TypeScript reexport violations_. **/
	public append(violations: ViolationContract[], file: string, source_file: ts.SourceFile): void {
		const collector = new TypeScriptReexportViolationCollector(
			this._rule,
			file,
			source_file,
			violations,
			this._typescript,
		);
		collector.index_import_bindings();
		for (const statement of source_file.statements) {
			if (this._declarations.is_export_declaration(statement)) {
				collector.append_declaration(statement);
				continue;
			}
			if (this._declarations.is_export_assignment(statement)) {
				collector.append_assignment(statement);
			}
		}
	}
}
