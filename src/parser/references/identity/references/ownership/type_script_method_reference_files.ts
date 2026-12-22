import type { TypeScriptInstanceFilesContract, TypeScriptReferenceFileIndexContract } from "src/model/protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import { ResolvedTypeScriptDeclarationKind } from "src/type_script_module_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptMethodReferenceFilesOptions,
	TypeScriptPropertyReferenceIdentityContract,
} from "src/parser/references/identity/references/ownership/types";
import type { TypeScriptInheritedMethodsContract } from "src/type_script_reference_protocols";
import ts from "typescript";

/** Responsibilities: _method reference file lookup_, _receiver file resolution_. **/
export class TypeScriptMethodReferenceFiles {
	private readonly _source_file: ts.SourceFile;
	private readonly _module_exports: TypeScriptModuleExportsContract;
	private readonly _instance_files: TypeScriptInstanceFilesContract;
	private readonly _file_index: TypeScriptReferenceFileIndexContract;
	private readonly _property_identity: TypeScriptPropertyReferenceIdentityContract;
	private readonly _inherited_methods: TypeScriptInheritedMethodsContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _class receiver file_. **/
	private receiver_class_file(class_owner_name: string, class_access: ts.AccessExpression): string {
		const receiver_file = this.receiver_file(class_access.expression);
		if (receiver_file.length === 0) {
			return "";
		}
		const resolved = this._module_exports.resolve({ file: receiver_file, name: class_owner_name });
		if (this._module_exports.symbol_kind(resolved) !== ResolvedTypeScriptDeclarationKind.Class) {
			return "";
		}
		if (resolved.file.length > 0) {
			return resolved.file;
		}
		return receiver_file;
	}

	/** Responsibilities: _class method source_. **/
	private class_method_file(class_owner_name: string, class_file: string, method_name: string): string {
		const resolved = this._module_exports.resolve({ file: class_file, name: class_owner_name });
		let class_name = class_owner_name;
		if (resolved.name.length > 0) {
			class_name = resolved.name;
		}
		const inherited_file = this._inherited_methods.file(class_file, class_name, method_name);
		if (inherited_file.length > 0) {
			return inherited_file;
		}
		return class_file;
	}

	/** Responsibilities: _receiver declaration file_. **/
	private receiver_file(receiver_expression: ts.Expression): string {
		if (this._expression_shape.is_new_expression(receiver_expression)) {
			return this._file_index.new_receiver_file(receiver_expression);
		}
		if (this._expression_shape.is_identifier(receiver_expression)) {
			return this._instance_files.instance_file(receiver_expression.text, receiver_expression);
		}
		if (this._expression_shape.is_property_access(receiver_expression)) {
			return this._property_identity.property_receiver_file(receiver_expression);
		}
		if (this._expression_shape.is_element_access(receiver_expression)) {
			return this.receiver_file(receiver_expression.expression);
		}
		return "";
	}

	/** Responsibilities: _method reference file setup_. **/
	public constructor(options: TypeScriptMethodReferenceFilesOptions) {
		this._source_file = options.source_file;
		this._module_exports = options.module_exports;
		this._instance_files = options.instance_files;
		this._file_index = options.file_index;
		this._property_identity = options.property_identity;
		this._inherited_methods = options.inherited_methods;
		this._expression_shape = options.expression_shape;
	}

	/** Responsibilities: _direct method receiver detection_. **/
	public direct_reference(direct_candidate: ts.AccessExpression): boolean {
		if (this._expression_shape.is_identifier(direct_candidate.expression)) {
			return true;
		}
		if (this._expression_shape.is_new_expression(direct_candidate.expression)) {
			return true;
		}
		if (direct_candidate.expression.kind === ts.SyntaxKind.ThisKeyword) {
			return true;
		}
		if (this._expression_shape.is_property_access(direct_candidate.expression)) {
			return true;
		}
		return this._expression_shape.is_element_access(direct_candidate.expression);
	}

	/** Responsibilities: _method reference source resolution_. **/
	public method_file(
		method_owner_name: string,
		method_access: ts.AccessExpression,
		method_name: string,
	): string {
		this._file_index.index_source_file(this._source_file);
		if (this._expression_shape.is_property_access(method_access.expression)) {
			const property_file = this._property_identity.property_receiver_file(method_access.expression);
			if (property_file.length > 0) {
				return property_file;
			}
		}
		const class_file = this.receiver_class_file(method_owner_name, method_access);
		if (class_file.length > 0) {
			return this.class_method_file(method_owner_name, class_file, method_name);
		}
		const imported_file = this._file_index.imported_class_file(method_owner_name);
		if (imported_file.length > 0) {
			return imported_file;
		}
		return this._file_index.local_class_file(method_owner_name);
	}
}
