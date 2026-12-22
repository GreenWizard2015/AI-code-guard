import type { ObjectLookupContract } from "src/parser/types";
import type {
	AccessPropertyQuery,
	CallableProcessArgumentClassifier,
	CallableProcessReceiver,
	HelperProcessArgumentQuery,
	IdentifierPropertyQuery,
	IndexedPropertyQuery,
	ObjectLiteralPropertyQuery,
	ObjectPropertyQuery,
	ParameterPathQuery,
	ProcessElementQuery,
	ProcessParameterQuery,
	ProcessPropertyQuery,
	VariableInitializerQuery,
} from "src/type_script_create_require_import_collector_types";
import type ts from "typescript";

/** Responsibilities: _process helper path contract_. **/
export interface ProcessHelperPathContract {
	append_parameter_path(query: ParameterPathQuery): boolean;
}

/** Responsibilities: _process helper provenance contract_. **/
export interface ProcessHelperProvenanceContract extends ProcessHelperPathContract {
	node_process_parameter(query: ProcessParameterQuery, classify_argument: CallableProcessArgumentClassifier): boolean;
}

/** Responsibilities: _process object lookup contract_. **/
export interface ProcessObjectLookupContract {
	variable_initializer(query: VariableInitializerQuery): ObjectLookupContract;
	object_property(query: ObjectPropertyQuery): ObjectLookupContract;
}

/** Responsibilities: _process helper argument contract_. **/
export interface ProcessReceiverHelperArgumentsContract {
	argument_value(query: HelperProcessArgumentQuery): ObjectLookupContract;
	recognizes_process_argument(query: HelperProcessArgumentQuery): boolean;
}

/** Responsibilities: _process receiver alias contract_. **/
export interface ProcessReceiverObjectAliasesContract {
	property(query: ProcessPropertyQuery): boolean;
	element(query: ProcessElementQuery): boolean;
}

/** Responsibilities: _source binding property contract_. **/
export interface TypeScriptSourceBindingPropertiesContract {
	identifier_property(query: IdentifierPropertyQuery): ObjectLookupContract;
	access_property(query: AccessPropertyQuery): ObjectLookupContract;
	indexed_property(query: IndexedPropertyQuery): ObjectLookupContract;
	object_literal_property(query: ObjectLiteralPropertyQuery): ObjectLookupContract;
}

/** Responsibilities: _createRequire loader alias names_. **/
export interface TypeScriptCreateRequireLoaderAliasIndexContract {
	names(): ReadonlySet<string>;
	factory_loader(expression: ts.Expression): boolean;
}

export type ProcessHelperArgumentsDependencies = {
	readonly helpers: ProcessHelperPathContract;
	readonly objects: ProcessObjectLookupContract;
	readonly recognizes_process_receiver: CallableProcessReceiver;
};

export type ProcessReceiverArgumentPathQuery = {
	readonly query: HelperProcessArgumentQuery;
	readonly path: readonly string[];
};
