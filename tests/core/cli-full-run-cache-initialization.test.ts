import { describe, expect, test } from "@jest/globals";
import { CliApplication } from "src/core/cli_application";
import { TaskReviewMemoryFixture } from "tests/core/support/cli/task_review_memory_fixture";

describe("CLI persistent cache initialization", () => {
	test("[local-process] a full CLI run initializes persistent caches", async () => {
		const fixture = new TaskReviewMemoryFixture();
		const workspace = fixture.create("export const CACHE_INITIALIZATION = true;\n");
		workspace.enter_production();
		try {
			await CliApplication.prototype.run_project.call(
				workspace.cli(),
				workspace.cli_options(true, false, "none"),
				workspace.stage_timer(),
			);
		} finally {
			workspace.restore_environment();
		}
		expect(workspace.cache_snapshot().length).toBeGreaterThan(0);
	});

	test("[local-process] repeated full runs retain the persistent cache snapshot", async () => {
		const fixture = new TaskReviewMemoryFixture();
		const workspace = fixture.create("export const CACHE_REUSE = true;\n");
		let initial_snapshot: string[] = [];
		workspace.enter_production();
		try {
			const cli = workspace.cli();
			await CliApplication.prototype.run_project.call(
				cli,
				workspace.cli_options(true, false, "none"),
				workspace.stage_timer(),
			);
			initial_snapshot = workspace.cache_snapshot();
			await CliApplication.prototype.run_project.call(
				cli,
				workspace.cli_options(true, false, "none"),
				workspace.stage_timer(),
			);
		} finally {
			workspace.restore_environment();
		}
		expect(workspace.cache_snapshot()).toEqual(initial_snapshot);
	});
});
