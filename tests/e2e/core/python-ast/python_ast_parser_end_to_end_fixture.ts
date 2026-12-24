import { spawn, spawnSync } from "node:child_process";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { NodePythonAstProcessLauncher } from "src/core/python-ast/node_python_ast_process_launcher";
import { PythonAstBridge } from "src/core/python-ast/python_ast_bridge";
import { PythonAstData } from "src/core/python-ast/python_ast_data";
import type { PythonAstBridgeOptions, PythonBatchAstOptions } from "src/core/python-ast/types";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import type { NormalizedAstFile } from "src/types";
import { PROJECT_ROOT } from "tests/core/constants";

/** Responsibilities: _Python parser process integration_, _Python AST test context_. **/
export class PythonAstParserEndToEndFixture {
	private readonly _process_launcher: NodePythonAstProcessLauncher;

	/** Responsibilities: _Python parser process initialization_. **/
	public constructor() {
		const process_launcher = new NodePythonAstProcessLauncher(spawn, spawnSync);
		this._process_launcher = process_launcher;
	}

	/** Responsibilities: _Python worker options_. **/
	public options(): PythonAstBridgeOptions {
		const bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher: this._process_launcher,
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		return bridge.options(new LintStageTimer());
	}

	/** Responsibilities: _Python process launcher dependency_. **/
	public process_launcher(): NodePythonAstProcessLauncher {
		return this._process_launcher;
	}

	/** Responsibilities: _Python AST parser construction_. **/
	public parser(): PythonAstData {
		return new PythonAstData(this.options());
	}

	/** Responsibilities: _Python single-source AST data_. **/
	public source_ast(text: string): NormalizedAstFile {
		const parser = this.parser();
		return parser.source_ast(text);
	}

	/** Responsibilities: _Python AST batches_. **/
	public batch_ast(texts: readonly string[]): NormalizedAstFile[] {
		const options: PythonBatchAstOptions = {
			texts,
			stage_timer: new LintStageTimer(),
			stage_prefix: "python-bridge",
			files: [],
			repo_root: "",
		};
		const parser = this.parser();
		return parser.batch_ast(options);
	}
}
