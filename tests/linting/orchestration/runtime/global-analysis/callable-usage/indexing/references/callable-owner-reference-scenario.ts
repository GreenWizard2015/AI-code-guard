import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { SourceReferenceIndex } from "src/core/source_reference_index";
import type { CallableUsageReferences } from "src/linting/orchestration/runtime/global-analysis/callable-usage/indexing/references/callable_usage_references";
import { CallableUsageReferences as CallableUsageReferencesValue } from "src/linting/orchestration/runtime/global-analysis/callable-usage/indexing/references/callable_usage_references";
import { MethodFileIndex } from "src/linting/orchestration/runtime/global-analysis/callable-usage/indexing/method_file_index";
import { OwnerReferenceIndex } from "src/linting/orchestration/runtime/global-analysis/callable-usage/ownership/owner_reference_index";
import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import { CallableOwnerReferenceState } from "tests/linting/orchestration/runtime/global-analysis/callable-usage/indexing/references/types";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

/** Responsibilities: _callable reference analysis_, _owner bucket ordering_. **/
export class CallableOwnerReferenceScenario {
	/** Responsibilities: _target reference fixture population_. **/
	private append_target_references(references: CallableUsageReferences): void {
		const source = ["declare const worker: Worker;", "worker.target();", "worker.target();", "worker.target();"].join(
			"\n",
		);
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_options = ast_file_fixture.options("worker.ts", source);
		const ast_file = new TypeScriptAstFile("worker.ts", source, ast_options);
		const parsed = ast_file.normalized();
		const call_references = parsed.references.call_references.map((reference, index) => ({
			...reference,
			target_file: index === 1 ? "target-b.ts" : "target-a.ts",
		}));
		references.append_file({
			file: "worker.ts",
			absolute_file: "worker.ts",
			imports: new Set(),
			ast: { ...parsed, references: { ...parsed.references, call_references } },
			reference_aliases: [],
		});
	}

	/** Responsibilities: _target file reference count_. **/
	public target_file_reference_count(target_file: string): number {
		const references = new CallableUsageReferencesValue(
			new SourceReferenceIndex<string>(),
			new OwnerReferenceIndex(),
			new MethodFileIndex(),
		);
		this.append_target_references(references);
		const snapshot = references.snapshot(new Set());
		const method_owner_references = snapshot.method_owner_references;
		const target_owners = method_owner_references.get("target");
		if (target_owners === undefined) {
			return 0;
		}
		const owner_references = target_owners.get("Worker");
		if (owner_references === undefined) {
			return 0;
		}
		let target_count = 0;
		for (const owner_reference of owner_references) {
			if (owner_reference.reference.target_file === target_file) {
				target_count += 1;
			}
		}
		return target_count;
	}

	/** Responsibilities: _target reference ordering_. **/
	public target_references(references: CallableUsageReferences): CallableOwnerReferenceState {
		this.append_target_references(references);
		const owner = references.snapshot(new Set()).references_by_file.get("worker.ts");
		if (owner === undefined) {
			return new CallableOwnerReferenceState(false, 0, -1, -1, -1);
		}
		const target_references = owner.owned_references("method", "target");
		let first_reference_line = -1;
		const [first_reference, second_reference, third_reference] = target_references;
		if (first_reference !== undefined) {
			first_reference_line = first_reference.line;
		}
		let second_reference_line = -1;
		if (second_reference !== undefined) {
			second_reference_line = second_reference.line;
		}
		let third_reference_line = -1;
		if (third_reference !== undefined) {
			third_reference_line = third_reference.line;
		}
		return new CallableOwnerReferenceState(
			true,
			target_references.length,
			first_reference_line,
			second_reference_line,
			third_reference_line,
		);
	}
}
