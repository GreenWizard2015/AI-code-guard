import { TWO_COLUMN_MARKDOWN_DIVIDER } from "src/constants";
import {
	PERFORMANCE_CACHE_MISS_FILES_LABEL,
	PERFORMANCE_CACHE_MISS_NONE_LABEL,
	PERFORMANCE_CACHE_SECTION_HEADING,
	PERFORMANCE_CACHE_TABLE_DIVIDER,
	PERFORMANCE_CACHE_TABLE_HEADER,
} from "src/core/support/reporting/constants";
import type { PerformanceReportOptions } from "src/model_types";
import type { CacheStatistic, LintStageDuration } from "src/runtime_types";

/** Responsibilities: _performance document formatting_, _language file counts_. **/
export class PerformanceReport {
	private readonly _root: string;
	private readonly _files: readonly string[];
	private readonly _durations: readonly LintStageDuration[];
	private readonly _cache_statistics: readonly CacheStatistic[];

	/** Responsibilities: _cache summary rows_. **/
	private cache_rows(): string[] {
		return this._cache_statistics.map((statistic) => {
			const lookups = statistic.hits + statistic.misses;
			return `| ${statistic.cache_name} | ${lookups} | ${statistic.hits} | ${statistic.misses} |`;
		});
	}

	/** Responsibilities: _cache miss formatting_. **/
	private cache_miss_lines(): string[] {
		const miss_files = Array.from(new Set(this._cache_statistics.flatMap((statistic) => statistic.miss_files))).sort();
		if (miss_files.length === 0) {
			return [PERFORMANCE_CACHE_MISS_NONE_LABEL];
		}
		const lines = [PERFORMANCE_CACHE_MISS_FILES_LABEL];
		for (const file of miss_files) {
			lines.push(`- \`${file}\``);
		}
		return lines;
	}

	/** Responsibilities: _cache report section_. **/
	private cache_summary(): string[] {
		const rows = this.cache_rows();
		if (rows.length === 0) {
			return [PERFORMANCE_CACHE_SECTION_HEADING, "", "No cache lookups recorded."];
		}
		const lines = [
			PERFORMANCE_CACHE_SECTION_HEADING,
			"",
			PERFORMANCE_CACHE_TABLE_HEADER,
			PERFORMANCE_CACHE_TABLE_DIVIDER,
			...rows,
		];
		lines.push("", ...this.cache_miss_lines());
		return lines;
	}

	/** Responsibilities: _initialization performance report_. **/
	public constructor(options: PerformanceReportOptions) {
		this._root = options.root;
		this._files = options.files;
		this._durations = options.durations;
		this._cache_statistics = options.cache_statistics;
	}

	/** Responsibilities: _reporting source file counts_. **/
	public file_summary(): string {
		const typescript_files = this._files.filter((file) => file.endsWith(".ts") || file.endsWith(".tsx")).length;
		const python_files = this._files.filter((file) => file.endsWith(".py")).length;
		const lines = [
			`- TypeScript files: ${typescript_files}`,
			`- Python files: ${python_files}`,
			`- Total files: ${this._files.length}`,
		];
		return lines.join("\n");
	}

	/** Responsibilities: _rendering complete performance document_. **/
	public performance_document(): string {
		const root_durations = this._durations.filter((stage) => !stage.name.includes("."));
		const total_duration = root_durations.reduce((total, stage) => total + stage.duration_ms, 0);
		const rows = this._durations.map((stage) => `| ${stage.name} | ${(stage.duration_ms / 1000).toFixed(3)} sec |`);
		rows.push(`| Total measured stages | ${(total_duration / 1000).toFixed(3)} sec |`);
		const lines = [
			"# Linter performance",
			"",
			`- Project root: \`${this._root}\``,
			this.file_summary(),
			"",
			...this.cache_summary(),
			"",
			"| Stage | Duration |",
			TWO_COLUMN_MARKDOWN_DIVIDER,
			...rows,
			"",
		];
		return lines.join("\n");
	}
}
