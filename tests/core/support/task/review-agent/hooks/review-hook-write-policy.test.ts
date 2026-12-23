import "src/core/project-context/lint_project_context_creator";
import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { AgentHookApplication } from "src/core/support/task/review-agent/hooks/agent_hook_application";
import { NodePathAdapter } from "src/node_path_adapter";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { ExternalReviewProgressScenario } from "tests/bridge/ts/core/support/task/review-agent/external_review_progress_scenario";
import { ReviewHookFilePolicyFixture } from "tests/bridge/ts/core/support/task/review-agent/review-hook-file-policy-fixture";
import { PROJECT_ROOT } from "tests/core/constants";
import { HOOK_TOOL_CONTEXT } from "tests/core/constants";

describe("review hook write policy", () => {
	test("accepts an absolute finding path for the active stage", () => {
		const fixture = new ReviewHookFilePolicyFixture("review-hook-stage", new InMemoryFileIO());
		fixture.initialize(new Map());
		const { _root, _io } = fixture;
		const application = new AgentHookApplication(_io, _root, new NodePathAdapter(), new NodeCryptoAdapter());
		_io.create_directory(fixture.review_root());
		const finding = join(fixture.review_root(), "review-boundaries-worker-failure-cleanup.md");

		expect(
			application.decision(
				fixture.payload(_root, "Write", { ...HOOK_TOOL_CONTEXT, command: "", file_path: finding, path: "" }),
			).allowed,
		).toBe(true);
	});

	test("allows an external finding without installing a local template", () => {
		const scenario = new ExternalReviewProgressScenario();
		const setup = scenario.setup();
		const { file_io, payload, target_template_path } = setup;
		const application = new AgentHookApplication(file_io, PROJECT_ROOT, new NodePathAdapter(), new NodeCryptoAdapter());
		const decision = application.decision(payload);

		expect({
			allowed: decision.allowed,
			target_template_exists: file_io.file(target_template_path).path_exists(),
		}).toEqual({
			allowed: true,
			target_template_exists: false,
		});
	});

	test("renders installed review progress for an external project", () => {
		const scenario = new ExternalReviewProgressScenario();
		const setup = scenario.setup();
		const { file_io, payload } = setup;
		const application = new AgentHookApplication(file_io, PROJECT_ROOT, new NodePathAdapter(), new NodeCryptoAdapter());
		const decision = application.decision(payload);
		const response = application.response({ payload, decision });
		const expected_response =
			'{"hookSpecificOutput":{"hookEventName":"PostToolUse","additionalContext":"Defects remaining to find: 9. ' +
			'Continue reviewing."}}';

		expect(response).toBe(expected_response);
	});

	test("rejects symlink writes but allows regular finding files", () => {
		const fixture = new ReviewHookFilePolicyFixture("review-hook-write-symlink", new InMemoryFileIO());
		fixture.initialize(new Map());
		const { _root, _io } = fixture;
		const application = new AgentHookApplication(_io, _root, new NodePathAdapter(), new NodeCryptoAdapter());
		const directory = fixture.review_root();
		_io.create_directory(directory);
		const linked_finding = join(directory, "review-boundaries-linked.md");
		_io.file(join(_root, "source.ts")).write_text("export const value = 1;\n");
		_io.create_symbolic_link(linked_finding, join(_root, "source.ts"));
		const input = { ...HOOK_TOOL_CONTEXT, command: "", file_path: linked_finding, path: "" };
		const linked_file = application.decision(fixture.payload(_root, "Write", input)).allowed;
		const ordinary_file = application.decision(
			fixture.payload(_root, "Write", { ...input, file_path: join(directory, "review-boundaries-ordinary.md") }),
		).allowed;
		expect({ linked_file, ordinary_file }).toEqual({
			linked_file: false,
			ordinary_file: true,
		});
	});

	test("rejects a symlinked review directory", () => {
		const fixture = new ReviewHookFilePolicyFixture("review-hook-directory-symlink", new InMemoryFileIO());
		fixture.initialize(new Map());
		const { _root, _io } = fixture;
		const application = new AgentHookApplication(_io, _root, new NodePathAdapter(), new NodeCryptoAdapter());
		const directory = fixture.review_root();
		const outside = join(_root, "outside-review");
		_io.create_directory(directory);
		_io.create_directory(outside);
		_io.remove_directory(directory);
		_io.create_symbolic_link(directory, outside);
		const allowed = application.decision(
			fixture.payload(_root, "Write", {
				...HOOK_TOOL_CONTEXT,
				command: "",
				file_path: join(directory, "review-boundaries.md"),
				path: "",
			}),
		).allowed;

		expect(allowed).toBe(false);
	});

	test("denies writes without the active review prefix", () => {
		const fixture = new ReviewHookFilePolicyFixture("review-hook-missing-prefix", new InMemoryFileIO());
		fixture.initialize(new Map());
		const { _root, _io } = fixture;
		const application = new AgentHookApplication(_io, _root, new NodePathAdapter(), new NodeCryptoAdapter());
		_io.create_directory(fixture.review_root());
		const decision = application.decision({
			...fixture.payload(_root, "Write", {
				...HOOK_TOOL_CONTEXT,
				command: "",
				file_path: ".ai-code-guard/review/review-boundaries-finding.md",
				path: "",
			}),
			review_prefix: "",
		});

		expect(decision.allowed).toBe(false);
	});
});
