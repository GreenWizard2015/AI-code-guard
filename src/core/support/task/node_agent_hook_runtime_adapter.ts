import { readFileSync } from "node:fs";
import type { NodeUrlAdapterProtocol } from "src/node_adapter_protocols";
import type { AgentHookRuntimeAdapterProtocol } from "src/core/support/task/review-agent/protocols";
import type { RawHookPayload, RawHookToolInput } from "src/core/support/task/review-agent/types";

/** Responsibilities: _hook path conversion_, _payload decoding_. **/
export class NodeAgentHookRuntimeAdapter implements AgentHookRuntimeAdapterProtocol {
	private readonly _node_url_adapter: NodeUrlAdapterProtocol;

	/** Responsibilities: _payload text validation_. **/
	private text_field(value: string | boolean): string {
		if (typeof value !== "string") {
			throw new Error("Review hook payload has invalid text fields.");
		}
		return value;
	}

	/** Responsibilities: _payload flag validation_. **/
	private boolean_field(value: string | boolean): boolean {
		if (typeof value !== "boolean") {
			throw new Error("Review hook payload has an invalid flag field.");
		}
		return value;
	}

	/** Responsibilities: _tool input validation_. **/
	private tool_input(value: RawHookToolInput): RawHookToolInput {
		if (typeof value !== "object" || value === null) {
			throw new Error("Review hook payload has invalid tool input.");
		}
		return {
			command: this.text_field(value.command),
			cmd: this.text_field(value.cmd),
			file_path: this.text_field(value.file_path),
			path: this.text_field(value.path),
			workdir: this.text_field(value.workdir),
			shell: this.text_field(value.shell),
			login: this.boolean_field(value.login),
		};
	}

	/** Responsibilities: _hook runtime adapter dependencies_. **/
	public constructor(node_url_adapter: NodeUrlAdapterProtocol) {
		this._node_url_adapter = node_url_adapter;
	}

	/** Responsibilities: _module URL conversion_. **/
	public module_file_path(module_url: string): string {
		return this._node_url_adapter.file_path(module_url);
	}

	/** Responsibilities: _hook payload decoding_. **/
	public payload(): RawHookPayload {
		const decoded = JSON.parse(readFileSync(0, "utf8"));
		if (typeof decoded !== "object" || decoded === null) {
			throw new Error("Review hook payload must be an object.");
		}
		return {
			event: this.text_field(decoded.event),
			hook_event_name: this.text_field(decoded.hook_event_name),
			stop_hook_active: this.boolean_field(decoded.stop_hook_active),
			tool_name: this.text_field(decoded.tool_name),
			tool_input: this.tool_input(decoded.tool_input),
			cwd: this.text_field(decoded.cwd),
			review_stage: this.text_field(decoded.review_stage),
			review_prefix: this.text_field(decoded.review_prefix),
		};
	}
}
