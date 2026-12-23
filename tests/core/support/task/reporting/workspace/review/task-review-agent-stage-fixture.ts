import { join } from "node:path";
import {
	REVIEW_COMMON_DOCUMENT,
	REVIEW_DOCUMENT_NAMES,
	REVIEW_FINDING_DOCUMENT,
	REVIEW_PATH_PLACEHOLDER,
	REVIEW_PREAMBLE_DOCUMENT,
	REVIEW_PREAMBLE_PLACEHOLDER,
} from "src/core/support/task/constants";
import { ON_REVIEW_DOCUMENT } from "src/core/support/task/review-agent/constants";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PROJECT_ROOT } from "tests/core/constants";

/** Responsibilities: _review test workspace_, _agent prompt data_. **/
export class TaskReviewAgentStageFixture {
	public readonly root = "/virtual/task-review-agent-stages";
	public readonly _io: InMemoryFileIO;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _review workspace state_. **/
	public constructor(io: InMemoryFileIO, path_adapter: NodePathAdapterProtocol) {
		this._io = io;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _path adapter access_. **/
	public path_adapter(): NodePathAdapterProtocol {
		return this._path_adapter;
	}

	/** Responsibilities: _review test workspace seeding_. **/
	public initialize(): void {
		const root = this.root;
		const prompt = `# Architecture review agent instructions\n${REVIEW_PATH_PLACEHOLDER}\n${REVIEW_PREAMBLE_PLACEHOLDER}\n`;
		const files = new Map<string, string>([[join(root, "source.ts"), "export const initial = true;\n"]]);
		for (const file of REVIEW_DOCUMENT_NAMES) {
			files.set(join(PROJECT_ROOT, "docs", "agent", file), prompt);
		}
		files.set(join(PROJECT_ROOT, "docs", "agent", REVIEW_PREAMBLE_DOCUMENT), "Review preamble.\n");
		files.set(join(PROJECT_ROOT, "docs", "agent", REVIEW_COMMON_DOCUMENT), "Allowed operations.\n");
		files.set(join(PROJECT_ROOT, "docs", "agent", REVIEW_FINDING_DOCUMENT), "Finding requirements.\n");
		files.set(join(PROJECT_ROOT, "docs", "agent", ON_REVIEW_DOCUMENT), "Defects remaining to find: {N}.\n");
		this._io.seed_files(files);
	}
}
