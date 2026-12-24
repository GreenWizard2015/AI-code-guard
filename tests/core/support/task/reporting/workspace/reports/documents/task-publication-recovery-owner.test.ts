import "src/core/project-context/lint_project_context_creator";
import "src/lint_stage_timer";
import { join } from "node:path";
import { describe, expect, jest, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TaskPublicationRecovery } from "src/core/support/task/publication/task_publication_recovery";
import { TaskPublicationLock } from "src/core/support/task/reporting/workspace/reports/documents/task_publication_lock";
import type { TaskPublicationRollbackContract } from "src/task_types";
import { TaskPublicationOwnerChangeFixture } from "tests/bridge/ts/core/support/task-publication-owner-change-fixture";
import { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";
import { OwnerChangeRecovery } from "tests/core/support/task/reporting/workspace/owner_change_recovery";
import { RecoveryOwnerChangeIO } from "tests/core/support/task/reporting/workspace/recovery_owner_change_io";

describe("task publication owner recovery", () => {
	test("rejects a recovery owner change before removing the live lock", () => {
		const fixture_factory = new TaskReportingMemoryFixture();
		const fixture = fixture_factory.create(
			new Map([
				["a.ts", "const first = 1;\n"],
				["b.ts", "const first = 1;\n"],
			]),
		);
		const restore = jest.fn<TaskPublicationRollbackContract["restore"]>();
		const recovery = new OwnerChangeRecovery(fixture, restore);
		const workspace = join(fixture._root, ".ai-code-guard");
		const lock = join(workspace, ".task-publication-lock");
		const publication_lock = new TaskPublicationLock({
			workspace_root: workspace,
			recovery: recovery,
			file_io: fixture._file_io,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		expect(() => publication_lock.acquire()).toThrow("owner changed during recovery");
		expect({
			lock_exists: fixture._file_io.file(lock).path_exists(),
			claim_exists: fixture._file_io.file(join(lock, "recovery")).path_exists(),
		}).toEqual({
			lock_exists: true,
			claim_exists: false,
		});
	});

	test("preserves replacement documents when ownership changes during journal reading", async () => {
		const owner_change_fixture = new TaskPublicationOwnerChangeFixture(
			new RecoveryOwnerChangeIO(),
			new TaskReportingMemoryFixture(),
		);
		const fixture = owner_change_fixture.create();
		const workspace = owner_change_fixture.workspace();
		const lock = owner_change_fixture.lock();
		const transaction = owner_change_fixture.transaction();
		const replacement_documents = owner_change_fixture.replacement_documents();
		const recovery = new TaskPublicationRecovery(
			fixture._documents,
			join(workspace, "rules"),
			fixture._file_io,
			fixture._path_adapter,
		);
		const publication_lock = new TaskPublicationLock({
			workspace_root: workspace,
			recovery: recovery,
			file_io: fixture._file_io,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const replacement_document_entries = [...replacement_documents];
		const expected_documents = replacement_document_entries.map(([, document]) => document);
		const failure_message = await Promise.resolve()
			.then(() => publication_lock.acquire())
			.then(
				() => "",
				(reason: unknown) => String(reason),
			);
		const current_documents = replacement_document_entries.map(([path]) => fixture._file_io.file(path).file_text());
		expect({
			owner_changed: failure_message.includes("owner changed during recovery"),
			lock_exists: fixture._file_io.file(lock).path_exists(),
			documents: current_documents,
			transaction_exists: fixture._file_io.file(transaction).path_exists(),
		}).toEqual({
			owner_changed: true,
			lock_exists: true,
			documents: expected_documents,
			transaction_exists: true,
		});
	});
});
