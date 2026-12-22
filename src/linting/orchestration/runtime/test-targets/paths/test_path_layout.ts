import type { TestPathLayoutContract } from "src/testing_protocols";

/** Responsibilities: _test path layout_, _category placement policy_. **/
export class TestPathLayout implements TestPathLayoutContract {
	private readonly _central_root_selected: boolean;

	/** Responsibilities: _resolver initialization_. **/
	public constructor(central_root_selected: boolean) {
		this._central_root_selected = central_root_selected;
	}

	/** Responsibilities: _category path segments_. **/
	public route(category: string): string[] {
		const segments = ["tests"];
		if (this._central_root_selected) {
			segments.push("e2e", category);
		} else {
			segments.push(category, "e2e");
		}
		return segments;
	}

	/** Responsibilities: _test path resolution_. **/
	public resolve(path: string, category: string): string {
		const segments = path.split("\\").join("/").split("/");
		const tests_index = segments.indexOf("tests");
		const category_index = segments.indexOf(category, tests_index + 1);
		const remainder = segments.slice(category_index + 1);
		if (!this._central_root_selected) {
			const integration_index = remainder.indexOf("e2e");
			if (integration_index >= 0) {
				remainder.splice(integration_index, 1);
			}
		}
		const resolved = this.route(category);
		resolved.push(...remainder);
		return resolved.join("/");
	}
}
