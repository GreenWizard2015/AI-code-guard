import { LintFileName } from "src/core/context/lint_file_name";
import { LintStageTimer } from "src/lint_stage_timer";
import type { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import type { TypeScriptScannerOptions } from "src/model_types";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import type { TypeScriptModuleResolverContract } from "src/type_script_module_protocols";
import { ResolvedTypeScriptDeclarationKind } from "src/type_script_module_protocols";
import type {
	ModuleNamespaceDependencyFixtureValue,
	ModuleResolverFixture,
} from "tests/core/linting/file_linting/types";
import type { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

/** Responsibilities: _module namespace scan fixture_, _module resolver recording_. **/
export class ModuleNamespaceDependencyFixture {
	private readonly _ast_file_fixture: TypeScriptAstFileFixture;

	/** Responsibilities: _import resolver fixture_. **/
	private module_resolver_fixture(): ModuleResolverFixture {
		const module_paths = new Map([
			["./internal", "/project/internal.ts"],
			["vendor", "/vendor/index.d.ts"],
			["./models", "/project/models.ts"],
			["external", "/vendor/external.d.ts"],
		]);
		const module_path_calls: string[] = [];
		const binding_calls: string[] = [];
		const module_symbol = (_file: string, module_name: string): string => {
			module_path_calls.push(module_name);
			return module_paths.get(module_name) ?? "";
		};
		const resolved = new Set([
			"/project/internal.ts:default",
			"/project/internal.ts:Internal",
			"/vendor/index.d.ts:Vendor",
			"/project/models.ts:Base",
		]);
		const resolve = ({
			file,
			name,
		}: { readonly file: string; readonly name: string }): { file: string; name: string } => {
			binding_calls.push(`${file}:${name}`);
			let resolved_file = "";
			if (resolved.has(`${file}:${name}`)) {
				resolved_file = file;
			}
			return { file: resolved_file, name };
		};
		return {
			resolver: {
				module_symbol,
				resolve,
				symbol_kind: () => ResolvedTypeScriptDeclarationKind.Other,
			},
			calls: { module_paths: module_path_calls, resolved_bindings: binding_calls },
		};
	}

	/** Responsibilities: _scanner option fixture_. **/
	private scanner_options(
		text: string,
		ast_file: TypeScriptAstFile,
		resolver: TypeScriptModuleResolverContract,
	): TypeScriptScannerOptions {
		return {
			source: {
				file_name: new LintFileName("/project/current.ts"),
				text,
				ast_file,
				traversal: new TypeScriptAstTraversal(
					ast_file.source_file_node(),
					this._ast_file_fixture.module_dependencies(),
				),
				stage_timer: new LintStageTimer(),
			},
			names: {
				project_class_names: new Set<string>(),
				typescript_class_names: new Set<string>(),
				project_interface_names: new Set<string>(),
				project_type_names: new Set<string>(),
				project_alias_names: new Set<string>(),
				project_contract_names: new Set<string>(),
				project_boundary_types: new Set<string>(),
				project_boundary_contracts: new Set<string>(),
			},
			project_name_inventory: new Set<string>(),
			module_scope: {
				module_resolver: resolver,
				project_files: new Set(["/project/internal.ts", "/project/models.ts"]),
			},
		};
	}

	/** Responsibilities: _fixture state initialization_. **/
	public constructor(ast_file_fixture: TypeScriptAstFileFixture) {
		this._ast_file_fixture = ast_file_fixture;
	}

	/** Responsibilities: _module namespace scan fixture_. **/
	public create(text: string): ModuleNamespaceDependencyFixtureValue {
		const ast_file = this._ast_file_fixture.create("/project/current.ts", text);
		const resolver_fixture = this.module_resolver_fixture();
		return {
			ast_file,
			options: this.scanner_options(text, ast_file, resolver_fixture.resolver),
			calls: resolver_fixture.calls,
			initial_names: new Set(["Existing", "External", "ExternalNamespace"]),
		};
	}
}
