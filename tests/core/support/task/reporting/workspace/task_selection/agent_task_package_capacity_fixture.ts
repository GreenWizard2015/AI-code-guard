import { join } from "node:path";
import { ViolationValue } from "src/model/violation_value";
import type { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";

/** Responsibilities: _package capacity test data_, _virtual workspace setup_. **/
export class AgentTaskPackageCapacityFixture {
	private readonly _root = "/virtual/agent-package-capacity";
	private readonly _file_io: InMemoryFileIO;

	/** Responsibilities: _capacity fixture IO initialization_. **/
	public constructor(file_io: InMemoryFileIO) {
		this._file_io = file_io;
	}

	/** Responsibilities: _virtual workspace creation_. **/
	public create_workspace(): void {
		this._file_io.create_directory(this.workspace());
	}

	/** Responsibilities: _capacity scenario findings_. **/
	public selected_findings(): ViolationValue[] {
		return Array.from(
			{ length: 24 },
			(_unused, index) =>
				new ViolationValue({
					file: `src/${index < 20 ? "capacity-high" : "capacity-low"}-${Math.floor((index % 20) / 2)}.ts`,
					line: (index % 2) + 1,
					message: `finding ${index}`,
					hint: "fix it",
					rule_id: "class-size",
					scope_category: index < 20 ? "project" : "file",
				}),
		);
	}

	/** Responsibilities: _capacity workspace path_. **/
	public workspace(): string {
		return join(this._root, ".ai-code-guard");
	}

	/** Responsibilities: _capacity project root_. **/
	public root(): string {
		return this._root;
	}

	/** Responsibilities: _capacity file IO_. **/
	public file_io(): InMemoryFileIO {
		return this._file_io;
	}
}
