import type ts from "typescript";

/** Responsibilities: _call signature container_. **/
export type TypeScriptCallSignatureContainer = { readonly members: ts.NodeArray<ts.TypeElement> };
