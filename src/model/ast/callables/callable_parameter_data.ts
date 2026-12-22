import type { SourceFileResolverContract } from "src/core/project-source/types";
import { TypeScriptBooleanTypeAliases } from "src/model/ast/callables/type_script_boolean_type_aliases";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import ts from "typescript";

import type { CallableParameterDataContract } from "src/model/protocols";
import type { CallableTypeData, TypedArgument } from "src/model/types";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { SyntaxContract } from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";

/** Responsibilities: _template parameter resolution_, _callable type extraction_. **/
export class CallableParameterData implements CallableParameterDataContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _syntax: SyntaxContract;
	private readonly _boolean_aliases: TypeScriptBooleanTypeAliases;
	private readonly _callable_adapter: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _type_adapter: TypeScriptAstTypeNodeAdapterProtocol;

	/** Responsibilities: _normalization typed parameter argument_. **/
	private typed_argument(parameter: ts.ParameterDeclaration, template_names: ReadonlySet<string>): TypedArgument[] {
		if (!parameter.type || parameter.name.kind !== ts.SyntaxKind.Identifier) {
			return [];
		}
		const parameter_type = parameter.type.getText(this._source_file);
		let type = parameter_type;
		if (!template_names.has(parameter_type)) {
			type = this._boolean_aliases.normalized_type(parameter.type, this._source_file);
		}
		let kind = this._syntax.type_kind(parameter.type);
		if (template_names.has(type)) {
			kind = "template";
		}
		return [{ name: parameter.name.text, type, kind }];
	}

	/** Responsibilities: _collection generic names declared_. **/
	private append_function_templates(names: Set<string>, current: ts.Node): void {
		if (!this._callable_adapter.is_function_like(current)) {
			return;
		}
		if (current.typeParameters === undefined) {
			return;
		}
		for (const parameter of current.typeParameters) {
			names.add(parameter.name.text);
		}
	}

	/** Responsibilities: _collection generic names declared_. **/
	private append_class_templates(names: Set<string>, current: ts.Node): void {
		const class_declaration = this._callable_adapter.is_class_declaration(current);
		const class_expression = this._callable_adapter.is_class_expression(current);
		if (!class_declaration && !class_expression) {
			return;
		}
		if (current.typeParameters === undefined) {
			return;
		}
		for (const parameter of current.typeParameters) {
			names.add(parameter.name.text);
		}
	}

	/** Responsibilities: _collection generic names visible_. **/
	private template_names(template_callable: ts.SignatureDeclarationBase): ReadonlySet<string> {
		const names = new Set<string>();
		let current: ts.Node | undefined = template_callable;
		while (current !== undefined) {
			this.append_function_templates(names, current);
			this.append_class_templates(names, current);
			current = current.parent;
		}
		return names;
	}

	/** Responsibilities: _callable signature kind classification_. **/
	/** Responsibilities: _collection textual parameter types_. **/
	private parameter_types(type_callable: ts.SignatureDeclarationBase): string[] {
		const types: string[] = [];
		for (const parameter of type_callable.parameters) {
			if (parameter.type && this._type_adapter.is_type_reference(parameter.type)) {
				types.push(parameter.type.typeName.getText(this._source_file));
			}
		}
		return types;
	}

	/** Responsibilities: _initialization source file usage_. **/
	public constructor(
		source_file: ts.SourceFile,
		source_resolver: SourceFileResolverContract,
		module_resolver: TypeScriptModuleExportsContract,
		syntax: SyntaxContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._syntax = syntax;
		this._source_file = source_file;
		this._boolean_aliases = new TypeScriptBooleanTypeAliases(source_resolver, module_resolver, ast_adapters);
		this._callable_adapter = ast_adapters.declarations.callables;
		this._type_adapter = ast_adapters.module_analysis.type_nodes;
	}

	/** Responsibilities: _collection normalization typed arguments_. **/
	public typed_arguments(argument_callable: ts.SignatureDeclarationBase): TypedArgument[] {
		const template_names = this.template_names(argument_callable);
		const typed_arguments: TypedArgument[] = [];
		for (const parameter of argument_callable.parameters) {
			typed_arguments.push(...this.typed_argument(parameter, template_names));
		}
		return typed_arguments;
	}

	/** Responsibilities: _construction parameter output type_. **/
	public type_data(return_callable: ts.SignatureDeclarationBase): CallableTypeData {
		let return_type = "";
		if (return_callable.type !== undefined) {
			return_type = return_callable.type.getText(this._source_file);
		}
		return {
			parameter_types: this.parameter_types(return_callable),
			return_type,
		};
	}
}
