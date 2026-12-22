import "src/core/project-context/lint_project_context_creator";
import { constants } from "node:os";
import { describe, expect, test } from "@jest/globals";
import type { ProcessKillContract } from "src/analysis_protocols";
import { NodeProcessSignal } from "src/core/support/task/node_process_signal";
import { REVIEW_AGENT_GROUP_TOKEN_VARIABLE } from "src/core/support/task/review-agent/constants";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";

describe("Node process group ownership", () => {
	test("signals only the process group that proves the ownership token", () => {
		const file_io = new InMemoryFileIO();
		file_io.seed_files(
			new Map([
				["/proc/9001/stat", "9001 (agent) S 1 4321 4321 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0\n"],
				["/proc/9001/environ", `${REVIEW_AGENT_GROUP_TOKEN_VARIABLE}=owned-token\u0000PATH=/bin\u0000`],
			]),
		);
		let group_is_live = true;
		const calls: { readonly pid: number; readonly signal: number }[] = [];
		const process_api: ProcessKillContract = {
			kill: (pid, signal) => {
				calls.push({ pid, signal });
				if (signal === 0) {
					return group_is_live;
				}
				if (signal === constants.signals.SIGKILL) {
					group_is_live = false;
				}
				return true;
			},
		};
		const process_signal = new NodeProcessSignal(process_api, file_io, "linux");

		const terminated = process_signal.terminate_owned_group({ id: 4321, token: "owned-token" });

		expect({
			terminated,
			call_count: calls.length,
			calls: calls.map(({ pid, signal }) => `${pid}:${signal}`).join("|"),
		}).toEqual({
			terminated: true,
			call_count: 4,
			calls: `-4321:0|-4321:${constants.signals.SIGTERM}|-4321:${constants.signals.SIGKILL}|-4321:0`,
		});
	});

	test("escalates to SIGKILL after a live group accepts SIGTERM", () => {
		let group_is_live = true;
		const calls: { readonly pid: number; readonly signal: number }[] = [];
		const process_api: ProcessKillContract = {
			kill: (pid, signal) => {
				calls.push({ pid, signal });
				if (signal === constants.signals.SIGKILL) {
					group_is_live = false;
				}
				return signal !== 0 || group_is_live;
			},
		};
		const signal = new NodeProcessSignal(process_api, new InMemoryFileIO(), "linux");

		const terminated = signal.terminate_group({ id: 4321 });
		expect({
			terminated,
			call_count: calls.length,
			calls: calls.map(({ pid, signal }) => `${pid}:${signal}`).join("|"),
		}).toEqual({
			terminated: true,
			call_count: 3,
			calls: `-4321:${constants.signals.SIGTERM}|-4321:${constants.signals.SIGKILL}|-4321:0`,
		});
	});

	test("escalates to SIGKILL after a process group accepts SIGTERM", () => {
		let group_is_live = true;
		const calls: { readonly pid: number; readonly signal: number }[] = [];
		const process_api: ProcessKillContract = {
			kill: (pid, signal) => {
				calls.push({ pid, signal });
				if (signal === constants.signals.SIGKILL) {
					group_is_live = false;
				}
				return signal !== 0 || group_is_live;
			},
		};
		const signal = new NodeProcessSignal(process_api, new InMemoryFileIO(), "linux");

		const terminated = signal.terminate_group({ id: 4321 });
		expect({
			terminated,
			call_count: calls.length,
			calls: calls.map(({ pid, signal }) => `${pid}:${signal}`).join("|"),
		}).toEqual({
			terminated: true,
			call_count: 3,
			calls: `-4321:${constants.signals.SIGTERM}|-4321:${constants.signals.SIGKILL}|-4321:0`,
		});
	});
});
