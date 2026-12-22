import { FoundObjectLookup } from "src/parser/found_object_lookup";
import { MissingObjectLookup } from "src/parser/missing_object_lookup";
import type { ObjectLookupContract } from "src/parser/types";
import type {
	ProcessHelperArgumentsDependencies,
	ProcessHelperPathContract,
	ProcessObjectLookupContract,
	ProcessReceiverArgumentPathQuery,
} from "src/parser/analysis/module-resolution/protocols";
import type {
	CallableProcessReceiver,
	HelperProcessArgumentQuery,
} from "src/type_script_create_require_import_collector_types";

/** Responsibilities: _helper argument paths_, _process argument classification_. **/
export class ProcessReceiverHelperArguments {
	private readonly _helpers: ProcessHelperPathContract;
	private readonly _objects: ProcessObjectLookupContract;
	private readonly _recognizes_process_receiver: CallableProcessReceiver;

	/** Responsibilities: _helper argument path resolution_. **/
	private path_value(path_query: ProcessReceiverArgumentPathQuery): ObjectLookupContract {
		let value = path_query.query.argument;
		for (const property_name of path_query.path) {
			const property = this._objects.object_property({
				expression: value,
				property_name,
				call: path_query.query.call,
				visited: new Set(),
			});
			if (property.kind() !== "found") {
				return new MissingObjectLookup(path_query.query.call);
			}
			value = property.visit(
				() => value,
				(expression) => expression,
				() => value,
			);
		}
		return new FoundObjectLookup(value);
	}

	/** Responsibilities: _helper argument analysis initialization_. **/
	public constructor(dependencies: ProcessHelperArgumentsDependencies) {
		this._helpers = dependencies.helpers;
		this._objects = dependencies.objects;
		this._recognizes_process_receiver = dependencies.recognizes_process_receiver;
	}

	/** Responsibilities: _helper argument value lookup_. **/
	public argument_value(query: HelperProcessArgumentQuery): ObjectLookupContract {
		const path: string[] = [];
		const path_found = this._helpers.append_parameter_path({
			binding_name: query.parameter,
			expected_name: query.parameter_name,
			path,
		});
		if (!path_found) {
			return new MissingObjectLookup(query.call);
		}
		return this.path_value({ query, path });
	}

	/** Responsibilities: _helper process argument classification_. **/
	public recognizes_process_argument(query: HelperProcessArgumentQuery): boolean {
		const value = this.argument_value(query);
		return value.visit(
			() => false,
			(expression) =>
				this._recognizes_process_receiver({
					expression,
					call: query.call,
					visited: new Set(),
				}),
			() => false,
		);
	}
}
