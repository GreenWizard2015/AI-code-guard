import type {
	TypeScriptSourceFileCacheAdapterProtocol,
	TypeScriptSourceFileCacheEntry,
	TypeScriptSourceFileCacheState,
	TypeScriptSourceFileRequest,
} from "src/core/context/type_script_source_file_cache_types";
import ts from "typescript";

/** Responsibilities: _parsed TypeScript source-file reuse_, _bounded memory retention_. **/
export class TypeScriptSourceFileCache implements TypeScriptSourceFileCacheAdapterProtocol {
	private readonly _maximum_source_characters: number;
	private readonly _maximum_source_files: number;
	private readonly _state: TypeScriptSourceFileCacheState;

	/** Responsibilities: _source cache entry removal_. **/
	private remove(file: string): void {
		const cached = this._state.source_files.get(file);
		if (cached === undefined) {
			return;
		}
		this._state.source_characters -= cached.text.length;
		this._state.source_files.delete(file);
	}

	/** Responsibilities: _least-recent source eviction_. **/
	private evict_oldest(): void {
		const oldest = this._state.source_files.keys().next();
		if (oldest.done) {
			return;
		}
		this.remove(oldest.value);
	}

	/** Responsibilities: _source cache capacity decision_. **/
	private capacity_exceeded(text: string): boolean {
		const entry_capacity_reached = this._state.source_files.size >= this._maximum_source_files;
		const text_capacity_reached = this._state.source_characters + text.length > this._maximum_source_characters;
		return entry_capacity_reached || text_capacity_reached;
	}

	/** Responsibilities: _source cache admission_. **/
	private cache_admission_rejected(text: string): boolean {
		if (this._maximum_source_files === 0) {
			return true;
		}
		return text.length > this._maximum_source_characters;
	}

	/** Responsibilities: _source cache retention_. **/
	private retain_source_file(file: string, entry: TypeScriptSourceFileCacheEntry): void {
		while (this.capacity_exceeded(entry.text)) {
			this.evict_oldest();
		}
		this._state.source_files.set(file, entry);
		this._state.source_characters += entry.text.length;
	}

	/** Responsibilities: _source file caching_. **/
	private cache_source_file(request: TypeScriptSourceFileRequest): ts.SourceFile {
		const parsed = ts.createSourceFile(
			request.file,
			request.text,
			ts.ScriptTarget.Latest,
			true,
			request.script_kind,
		);
		this._state.parsed_file_total += 1;
		this.remove(request.file);
		if (this.cache_admission_rejected(request.text)) {
			return parsed;
		}
		this.retain_source_file(request.file, {
			text: request.text,
			script_kind: request.script_kind,
			source_file: parsed,
		});
		return parsed;
	}

	/** Responsibilities: _cache initialization_. **/
	public constructor(
		maximum_source_characters = 8_000_000,
		maximum_source_files = 16_000,
	) {
		this._maximum_source_characters = Math.max(0, maximum_source_characters);
		this._maximum_source_files = Math.max(0, maximum_source_files);
		this._state = {
			source_files: new Map<string, TypeScriptSourceFileCacheEntry>(),
			source_characters: 0,
			parsed_file_total: 0,
		};
	}

	/** Responsibilities: _TypeScript source access_. **/
	public source_file(request: TypeScriptSourceFileRequest): ts.SourceFile {
		const cached = this._state.source_files.get(request.file);
		const cache_hit =
			cached !== undefined && cached.text === request.text && cached.script_kind === request.script_kind;
		if (cache_hit && cached !== undefined) {
			this._state.source_files.delete(request.file);
			this._state.source_files.set(request.file, cached);
			return cached.source_file;
		}
		return this.cache_source_file(request);
	}

	/** Responsibilities: _parsed source file total_. **/
	public parsed_file_total(): number {
		return this._state.parsed_file_total;
	}
}
