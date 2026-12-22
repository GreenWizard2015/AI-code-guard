import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { BoundaryFailureCategory } from "src/analysis_protocols";
import { ProjectAnalysisIdentity } from "src/project_analysis_identity";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodePathAdapter } from "src/node_path_adapter";
import { BoundaryFailureClassifier } from "src/io/boundary_failure_classifier";
import { SYSTEM_FAILURE_CODES } from "src/io/constants";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";

describe("shared boundary failure policy", () => {
	test("classifies operating system failures by category", () => {
		const classifier = new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES);
		const temporary_directory = mkdtempSync(join(process.cwd(), ".boundary-failure-"));
		let filesystem_failure = "";
		try {
			readFileSync(join(temporary_directory, "missing-file"), "utf8");
		} catch (error) {
			filesystem_failure = String(error);
		} finally {
			rmSync(temporary_directory, { recursive: true, force: true });
		}
		const system_failure = classifier.check(filesystem_failure, BoundaryFailureCategory.System);
		const permission_failure = classifier.check(
			"EPERM: permission denied",
			BoundaryFailureCategory.Permission,
		);
		const ordinary_failure = classifier.check("ValueError: invalid request", BoundaryFailureCategory.System);

		expect({ system_failure, permission_failure, ordinary_failure }).toEqual({
			system_failure: true,
			permission_failure: true,
			ordinary_failure: false,
		});
	});

	test("injects one analysis classifier and keeps review-agent ownership local", () => {
		const project_identity_source = readFileSync(
			join(process.cwd(), "src/project_analysis_identity.ts"),
			"utf8",
		);
		const project_file_source = readFileSync(
			join(process.cwd(), "src/core/project-source/project_analysis_file_identity.ts"),
			"utf8",
		);
		const review_agent_source = readFileSync(
			join(process.cwd(), "src/core/support/task/review_agent_identity.ts"),
			"utf8",
		);
		const classifier = new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES);
		const analysis_identity = new ProjectAnalysisIdentity(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			"/virtual/analyzer",
			"/virtual/runtime",
		);
		const analysis_fingerprint = analysis_identity.analyzer();
		const classifier_category = BoundaryFailureCategory.System;
		const system_failure = classifier.check("ENOENT: missing file", classifier_category);
		const analysis_owner_constructs_classifier = project_identity_source.includes(
			"new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES)",
		);
		const source_file_receives_classifier = project_file_source.includes(
			"boundary_failures: SystemFailureClassificationContract",
		);
		const source_file_stores_classifier = project_file_source.includes("this._boundary_failures = boundary_failures");
		const source_file_checks_system_category = project_file_source.includes(
			"this._boundary_failures.check(String(error), BoundaryFailureCategory.System)",
		);
		const review_agent_constructs_classifier = review_agent_source.includes(
			"new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES)",
		);

		expect({
			analysis_owner_constructs_classifier,
			source_file_receives_classifier,
			source_file_stores_classifier,
			source_file_checks_system_category,
			review_agent_constructs_classifier,
			analysis_fingerprint_length: analysis_fingerprint.length,
			system_failure,
		}).toEqual({
			analysis_owner_constructs_classifier: true,
			source_file_receives_classifier: true,
			source_file_stores_classifier: true,
			source_file_checks_system_category: true,
			review_agent_constructs_classifier: true,
			analysis_fingerprint_length: 64,
			system_failure: true,
		});
	});
});
