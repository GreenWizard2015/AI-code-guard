import type { NodeCryptoAdapterProtocol } from "src/node_adapter_protocols";
import type { LintFileFingerprint } from "src/project_analysis_types";

/** Responsibilities: _lint cache identity digest_, _stable cache input encoding_. **/
export class LintExecutionCacheIdentity {
	private readonly _identity_parts: string[];
	private readonly _crypto_adapter: NodeCryptoAdapterProtocol;

	/** Responsibilities: _digest state initialization_. **/
	public constructor(identity_header: string, crypto_adapter: NodeCryptoAdapterProtocol) {
		this._identity_parts = [identity_header];
		this._crypto_adapter = crypto_adapter;
	}

	/** Responsibilities: _file selection identity_. **/
	public append_selection(selection: readonly string[]): void {
		this._identity_parts.push("[");
		const ordered_selection = [...selection];
		ordered_selection.sort();
		for (const file of ordered_selection) {
			this._identity_parts.push(`${file}\u0000`);
		}
		this._identity_parts.push("]");
	}

	/** Responsibilities: _file fingerprint identity encoding_. **/
	public append_fingerprints(fingerprints: readonly LintFileFingerprint[]): void {
		for (const fingerprint of fingerprints) {
			this._identity_parts.push(`${fingerprint.file}\u0000${fingerprint.content_hash}\u0000`);
		}
	}

	/** Responsibilities: _final cache identity retrieval_. **/
	public value(): string {
		return this._crypto_adapter.digest_text(this._identity_parts);
	}
}
