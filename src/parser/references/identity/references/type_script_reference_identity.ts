import { TypeScriptModuleExportsContext } from "src/focused/module-resolution/exports/type_script_module_exports_context";
import type {
	TypeScriptReferenceIdentityContract,
	TypeScriptReferenceFileIndexContract,
} from "src/model/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import { TypeScriptPropertyInstanceFiles } from "src/parser/references/identity/properties/type_script_property_instance_files";
import { TypeScriptInheritedMethods } from "src/parser/references/identity/references/ownership/type_script_inherited_methods";
import { TypeScriptPropertyReferenceIdentity } from "src/parser/references/identity/properties/type_script_property_reference_identity";
import { TypeScriptReferenceFileIndex } from "src/parser/references/identity/references/ownership/type_script_reference_file_index";
import { TypeScriptMethodReferenceFiles } from "src/parser/references/identity/references/ownership/type_script_method_reference_files";
import { TypeScriptInstanceFiles } from "src/parser/references/instance/instance-resolution/type_script_instance_files";
import { TypeScriptThisReceiver } from "src/parser/references/instance/type_script_this_receiver";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstModifierAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptReferenceIdentityOptions } from "src/type_script_reference_protocols";
import type { CallableReferenceIdentity } from "src/types";
import ts from "typescript";

/** Responsibilities: _member identities_, _declaration identities_. **/
export class TypeScriptReferenceIdentity implements TypeScriptReferenceIdentityContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _project_root: string;
	private readonly _relative_source: string;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _file_index: TypeScriptReferenceFileIndexContract;
	private readonly _method_files: TypeScriptMethodReferenceFiles;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _reference identity source setup_. **/
	public constructor(
		options: TypeScriptReferenceIdentityOptions,
		ast_adapters: TypeScriptAstAdapterDependencies,
		modifier_adapter: TypeScriptAstModifierAdapterProtocol,
	) {
		const {
			source_file,
			project_root,
			source_files,
			source_io,
			path_adapter,
			declaration_predicates,
			declaration_names,
		} = options;
		const imported_binding_files = new Map<string, string>();
		const properties = new TypeScriptPropertyInstanceFiles(
			imported_binding_files,
			declaration_predicates,
			ast_adapters,
		);
		const instance_files = new TypeScriptInstanceFiles(
			imported_binding_files,
			source_file,
			properties,
			declaration_names,
			ast_adapters,
		);
		const this_receiver = new TypeScriptThisReceiver(
			source_file,
			new Map<string, string>(),
			ast_adapters,
			modifier_adapter,
		);
		this._expression_literals = ast_adapters.expressions.literals;
		this._expression_shape = ast_adapters.expressions.shape;
		this._source_file = source_file;
		this._path_adapter = path_adapter;
		this._project_root = project_root;
		this._relative_source = path_adapter.relative(project_root, source_file.fileName).replaceAll("\\", "/");
		const exports_context = new TypeScriptModuleExportsContext({
			project_root: this._project_root,
			source_files,
			filesystem_fallback: false,
			source_io,
			path_adapter,
			typescript: ast_adapters.typescript,
		});
		const module_exports = exports_context.module_exports();
		const inherited_methods = new TypeScriptInheritedMethods(source_files, module_exports, ast_adapters);
		const file_index = new TypeScriptReferenceFileIndex(
			source_file,
			module_exports,
			imported_binding_files,
			instance_files,
			ast_adapters,
		);
		const property_identity = new TypeScriptPropertyReferenceIdentity({
			source_file,
			source_files,
			instance_files,
			properties,
			file_index,
			this_receiver,
			ast_adapters,
		});
		this._file_index = file_index;
		this._method_files = new TypeScriptMethodReferenceFiles({
			source_file,
			module_exports,
			instance_files,
			file_index,
			property_identity,
			inherited_methods,
			expression_shape: ast_adapters.expressions.shape,
		});
	}

	/** Responsibilities: _access member name_. **/
	public member_name(access_member: ts.AccessExpression): string {
		if (this._expression_shape.is_property_access(access_member)) {
			return access_member.name.text;
		}
		const argument = access_member.argumentExpression;
		if (argument === undefined) {
			return "";
		}
		if (this._expression_literals.is_string_literal(argument)) {
			return argument.text;
		}
		const static_template = this._expression_literals.static_template({ node: argument });
		return static_template.map(
			(node) => node.text,
			() => "",
		);
	}

	/** Responsibilities: _method reference identity_. **/
	public method_reference(
		reference_access: ts.AccessExpression,
		reference_owner_name: string,
	): CallableReferenceIdentity {
		const method_name = this.member_name(reference_access);
		let target_file = "";
		if (this._method_files.direct_reference(reference_access)) {
			target_file = this._method_files.method_file(
				reference_owner_name,
				reference_access,
				method_name,
			);
		}
		let relative_target = "";
		if (target_file.length > 0) {
			if (target_file === this._source_file.fileName) {
				relative_target = this._relative_source;
			} else {
				relative_target = this._path_adapter.relative(this._project_root, target_file).replaceAll("\\", "/");
			}
		}
		return { name: method_name, target_file: relative_target };
	}

	/** Responsibilities: _class receiver classification_. **/
	public class_receiver(name: string): boolean {
		if (this._file_index.imported_class_file(name).length > 0) {
			return true;
		}
		return this._file_index.local_class_file(name).length > 0;
	}
}
