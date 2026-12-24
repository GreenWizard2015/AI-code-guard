import { describe, expect, jest, test } from "@jest/globals";
import { ReviewAgentOutputBuffer } from "src/core/support/task/review-agent/process/node/review_agent_output_buffer";
import { ReviewAgentProcessState } from "src/core/support/task/review-agent/process/node/review_agent_process_state";
import { ReviewAgentProcessLifecycleFixture } from "tests/bridge/ts/core/review-agent/review-agent-process-lifecycle-fixture";

describe("review agent process state", () => {
	test("keeps escalation active after a timed-out leader closes", () => {
		jest.useFakeTimers();
		const runtime_adapter = new ReviewAgentProcessLifecycleFixture();
		let descendants_killed = false;
		let result_exit_code = 0;
		const timeout_timer = runtime_adapter.schedule(() => undefined, 10_000);
		const escalation_timer = runtime_adapter.schedule(() => {
			descendants_killed = true;
		}, 1_000);
		const state = new ReviewAgentProcessState(
			{
				timer: timeout_timer,
				escalation_timers: [escalation_timer],
				failure_messages: ["Review agent process timed out."],
			},
			(result) => {
				result_exit_code = result.exit_code;
			},
		);

		const output = new ReviewAgentOutputBuffer();
		state.complete(0, output.snapshot());
		jest.advanceTimersByTime(1_000);
		jest.useRealTimers();

		expect({ descendants_killed, result_exit_code }).toEqual({ descendants_killed: true, result_exit_code: 1 });
	});

	test("clears escalation after a normal completion", () => {
		jest.useFakeTimers();
		const runtime_adapter = new ReviewAgentProcessLifecycleFixture();
		let descendants_killed = false;
		const timeout_timer = runtime_adapter.schedule(() => undefined, 10_000);
		const escalation_timer = runtime_adapter.schedule(() => {
			descendants_killed = true;
		}, 1_000);
		const state = new ReviewAgentProcessState(
			{ timer: timeout_timer, escalation_timers: [escalation_timer], failure_messages: [] },
			() => undefined,
		);

		const output = new ReviewAgentOutputBuffer();
		state.complete(0, output.snapshot());
		jest.advanceTimersByTime(1_000);
		jest.useRealTimers();

		expect(descendants_killed).toBe(false);
	});
});
