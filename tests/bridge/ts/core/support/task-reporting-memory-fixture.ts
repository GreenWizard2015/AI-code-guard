import { randomUUID } from "node:crypto";
import { basename, dirname, join, resolve } from "node:path";
import { RULE_DATA_BY_ID, RULE_DOCUMENT_PATHS_BY_ID } from "constants/constants";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import {
	REVIEW_COMMON_DOCUMENT,
	REVIEW_DOCUMENT_NAMES,
	REVIEW_FINDING_DOCUMENT,
	REVIEW_PATH_PLACEHOLDER,
	REVIEW_PREAMBLE_DOCUMENT,
	REVIEW_PREAMBLE_PLACEHOLDER,
} from "src/core/support/task/constants";
import { TaskRuleDocumentation } from "src/core/support/task/reporting/task_rule_documentation";
import { ON_REVIEW_DOCUMENT } from "src/core/support/task/review-agent/constants";
import type { IOContract } from "src/io/protocols";
import { NodePathAdapter } from "src/node_path_adapter";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { TaskReportingMemoryWorkspace } from "tests/bridge/ts/core/support/task-reporting-memory-workspace";
import type { CallableFileIOFactory } from "tests/bridge/ts/core/types";
import { PROJECT_ROOT } from "tests/core/constants";

/** Responsibilities: _rule documentation registration_, _review workspace preparation_. **/
export class TaskReportingMemoryFixture {
	private readonly _rule_ids: readonly string[];

	/** Responsibilities: _rule documentation registration_. **/
	private rule_documents(root: string, file_io: IOContract): void {
		for (const rule_id of this._rule_ids) {
			const paths = RULE_DOCUMENT_PATHS_BY_ID.get(rule_id) ?? [];
			for (const path of paths) {
				const file = resolve(root, path);
				const rule_name = basename(path)
					.replace(/^(?:typescript|python)-/u, "")
					.replace(/\.md$/u, "");
				file_io.create_directory(dirname(file));
				file_io.file(file).write_text(`# \`${rule_name}\`\n`);
			}
		}
	}

	/** Responsibilities: _agent restriction document fixtures_. **/
	private agent_restriction_documents(root: string, file_io: IOContract): void {
		for (const language of ["typescript", "python"] as const) {
			const file = join(root, "docs", "agent", language, "restrictions.md");
			file_io.create_directory(dirname(file));
			file_io.file(file).write_text(`# ${language === "typescript" ? "TypeScript" : "Python"} restrictions\n`);
		}
	}

	/** Responsibilities: _review workspace preparation_. **/
	private review_documents(file_io: IOContract): void {
		const directory = join(PROJECT_ROOT, "docs", "agent");
		file_io.create_directory(directory);
		const prompt = `# Architecture review agent instructions\n${REVIEW_PATH_PLACEHOLDER}\n${REVIEW_PREAMBLE_PLACEHOLDER}\n`;
		for (const file of REVIEW_DOCUMENT_NAMES) {
			file_io.file(join(directory, file)).write_text(prompt);
		}
		file_io.file(join(directory, REVIEW_PREAMBLE_DOCUMENT)).write_text("Review preamble.\n");
		file_io.file(join(directory, REVIEW_COMMON_DOCUMENT)).write_text("Allowed operations.\n");
		file_io.file(join(directory, REVIEW_FINDING_DOCUMENT)).write_text("Finding requirements.\n");
		file_io.file(join(directory, ON_REVIEW_DOCUMENT)).write_text("Defects remaining to find: {N}.\n");
	}

	/** Responsibilities: _fixture path normalization_. **/
	private absolute_fixture_files(
		root: string,
		fixture_file_inputs: ReadonlyMap<string, string>[],
	): Map<string, string> {
		const absolute_files = new Map<string, string>();
		for (const fixture_files of fixture_file_inputs.slice(0, 1)) {
			for (const [file, text] of fixture_files) {
				absolute_files.set(resolve(root, file), text);
			}
		}
		return absolute_files;
	}

	/** Responsibilities: _fixture rule registry_. **/
	public constructor() {
		this._rule_ids = [...RULE_DATA_BY_ID.keys()];
	}

	/** Responsibilities: _fixture creation_. **/
	public create(...fixture_file_inputs: ReadonlyMap<string, string>[]): TaskReportingMemoryWorkspace<InMemoryFileIO> {
		const root = `/virtual/task-reporting-${randomUUID()}`;
		const file_io = new InMemoryFileIO();
		const absolute_files = this.absolute_fixture_files(root, fixture_file_inputs);
		file_io.seed_files(absolute_files);
		file_io.create_directory(root);
		this.rule_documents(root, file_io);
		this.agent_restriction_documents(root, file_io);
		this.review_documents(file_io);
		const documentation = new TaskRuleDocumentation(root, file_io, new NodePathAdapter());
		const crypto_adapter = new NodeCryptoAdapter();
		return new TaskReportingMemoryWorkspace({
			root,
			file_io,
			documentation,
			path_adapter: new NodePathAdapter(),
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
	}

	/** Responsibilities: _custom IOContract fixture creation_. **/
	public create_with_file_io_factory<FileIO extends IOContract>(
		files: ReadonlyMap<string, string>,
		file_io_factory: CallableFileIOFactory<FileIO>,
	): TaskReportingMemoryWorkspace<FileIO> {
		const root = `/virtual/task-reporting-${randomUUID()}`;
		const file_io = file_io_factory(root, files);
		file_io.create_directory(root);
		this.rule_documents(root, file_io);
		this.agent_restriction_documents(root, file_io);
		this.review_documents(file_io);
		const documentation = new TaskRuleDocumentation(root, file_io, new NodePathAdapter());
		const crypto_adapter = new NodeCryptoAdapter();
		return new TaskReportingMemoryWorkspace({
			root,
			file_io,
			documentation,
			path_adapter: new NodePathAdapter(),
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
	}
}
