import type { CallableOwnershipMatchOptions } from "src/linting/orchestration/runtime/global-analysis/callable-usage/ownership/types";
import type { CallableNameRelationsResolver } from "src/runtime_types";
import type { AstClassNode, AstClassNodeIdentity, CallableOwnershipRequest } from "src/types";

/** Responsibilities: _callable owner matching_, _interface method matching_. **/
export class CallableOwnershipMatch {
	private readonly _request: CallableOwnershipRequest;
	private readonly _options: CallableOwnershipMatchOptions;
	private readonly _class_identity: AstClassNodeIdentity;
	private readonly _candidate_class_node: AstClassNode;
	private readonly _candidate_class_identity: string;

	/** Responsibilities: _reachable type identity traversal_. **/
	private walk_names(start: string, related: CallableNameRelationsResolver): Set<string> {
		const pending = [start];
		const visited = new Set<string>();
		while (pending.length > 0) {
			const current = pending.pop();
			if (!current || visited.has(current)) {
				continue;
			}
			visited.add(current);
			pending.push(...related(current));
		}
		return visited;
	}

	/** Responsibilities: _interface method type lookup_. **/
	private type_names(type_name: string): ReadonlySet<string> {
		const source_file = this._request.source_file;
		const cache_key = `${source_file}::${type_name}`;
		const cached = this._options.type_names_cache.get(cache_key);
		if (cached !== undefined) {
			return cached;
		}
		const members = this._options.identities.visible_type_members(type_name, source_file);
		let names: Set<string>;
		if (members.length === 0) {
			names = new Set([type_name]);
		} else {
			names = this.walk_names(type_name, (name) => this._options.identities.visible_type_members(name, source_file));
		}
		this._options.type_names_cache.set(cache_key, names);
		return names;
	}

	/** Responsibilities: _interface method declaration lookup_. **/
	private type_member_names(type_name: string): ReadonlySet<string> {
		const cache_key = `${this._request.source_file}::${type_name}`;
		const cached = this._options.type_members_cache.get(cache_key);
		if (cached !== undefined) {
			return cached;
		}
		const names = new Set(this._options.identities.visible_type_members(type_name, this._request.source_file));
		this._options.type_members_cache.set(cache_key, names);
		return names;
	}

	/** Responsibilities: _shared concrete descendant matching_. **/
	private shares_concrete_subclass(): boolean {
		const definition_identity = `${this._request.definition_file}::${this._class_identity.name}`;
		for (const descendant of this._options.concrete_descendant_index.candidates([definition_identity])) {
			if (this._options.identities.class_ancestors(descendant).has(this._candidate_class_identity)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _declared method ownership_. **/
	private declared_method_owner(): boolean {
		const { owner } = this._request;
		const definition_identity = `${this._request.definition_file}::${this._class_identity.name}`;
		if (this._candidate_class_node.identity.name === this._class_identity.name) {
			return this._candidate_class_identity === definition_identity;
		}
		for (const interface_name of this._options.class_interfaces) {
			if (interface_name === owner) {
				return true;
			}
		}
		return this.matches_interface();
	}

	/** Responsibilities: _class hierarchy ownership_. **/
	private hierarchy_owner(): boolean {
		const definition_identity = `${this._request.definition_file}::${this._class_identity.name}`;
		const owner_inherits_definition = this._options.identities
			.class_ancestors(this._candidate_class_identity)
			.has(definition_identity);
		if (owner_inherits_definition) {
			return true;
		}
		const definition_inherits_owner = this._options.identities
			.class_ancestors(definition_identity)
			.has(this._candidate_class_identity);
		if (definition_inherits_owner) {
			return true;
		}
		if (this.shares_concrete_subclass()) {
			return true;
		}
		return false;
	}

	/** Responsibilities: _related type ownership_. **/
	private related_type_owner(): boolean {
		if (this.hierarchy_owner()) {
			return true;
		}
		const separator = this._candidate_class_identity.lastIndexOf("::");
		const candidate_class_file = this._candidate_class_identity.slice(0, separator);
		return this._options.symbols
			.type_member_names(this._candidate_class_node.identity.name, candidate_class_file)
			.has(this._request.method_name);
	}

	/** Responsibilities: _callable ownership evaluation initialization_. **/
	public constructor(options: CallableOwnershipMatchOptions) {
		this._request = options.request;
		this._options = options;
		this._class_identity = options.request.class_node.identity;
		this._candidate_class_node = options.candidate_class_node;
		this._candidate_class_identity = options.candidate_class_identity;
	}

	/** Responsibilities: _interface method contract lookup_. **/
	public matches_interface(): boolean {
		for (const interface_name of this._options.class_interfaces) {
			const names = this.type_names(interface_name);
			for (const name of names) {
				if (this.type_member_names(name).has(this._request.method_name)) {
					return true;
				}
			}
		}
		return false;
	}

	/** Responsibilities: _callable ownership resolution_. **/
	public match(): boolean {
		if (this.declared_method_owner()) {
			return true;
		}
		return this.related_type_owner();
	}
}
