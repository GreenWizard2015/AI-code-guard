import { describe, expect, test } from "@jest/globals";
import "src/core/project-context/lint_project_context_creator";
import "src/lint_stage_timer";
import { TestDataFactory } from "tests/core/test-data-factory";

import { SharedParameterAnalyzer } from "src/analysis/shared_parameter/shared_parameter_analyzer";
import { SharedParameterNeighborIndex } from "src/analysis/shared_parameter/shared_parameter_neighbor_index";
import { ExactIntersectionCases } from "tests/analysis/shared_parameter/exact-intersection-cases";

describe("shared parameter analyzer - reference intersections", () => {
	test("keeps one primitive node independent across reference roots", () => {
		const test_data_factory = new TestDataFactory();

		const id = test_data_factory.primitive_parameter("id", "string");
		const callables = [
			...Array.from({ length: 4 }, (_, index) =>
				test_data_factory.analyzed_callable(`from_a${index}`, index + 1, [
					test_data_factory.reference_parameter("ProjectA"),
					id,
				]),
			),
			...Array.from({ length: 4 }, (_, index) =>
				test_data_factory.analyzed_callable(`from_b${index}`, index + 10, [
					test_data_factory.reference_parameter("ProjectB"),
					id,
				]),
			),
		];
		const analyzer = new SharedParameterAnalyzer(callables, new SharedParameterNeighborIndex());

		const candidates = analyzer.collect_candidates();
		const project_a_candidates = test_data_factory.candidate_named(candidates, "id:string, value:ProjectA");
		const project_b_candidates = test_data_factory.candidate_named(candidates, "id:string, value:ProjectB");

		expect({
			project_a: project_a_candidates.map((candidate) => candidate.locations.length),
			project_b: project_b_candidates.map((candidate) => candidate.locations.length),
			combined: test_data_factory.candidate_named(candidates, "id:string, value:ProjectA, value:ProjectB"),
		}).toEqual({ project_a: [4], project_b: [4], combined: [] });
	});

	test("keeps disjoint bundles with equal support and different sizes", () => {
		const test_data_factory = new TestDataFactory();
		const id = test_data_factory.primitive_parameter("id", "string");
		const scope = test_data_factory.primitive_parameter("scope", "string");
		const callables = [
			...Array.from({ length: 3 }, (_, index) =>
				test_data_factory.analyzed_callable(`from_a${index}`, index + 1, [
					test_data_factory.reference_parameter("ProjectA"),
					id,
				]),
			),
			...Array.from({ length: 3 }, (_, index) =>
				test_data_factory.analyzed_callable(`from_b${index}`, index + 10, [
					test_data_factory.reference_parameter("ProjectB"),
					id,
					scope,
				]),
			),
		];

		const analyzer = new SharedParameterAnalyzer(callables, new SharedParameterNeighborIndex());
		const candidates = analyzer.collect_candidates();
		const project_a_candidates = test_data_factory.candidate_named(candidates, "id:string, value:ProjectA");
		const project_b_candidates = test_data_factory.candidate_named(
			candidates,
			"id:string, scope:string, value:ProjectB",
		);

		expect({
			project_a: project_a_candidates.map((candidate) => candidate.support),
			project_b: project_b_candidates.map((candidate) => candidate.support),
		}).toEqual({ project_a: [3], project_b: [3] });
	});

	test("uses the exact intersection instead of either node support", () => {
		const test_data_factory = new TestDataFactory();
		const exact_cases = new ExactIntersectionCases(new TestDataFactory());
		const analyzer = new SharedParameterAnalyzer(exact_cases._callables, new SharedParameterNeighborIndex());
		const candidates = analyzer.collect_candidates();
		const project_a_candidates = test_data_factory.candidate_named(candidates, "value:ProjectA");
		const project_b_candidates = test_data_factory.candidate_named(candidates, "value:ProjectB");
		const combined_candidates = test_data_factory.candidate_named(candidates, "value:ProjectA, value:ProjectB");

		expect({
			project_a: project_a_candidates.map((candidate) => candidate.support),
			project_b: project_b_candidates.map((candidate) => candidate.support),
			combined: combined_candidates.map((candidate) => candidate.support),
		}).toEqual({ project_a: [8], project_b: [6], combined: [4] });
	});

	test("keeps overlapping maximal bundles from competing extensions", () => {
		const test_data_factory = new TestDataFactory();
		const cases = new ExactIntersectionCases(new TestDataFactory());
		const callables = cases.overlapping_extensions();
		const analyzer = new SharedParameterAnalyzer(callables, new SharedParameterNeighborIndex());
		const candidates = analyzer.collect_candidates();
		const xz_candidates = test_data_factory.candidate_named(candidates, "value:Project, x:string, z:string");
		const yz_candidates = test_data_factory.candidate_named(candidates, "value:Project, y:string, z:string");

		expect({
			xz: xz_candidates.map((candidate) => candidate.support),
			yz: yz_candidates.map((candidate) => candidate.support),
		}).toEqual({ xz: [3], yz: [3] });
	});

	test("reports repeated primitive parameters by exact name and type", () => {
		const test_data_factory = new TestDataFactory();
		const callables = [
			...Array.from({ length: 3 }, (_, index) =>
				test_data_factory.analyzed_callable(`file${index}`, index + 1, [
					test_data_factory.primitive_parameter("file", "string"),
				]),
			),
			...Array.from({ length: 3 }, (_, index) =>
				test_data_factory.analyzed_callable(`path${index}`, index + 10, [
					test_data_factory.primitive_parameter("path", "string"),
				]),
			),
			...Array.from({ length: 3 }, (_, index) =>
				test_data_factory.analyzed_callable(`numericFile${index}`, index + 20, [
					test_data_factory.primitive_parameter("file", "number"),
				]),
			),
		];
		const analyzer = new SharedParameterAnalyzer(callables, new SharedParameterNeighborIndex());
		const candidates = analyzer.collect_candidates();

		const support_by_candidate = Object.fromEntries(
			candidates.map((candidate) => [candidate.nodes.map((node) => node.identity).join(", "), candidate.support]),
		);
		expect(support_by_candidate).toEqual({ "file:number": 3, "file:string": 3, "path:string": 3 });
	});

	test("includes repeated tooling types in shared parameter analysis", () => {
		const test_data_factory = new TestDataFactory();
		const callables = Array.from({ length: 4 }, (_, index) =>
			test_data_factory.analyzed_callable(`inspect${index}`, index + 1, [
				test_data_factory.basic_parameter("source_file", "ts.SourceFile"),
			]),
		);

		const analyzer = new SharedParameterAnalyzer(callables, new SharedParameterNeighborIndex());
		const candidates = analyzer.collect_candidates();

		const identities = candidates.flatMap((candidate) => candidate.nodes.map((node) => node.identity));
		expect(identities).toEqual(["source_file:ts.SourceFile"]);
	});

	test("returns the same dictionaries and candidates for reordered input", () => {
		const test_data_factory = new TestDataFactory();

		const parameters = [
			test_data_factory.reference_parameter("ProjectA"),
			test_data_factory.primitive_parameter("id", "string"),
		];
		const callables = Array.from({ length: 4 }, (_, index) =>
			test_data_factory.analyzed_callable(`read${index}`, index + 1, parameters),
		);
		const forward = new SharedParameterAnalyzer(callables, new SharedParameterNeighborIndex());
		const reversed_callables = [...callables];
		reversed_callables.reverse();
		const reordered_callables = reversed_callables.map((callable) => {
			const parameters = [...callable.parameters];
			parameters.reverse();
			return { ...callable, parameters };
		});
		const reversed = new SharedParameterAnalyzer(reordered_callables, new SharedParameterNeighborIndex());

		expect([...reversed.shared_parameters()]).toEqual([...forward.shared_parameters()]);
		expect(reversed.collect_candidates()).toEqual(forward.collect_candidates());
	});

	test("does not report candidates from disjoint reference supports", () => {
		const test_data_factory = new TestDataFactory();

		const callables = Array.from({ length: 20 }, (_, type_index) =>
			Array.from({ length: 3 }, (_, location_index) => {
				const location_base = type_index * 10;
				const location = location_base + location_index + 1;
				return test_data_factory.analyzed_callable(`type${type_index}_${location_index}`, location, [
					test_data_factory.reference_parameter(`Project${type_index}`),
				]);
			}),
		).flat();

		const analyzer = new SharedParameterAnalyzer(callables, new SharedParameterNeighborIndex());
		const candidates = analyzer.collect_candidates();

		expect({
			candidate_count: candidates.length,
			composite_count: candidates.filter((candidate) => candidate.nodes.length > 1).length,
		}).toEqual({ candidate_count: 20, composite_count: 0 });
	});

	test("applies usage and callable support thresholds independently", () => {
		const test_data_factory = new TestDataFactory();

		const callables = Array.from({ length: 2 }, (_, index) =>
			test_data_factory.analyzed_callable(`read${index}`, index + 1, [
				test_data_factory.reference_parameter("RecordData"),
			]),
		);
		const below_threshold = new SharedParameterAnalyzer(callables, new SharedParameterNeighborIndex());
		const at_threshold = new SharedParameterAnalyzer(
			[
				...callables,
				test_data_factory.analyzed_callable("read2", 3, [test_data_factory.reference_parameter("RecordData")]),
			],
			new SharedParameterNeighborIndex(),
		);

		expect(below_threshold.collect_candidates()).toEqual([]);
		expect(at_threshold.collect_candidates()).toEqual([expect.objectContaining({ support: 3 })]);
	});

	test("returns no candidates for a mixed function and method input scope", () => {
		const test_data_factory = new TestDataFactory();

		const callables = [
			test_data_factory.analyzed_callable("read", 1, [test_data_factory.reference_parameter("RecordData")]),
			test_data_factory.analyzed_callable(
				"Service.write",
				2,
				[test_data_factory.reference_parameter("RecordData")],
				"fixture.ts",
				"method",
			),
		];

		const analyzer = new SharedParameterAnalyzer(callables, new SharedParameterNeighborIndex());
		expect(analyzer.collect_candidates()).toEqual([]);
	});
});
