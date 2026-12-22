import type {
	JestHiddenOperationRecognizerContract,
	JestLocalAliasBinding,
	JestLocalAliasInitialization,
	JestLocalOperationAliasIndexOptions,
	JestLocalOperationAliasAstAdapters,
} from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/types";
import { JestLocalOperationImportAliases } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_local_operation_import_aliases";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionShapeAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest local operation aliases_, _test alias indexing_. **/
export class JestLocalOperationAliasIndex {
	private readonly _source_file: ts.SourceFile;
	private readonly _operation_names: Set<string>;
	private readonly _aliases: Set<string>;
	private readonly _namespaces: Set<string>;
	private readonly _test_names: Set<string>;
	private readonly _suite_names: Set<string>;
	private readonly _recognizer: JestHiddenOperationRecognizerContract;
	private readonly _import_aliases: JestLocalOperationImportAliases;
	private readonly _adapters: JestLocalOperationAliasAstAdapters;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _declaration_members: TypeScriptAstMemberDeclarationAdapterProtocol;

	/** Responsibilities: _local alias registration_. **/
	private register_local_alias(binding: JestLocalAliasBinding): void {
		if (this._namespaces.has(binding.source_name)) {
			this._namespaces.add(binding.local_name);
		}
		if (this._aliases.has(binding.source_name)) {
			this._aliases.add(binding.local_name);
		} else if (this._recognizer.recognizes_hidden_operation(this._adapters.identifier_factory.identifier(binding.source_name))) {
			this._aliases.add(binding.local_name);
		}
		if (this._test_names.has(binding.source_name)) {
			this._test_names.add(binding.local_name);
		}
		if (this._suite_names.has(binding.source_name)) {
			this._suite_names.add(binding.local_name);
		}
	}

	/** Responsibilities: _destructured alias registration_. **/
	private register_destructured_alias(element: ts.BindingElement): void {
		if (!this._expression_shape.is_identifier(element.name)) {
			return;
		}
		let imported_name = element.name.text;
		const property_name = element.propertyName;
		if (property_name !== undefined) {
			imported_name = property_name.getText(this._source_file);
		}
		if (this._operation_names.has(imported_name)) {
			this._aliases.add(element.name.text);
		}
		if (this._test_names.has(imported_name)) {
			this._test_names.add(element.name.text);
		}
		if (this._suite_names.has(imported_name)) {
			this._suite_names.add(element.name.text);
		}
	}

	/** Responsibilities: _destructured alias collection_. **/
	private collect_destructured_aliases(pattern: ts.ObjectBindingPattern): void {
		for (const element of pattern.elements) {
			this.register_destructured_alias(element);
		}
	}

	/** Responsibilities: _identifier operation aliases_. **/
	private collect_identifier_alias(initialization: JestLocalAliasInitialization): void {
		if (this._expression_shape.is_identifier(initialization.initializer)) {
			this.register_local_alias({
				local_name: initialization.local_name,
				source_name: initialization.initializer.text,
			});
			return;
		}
		if (this._recognizer.recognizes_hidden_operation(initialization.initializer)) {
			this._aliases.add(initialization.local_name);
		}
	}

	/** Responsibilities: _namespace destructured aliases_. **/
	private collect_namespace_aliases(pattern: ts.ObjectBindingPattern, initializer: ts.Expression): void {
		if (!this._expression_shape.is_identifier(initializer)) {
			return;
		}
		if (!this._namespaces.has(initializer.text)) {
			return;
		}
		this.collect_destructured_aliases(pattern);
	}

	/** Responsibilities: _local alias source_. **/
	private collect_local_alias(node: ts.VariableDeclaration): void {
		const initializer = node.initializer;
		if (initializer === undefined) {
			return;
		}
		if (this._expression_shape.is_identifier(node.name)) {
			this.collect_identifier_alias({ local_name: node.name.text, initializer });
			return;
		}
		if (this._declaration_members.is_object_pattern(node.name)) {
			this.collect_namespace_aliases(node.name, initializer);
		}
	}

	/** Responsibilities: _local alias index initialization_. **/
	public constructor(
		options: JestLocalOperationAliasIndexOptions,
		adapters: JestLocalOperationAliasAstAdapters,
	) {
		this._source_file = options.source_file;
		this._operation_names = options.operation_names;
		this._aliases = options.aliases;
		this._namespaces = options.namespaces;
		this._test_names = options.test_names;
		this._suite_names = options.suite_names;
		this._recognizer = options.recognizer;
		this._adapters = adapters;
		this._import_aliases = new JestLocalOperationImportAliases(options, adapters);
		this._expression_shape = adapters.expressions.shape;
		this._declaration_members = adapters.declarations.members;
	}

	/** Responsibilities: _framework import aliases_. **/
	public collect_import_aliases(): void {
		this._import_aliases.collect(this._source_file);
	}

	/** Responsibilities: _local alias discovery_. **/
	public collect_local_aliases(): void {
		while (true) {
			const previous_count =
				this._aliases.size + this._namespaces.size + this._test_names.size + this._suite_names.size;
			const visit = (node: ts.Node): void => {
				if (this._declaration_members.is_variable_declaration(node)) {
					this.collect_local_alias(node);
				}
				this._adapters.traversal.for_each_child(node, visit);
			};
			visit(this._source_file);
			const current_count = this._aliases.size + this._namespaces.size + this._test_names.size + this._suite_names.size;
			if (previous_count === current_count) {
				return;
			}
		}
	}
}
