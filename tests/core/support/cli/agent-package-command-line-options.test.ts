import { describe, expect, test } from "@jest/globals";
import { CommandLineOptions } from "src/core/support/cli/command_line_options";
import { NodePathAdapter } from "src/node_path_adapter";

describe("agent package command line options", () => {
	test("defaults to one package and records whether --agents was explicit", () => {
		const defaults_parser = new CommandLineOptions(["node", "cli"], new NodePathAdapter());
		const configured_parser = new CommandLineOptions(["node", "cli", "--agents", "1"], new NodePathAdapter());
		const defaults = defaults_parser.value();
		const configured = configured_parser.value();

		expect({
			default_agent_mode: defaults.task.agent_mode,
			configured_agent_mode: configured.task.agent_mode,
		}).toEqual({
			default_agent_mode: { package_count: 1, test_target_links: [], recommend_agents: true },
			configured_agent_mode: { package_count: 1, test_target_links: [], recommend_agents: false },
		});
	});

	test.each(["0", "-1", "1.5", "abc"])("rejects invalid --agents value %s", (value) => {
		const parser = new CommandLineOptions(["node", "cli", "--agents", value], new NodePathAdapter());
		const result = parser.validated_options();
		expect({ valid: result.valid(), error_message: result.error_message() }).toEqual({
			valid: false,
			error_message: `Invalid --agents value: ${value}`,
		});
	});

	test("rejects --agents without a value", () => {
		const parser = new CommandLineOptions(["node", "cli", "--agents"], new NodePathAdapter());
		const result = parser.validated_options();
		expect({ valid: result.valid(), error_message: result.error_message() }).toEqual({
			valid: false,
			error_message: "Invalid --agents value: ",
		});
	});

	test("rejects the removed --files option", () => {
		const parser = new CommandLineOptions(["node", "cli", "--files", "selected.ts"], new NodePathAdapter());
		const result = parser.validated_options();
		expect({ valid: result.valid(), error_message: result.error_message() }).toEqual({
			valid: false,
			error_message: "Unknown CLI option: --files",
		});
	});

	test("enforces the hidden minimum batch size with default and explicit package modes", () => {
		const agent_parser = new CommandLineOptions(
			["node", "cli", "--agents", "2", "--batch-size", "9"],
			new NodePathAdapter(),
		);
		const solo_parser = new CommandLineOptions(["node", "cli", "--batch-size", "9"], new NodePathAdapter());
		const agent_result = agent_parser.validated_options();
		const solo_result = solo_parser.validated_options();
		expect({ valid: agent_result.valid(), error_message: agent_result.error_message() }).toEqual({
			valid: false,
			error_message: "Invalid --batch-size value for agent packages: expected at least 10.",
		});
		expect({ valid: solo_result.valid(), error_message: solo_result.error_message() }).toEqual({
			valid: false,
			error_message: "Invalid --batch-size value for agent packages: expected at least 10.",
		});
	});

	test("defaults review and source filter checks to disabled", () => {
		const command_line_options = new CommandLineOptions(["node", "cli"], new NodePathAdapter());
		const options = command_line_options.value();

		expect({
			review_agent: options.review.review_agent,
			skip_review: options.review.skip_review,
			check_source_filters: options.source_filter.check_source_filters,
		}).toEqual({
			review_agent: "none",
			skip_review: true,
			check_source_filters: false,
		});
	});

	test("enables forced architecture review explicitly", () => {
		const command_line_options = new CommandLineOptions(["node", "cli", "--force-review"], new NodePathAdapter());
		const options = command_line_options.value();
		expect({ skip_review: options.review.skip_review, force_review: options.review.force_review }).toEqual({
			skip_review: true,
			force_review: true,
		});
	});

	test("enables source filter diagnostic comparison explicitly", () => {
		const options_parser = new CommandLineOptions(["node", "cli", "--check-source-filters"], new NodePathAdapter());
		const options = options_parser.value();
		expect(options.source_filter.check_source_filters).toBe(true);
	});

	test.each(["codex", "cx", "cxa", "claude"] as const)("enables review with provider %s", (agent) => {
		const command_line_options = new CommandLineOptions(
			["node", "cli", "--review-agent", agent],
			new NodePathAdapter(),
		);
		const options = command_line_options.value();

		expect({ review_agent: options.review.review_agent, skip_review: options.review.skip_review }).toEqual({
			review_agent: agent,
			skip_review: false,
		});
	});
});
