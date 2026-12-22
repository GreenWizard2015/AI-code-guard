import { describe, expect, test } from "@jest/globals";
import { ReviewAgentHookCommand } from "src/core/support/task/review-agent/hooks/review_agent_hook_command";

describe("review hook argument serialization", () => {
	test("serializes the review prefix and infinite start-time cutoff", () => {
		const command = new ReviewAgentHookCommand(
			"/tools/tsx",
			"/project/agent-hooks.ts",
			"review-boundaries-",
			Number.POSITIVE_INFINITY,
		);

		const arguments_list = command.arguments();
		expect({
			argument_count: arguments_list.length,
			tool: arguments_list[0],
			hook: arguments_list[1],
			prefix_flag: arguments_list[2],
			prefix: arguments_list[3],
			start_time_flag: arguments_list[4],
			start_time: arguments_list[5],
		}).toEqual({
			argument_count: 6,
			tool: "/tools/tsx",
			hook: "/project/agent-hooks.ts",
			prefix_flag: "--review-prefix",
			prefix: "review-boundaries-",
			start_time_flag: "--review-started-at",
			start_time: "Infinity",
		});
	});

	test("preserves each configured argument and quotes the complete path", () => {
		const command = new ReviewAgentHookCommand(
			"/tools/tsx",
			"/project/path with $HOME/agent's-hooks.ts",
			"review-$(touch injected)-",
			1700000000000,
		);

		const arguments_list = command.arguments();
		expect({
			argument_count: arguments_list.length,
			tool: arguments_list[0],
			hook: arguments_list[1],
			prefix_flag: arguments_list[2],
			prefix: arguments_list[3],
			start_time_flag: arguments_list[4],
			start_time: arguments_list[5],
			command: command.command(),
		}).toEqual({
			argument_count: 6,
			tool: "/tools/tsx",
			hook: "/project/path with $HOME/agent's-hooks.ts",
			prefix_flag: "--review-prefix",
			prefix: "review-$(touch injected)-",
			start_time_flag: "--review-started-at",
			start_time: "1700000000000",
			command:
				"'/tools/tsx' '/project/path with $HOME/agent'\"'\"'s-hooks.ts' '--review-prefix' 'review-$(touch injected)-' '--review-started-at' '1700000000000'",
		});
	});
});
