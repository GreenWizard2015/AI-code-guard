import type {
	ImportedHelperSource,
	ProcessAnalysisResultContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import { FoundCallbackValue as FoundProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import { FoundCallbackValue as MissingProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type ts from "typescript";

/** Responsibilities: _helper source lookup_, _test helper source classification_. **/
export class ImportedHelperSourceIndex {
	private readonly _source_files: ReadonlyMap<string, ts.SourceFile>;

	/** Responsibilities: _helper source path normalization_. **/
	private normalize_path(path: string): string {
		const segments: string[] = [];
		for (const segment of path.replaceAll("\\", "/").split("/")) {
			if (segment.length === 0 || segment === ".") {
				continue;
			}
			if (segment === "..") {
				segments.pop();
				continue;
			}
			segments.push(segment);
		}
		return segments.join("/");
	}

	/** Responsibilities: _helper source candidate paths_. **/
	private source_candidates(base: string): string[] {
		if (/\.(?:tsx?|mts|cts)$/u.test(base)) {
			return [base];
		}
		return [`${base}.ts`, `${base}.tsx`, `${base}.mts`, `${base}.cts`, `${base}/index.ts`];
	}

	/** Responsibilities: _source index initialization_. **/
	public constructor(source_files: ReadonlyMap<string, ts.SourceFile>) {
		this._source_files = source_files;
	}

	/** Responsibilities: _test helper source classification_. **/
	public test_helper_path(path: string): boolean {
		return path.startsWith("tests/");
	}

	/** Responsibilities: _relative helper source resolution_. **/
	public resolve(importer: string, specifier: string): ProcessAnalysisResultContract<ImportedHelperSource> {
		let base = this.normalize_path(specifier);
		if (specifier.startsWith(".")) {
			base = this.normalize_path(`${importer.split("/").slice(0, -1).join("/")}/${specifier}`);
		}
		for (const candidate of this.source_candidates(base)) {
			const source = this._source_files.get(candidate);
			if (source !== undefined) {
				return new FoundProcessAnalysisResult({ path: candidate, source });
			}
		}
		return new MissingProcessAnalysisResult();
	}
}
