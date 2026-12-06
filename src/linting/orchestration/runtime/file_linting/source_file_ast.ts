import { PYTHON_LANGUAGE, TYPESCRIPT_LANGUAGE } from "src/constants";
import type { SourceFileResolverContract } from "src/core/project-source/types";
import type { NormalizedAstFile } from "src/model/ast/normalized_ast_types";
import type { SourceFileAstContract } from "src/source_protocols";
import type { CodingRuleSourceData } from "src/source_types";
import type { ParseLanguage } from "src/types";
import type { TypeScriptPrecomputedRuleResultsStateContract } from "src/typescript_analysis_protocols";
import type { TypeScriptAstTraversalContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _source record storage_, _source language classification_. **/
export class SourceFileAst implements SourceFileAstContract {
	private readonly _file: string;
	private readonly _text: string;
	private readonly _normalized_ast: NormalizedAstFile;
	private readonly _source_file: ts.SourceFile;
	private readonly _source_resolver: SourceFileResolverContract;
	private readonly _traversal: TypeScriptAstTraversalContract;
	private readonly _precomputed_rule_results: TypeScriptPrecomputedRuleResultsStateContract;

	/** Responsibilities: _source record initialization_. **/
	public constructor(source: CodingRuleSourceData) {
		this._file = source.file;
		this._text = source.text;
		this._normalized_ast = source.normalized_ast;
		this._source_file = source.source_file;
		this._source_resolver = source.source_resolver;
		this._traversal = source.traversal;
		this._precomputed_rule_results = source.precomputed_rule_results;
	}

	/** Responsibilities: _source language classification_. **/
	public language(): ParseLanguage {
		if (this._file.endsWith(".py")) {
			return PYTHON_LANGUAGE;
		}
		return TYPESCRIPT_LANGUAGE;
	}

	/** Responsibilities: _Python source classification_. **/
	public python(): boolean {
		return this.language() === PYTHON_LANGUAGE;
	}

	/** Responsibilities: _TypeScript source classification_. **/
	public typescript(): boolean {
		return this.language() === TYPESCRIPT_LANGUAGE;
	}

	/** Responsibilities: _coding source access_. **/
	public snapshot(): CodingRuleSourceData {
		return {
			file: this._file,
			text: this._text,
			normalized_ast: this._normalized_ast,
			source_file: this._source_file,
			source_resolver: this._source_resolver,
			traversal: this._traversal,
			precomputed_rule_results: this._precomputed_rule_results,
		};
	}
}
