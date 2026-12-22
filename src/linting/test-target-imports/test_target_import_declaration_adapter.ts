import type { TestTargetImportAstAdapters } from "src/linting/test-support/types";
import type { CallableDeclarationNameClassifier } from "src/linting/test-target-imports/types";
import type { TestTargetImportDeclarationAdapterProtocol } from "src/testing_protocols";
import type ts from "typescript";

/** Responsibilities: _declaration name lookup_, _AST name classification_. **/
export class TestTargetImportDeclarationAdapter implements TestTargetImportDeclarationAdapterProtocol {
	private readonly _declaration_classifiers: readonly CallableDeclarationNameClassifier[];

	/** Responsibilities: _AST adapter initialization_. **/
	public constructor(adapters: TestTargetImportAstAdapters) {
		const { callables, members, named } = adapters.declarations;
		this._declaration_classifiers = [
			(node, identifier) => callables.is_class_declaration(node) && node.name === identifier,
			(node, identifier) => callables.is_function_declaration(node) && node.name === identifier,
			(node, identifier) => callables.is_method_declaration(node) && node.name === identifier,
			(node, identifier) => named.is_interface_declaration(node) && node.name === identifier,
			(node, identifier) => named.is_type_alias(node) && node.name === identifier,
			(node, identifier) => named.is_enum_declaration(node) && node.name === identifier,
			(node, identifier) => named.is_module_declaration(node) && node.name === identifier,
			(node, identifier) => members.is_variable_declaration(node) && node.name === identifier,
			(node, identifier) => members.is_parameter(node) && node.name === identifier,
			(node, identifier) => members.is_property_declaration(node) && node.name === identifier,
			(node, identifier) => members.is_property_signature(node) && node.name === identifier,
			(node, identifier) => members.is_method_signature(node) && node.name === identifier,
		];
	}

	/** Responsibilities: _declaration name lookup_. **/
	public declaration_name(parent: ts.Node, identifier: ts.Identifier): boolean {
		for (const classify of this._declaration_classifiers) {
			if (classify(parent, identifier)) {
				return true;
			}
		}
		return false;
	}
}
