import type { AstClassNode, AstPythonImport, AstReferenceAlias } from "src/model/ast/normalized_ast_types";

export type AliasNameQuery = { readonly name: string; readonly references: readonly AstReferenceAlias[] };
export type AbstractBaseQuery = {
	readonly candidate_class: AstClassNode;
	readonly base_names: ReadonlySet<string>;
	readonly references: readonly AstReferenceAlias[];
};
export type AbstractMethodQuery = {
	readonly method_owner: AstClassNode;
	readonly decorator_names: ReadonlySet<string>;
	readonly references: readonly AstReferenceAlias[];
};
export type AbstractClassQuery = {
	readonly declaration: AstClassNode;
	readonly imports: readonly AstPythonImport[];
	readonly references: readonly AstReferenceAlias[];
};
