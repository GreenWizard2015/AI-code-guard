import { describe, expect, test } from "@jest/globals";
import { CompositionChain } from "src/linting/composition/components/composition_chain";
import { CompositionBoundaryFixture } from "tests/bridge/ts/core/composition_boundary_fixture";

describe("composition cache boundaries", () => {
	test("does not let a prior cycle truncate an acyclic source tail", () => {
		const root = process.cwd();
		const fixture = new CompositionBoundaryFixture();
		const graph = fixture.cycle_with_acyclic_tail_graph(root);
		const chain = new CompositionChain(graph);

		chain.chain(`${root}/src/A.ts:A`);
		const y_chain = chain.chain(`${root}/src/Y.ts:Y`);
		expect({
			first: y_chain[0],
			second: y_chain[1],
			third: y_chain[2],
			fourth: y_chain[3],
			count: y_chain.length,
		}).toEqual({ first: "Y", second: "D", third: "E", fourth: "F", count: 4 });
	});

	test("keeps a shared acyclic tail exact after bounded cycle analysis", () => {
		const root = process.cwd();
		const fixture = new CompositionBoundaryFixture();
		const graph = fixture.cycle_with_acyclic_tail_graph(root);
		const chain = new CompositionChain(graph);

		chain.chain(`${root}/src/A.ts:A`);
		expect(chain.depth(`${root}/src/Y.ts:Y`)).toBe(4);
	});
});
