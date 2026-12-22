import "src/core/project-context/lint_project_context_creator";
import { constants } from "node:os";

import { expect, test } from "@jest/globals";
import { NodeProcessSignal } from "src/core/support/task/node_process_signal";

import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";

import { ProcessSignalProbe } from "tests/bridge/ts/core/support/process_signal_probe";

describe("review agent hook forwarding", () => {
	test("reports a permission-denied process-group termination as unsuccessful", () => {
		const probe = new ProcessSignalProbe(true);
		const signal = new NodeProcessSignal(probe, new InMemoryFileIO(), process.platform);
		const result = signal.terminate_group({ id: 4321 });

		expect({ result, signals: probe.observations() }).toEqual({
			result: false,
			signals: [{ pid: -4321, signal: constants.signals.SIGTERM }],
		});
	});

	test("delivers termination signals when the process group accepts them", () => {
		const probe = new ProcessSignalProbe(false);
		const signal = new NodeProcessSignal(probe, new InMemoryFileIO(), "linux");
		const result = signal.terminate_group({ id: 4321 });

		const signals = probe.observations();
		expect({
			result,
			signal_count: signals.length,
			signals: {
				termination: signals[0],
				force_termination: signals[1],
				probe: signals[2],
			},
		}).toEqual({
			result: false,
			signal_count: 3,
			signals: {
				termination: { pid: -4321, signal: constants.signals.SIGTERM },
				force_termination: { pid: -4321, signal: constants.signals.SIGKILL },
				probe: { pid: -4321, signal: 0 },
			},
		});
	});
});
