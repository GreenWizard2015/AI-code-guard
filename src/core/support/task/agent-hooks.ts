#!/usr/bin/env node
import { BoundaryFailureCategory } from "src/analysis_protocols";
import { REPORTING_MODULE_URL } from "src/constants";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { NodeAgentHookRuntimeAdapter } from "src/core/support/task/node_agent_hook_runtime_adapter";
import { REVIEW_PREFIX_ARGUMENT, REVIEW_STARTED_AT_ARGUMENT } from "src/core/support/task/review-agent/constants";
import { AgentHookApplication } from "src/core/support/task/review-agent/hooks/agent_hook_application";
import { HookPayloadNormalizer } from "src/core/support/task/review-agent/hooks/hook_payload_normalizer";
import { BoundaryFailureClassifier } from "src/io/boundary_failure_classifier";
import { SYSTEM_FAILURE_CODES } from "src/io/constants";
import { NodeFileIO } from "src/io/node_file_io";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodePlatformAdapter } from "src/node_platform_adapter";

(() => {
	const node_process_adapter = new NodeRuntimeAdapter();
	const json_adapter = new NodeRuntimeAdapter();
	const path_adapter = new NodePathAdapter();
	const node_platform_adapter = new NodePlatformAdapter();
	const runtime_adapter = new NodeAgentHookRuntimeAdapter(node_platform_adapter);
	const reporting_root = node_platform_adapter.resolve_file_path(REPORTING_MODULE_URL, "..");
	const process_arguments = node_process_adapter.arguments();
	const script = process_arguments[1];
	if (script === undefined) {
		return;
	}
	const resolved_script = path_adapter.resolve(script);
	const hook_module_path = runtime_adapter.module_file_path(import.meta.url);
	if (resolved_script !== hook_module_path) {
		return;
	}
	const application = new AgentHookApplication(
		new NodeFileIO(node_process_adapter.working_directory()),
		reporting_root,
		path_adapter,
		new NodeCryptoAdapter(),
	);
	const boundary_failures = new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES);
	try {
		const raw_payload = runtime_adapter.payload();
		let review_prefix = "";
		if (typeof raw_payload.review_prefix === "string") {
			review_prefix = raw_payload.review_prefix;
		}
		const prefix_index = process_arguments.indexOf(REVIEW_PREFIX_ARGUMENT);
		if (prefix_index >= 0) {
			const argument = process_arguments[prefix_index + 1];
			if (argument !== undefined) {
				review_prefix = argument;
			}
		}
		let review_start_ms = Number.POSITIVE_INFINITY;
		const timestamp_index = process_arguments.indexOf(REVIEW_STARTED_AT_ARGUMENT);
		if (timestamp_index >= 0) {
			const argument = process_arguments[timestamp_index + 1];
			if (argument !== undefined && Number.isFinite(Number(argument))) {
				review_start_ms = Number(argument);
			}
		}
		const normalizer = new HookPayloadNormalizer(review_prefix, review_start_ms);
		const normalized_payload = normalizer.normalize(raw_payload);
		const decision = application.decision(normalized_payload);
		const output = application.response({ payload: normalized_payload, decision });
		if (output !== "") {
			node_process_adapter.stdout_write(output);
			return;
		}
		node_process_adapter.stdout_write(json_adapter.encode(decision));
	} catch (error) {
		const failure = String(error);
		const expected_failure = boundary_failures.check(failure, BoundaryFailureCategory.CacheRead);
		if (!expected_failure) {
			throw error;
		}
		node_process_adapter.stderr_write(`Review hook failed: ${failure}\n`);
		node_process_adapter.terminate(2);
	}
})();
