import { createHash, randomUUID } from "node:crypto";
import type { NodeCryptoTokenAdapterProtocol } from "src/node_adapter_protocols";

/** Responsibilities: _cryptographic digest generation_, _unique token generation_. **/
export class NodeCryptoAdapter implements NodeCryptoTokenAdapterProtocol {
	/** Responsibilities: _text SHA-256 digest creation_. **/
	public digest_text(parts: Iterable<string>): string {
		const hash = createHash("sha256");
		for (const part of parts) {
			hash.update(part);
		}
		return hash.digest("hex");
	}

	/** Responsibilities: _byte SHA-256 digest creation_. **/
	public digest_bytes(parts: Iterable<Uint8Array>): string {
		const hash = createHash("sha256");
		for (const part of parts) {
			hash.update(part);
		}
		return hash.digest("hex");
	}

	/** Responsibilities: _unique token generation_. **/
	public unique_token(): string {
		return randomUUID();
	}
}
