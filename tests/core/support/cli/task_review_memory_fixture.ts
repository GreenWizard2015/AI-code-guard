import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { PROJECT_ROOT } from "tests/core/constants";
import { RULE_DATA_BY_ID, RULE_DOCUMENT_PATHS_BY_ID } from "constants/constants";
import {
	REVIEW_COMMON_DOCUMENT,
	REVIEW_DOCUMENT_NAMES,
	REVIEW_FINDING_DOCUMENT,
	REVIEW_PATH_PLACEHOLDER,
	REVIEW_PREAMBLE_DOCUMENT,
	REVIEW_PREAMBLE_PLACEHOLDER,
} from "src/core/support/task/constants";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { NodePathAdapter } from "src/node_path_adapter";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { TaskReviewMemoryWorkspace } from "tests/core/support/cli/task_review_memory_workspace";

/** Responsibilities: _CLI test workspace_, _in-memory source state_. **/
export class TaskReviewMemoryFixture {
	private readonly _rule_ids: readonly string[];

	/** Responsibilities: _rule-document path selection_. **/
	private rule_document_paths(rule_id: string): readonly string[] {
		const configured_paths = RULE_DOCUMENT_PATHS_BY_ID.get(rule_id) ?? [];
		if (configured_paths.length === 0) {
			return [`docs/rules/${rule_id}.md`];
		}
		return configured_paths;
	}

	/** Responsibilities: _fixture rule registry_. **/
	public constructor() {
		this._rule_ids = [...RULE_DATA_BY_ID.keys()];
	}

	/** Responsibilities: _virtual repository construction_. **/
	public create(source: string, source_file_name = "source.ts"): TaskReviewMemoryWorkspace {
		const root = `/virtual/task-review-cache-${randomUUID()}`;
		const source_file = join(root, source_file_name);
		const source_texts = new Map([[source_file, source]]);
		const files = new Map(source_texts);
		for (const rule_id of this._rule_ids) {
			const paths = this.rule_document_paths(rule_id);
			for (const path of paths) {
				files.set(join(PROJECT_ROOT, path), `# ${path}\n`);
			}
		}
		files.set(
			join(PROJECT_ROOT, "docs", "agent", "typescript", "restrictions.md"),
			"# TypeScript restrictions\n",
		);
		files.set(join(PROJECT_ROOT, "docs", "agent", "python", "restrictions.md"), "# Python restrictions\n");
		const prompt = `# Architecture review agent instructions\n${REVIEW_PATH_PLACEHOLDER}\n${REVIEW_PREAMBLE_PLACEHOLDER}\n`;
		for (const file of REVIEW_DOCUMENT_NAMES) {
			files.set(join(PROJECT_ROOT, "docs", "agent", file), prompt);
		}
		files.set(join(PROJECT_ROOT, "docs", "agent", REVIEW_PREAMBLE_DOCUMENT), "Review preamble.\n");
		files.set(join(PROJECT_ROOT, "docs", "agent", REVIEW_COMMON_DOCUMENT), "Allowed operations.\n");
		files.set(join(PROJECT_ROOT, "docs", "agent", REVIEW_FINDING_DOCUMENT), "Finding requirements.\n");
		const io = new InMemoryFileIO();
		io.seed_files(files);
		const source_io = new InMemoryProjectSourceIO(source_texts, new NodePathAdapter());
		return new TaskReviewMemoryWorkspace(root, io, source_texts, source_io);
	}
}
