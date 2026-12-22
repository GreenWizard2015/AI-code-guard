import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { ObjectCallableAliasesContract, ObjectLiteralAliasesContract } from "src/shared_services_protocols";
import type { FakeObjectContract } from "src/shared_services_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstDeclarationAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import type { TypeScriptTypeNameLookupContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _object return input_. **/
export type ObjectLiteralReturnsOptions = {
	project_contract_names: ReadonlySet<string>;
	project_interface_names: ReadonlySet<string>;
	project_class_names: ReadonlySet<string>;
	local_type_aliases: ReadonlySet<string>;
	fake_object: FakeObjectContract;
	expression_names: ExpressionNamesContract;
	declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _callable alias collection state_. **/
export type ObjectCallableBindingPatternState = {
	expression_names: ExpressionNamesContract;
	fake_object: FakeObjectContract;
	aliases: Set<string>;
	declaration_adapters: TypeScriptAstDeclarationAdapterDependencies;
	expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	typescript_adapters: TypeScriptModuleAdapterDependencies;
};

/** Responsibilities: _destructured alias lookup_. **/
export interface DestructuredAliasCollectorContract {
	aliases(): ReadonlySet<string>;
	contains(name: string): boolean;
}

/** Responsibilities: _destructured alias scope inputs_. **/
export type DestructuredAliasScopeOptions = {
	fake_object: FakeObjectContract;
	expression_names: ExpressionNamesContract;
	declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	ast_adapters: TypeScriptAstAdapterDependencies;
	scope: ts.Node;
};

/** Responsibilities: _callable output type request_. **/
export type ObjectReturnTypeCheckRequest = {
	node: ts.Node;
	contract_names: TypeScriptTypeNameLookupContract;
};

/** Responsibilities: _callable output match state_. **/
export type ObjectCallableOutputMatchState = {
	is_callable: boolean;
	matches: boolean;
};

/** Responsibilities: _callable expression dependencies_. **/
export type ObjectCallableExpressionDependencies = {
	expression_names: ExpressionNamesContract;
	fake_object: FakeObjectContract;
	object_aliases: ObjectLiteralAliasesContract;
	callable_aliases: ObjectCallableAliasesContract;
	return_statement: ts.ReturnStatement;
	ast_adapters: TypeScriptAstAdapterDependencies;
};
