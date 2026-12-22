import type { NormalizedAstFile } from "src/types";
import type { PythonClassVariableSingletonsContract } from "src/python_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import type { TypeScriptSingletonCollectorContract } from "src/typescript_analysis_protocols";
import { BUILTIN_CONSTRUCTORS } from "src/constants";
import type { AstModuleInstance } from "src/types";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import { TypeScriptSingletonCollector } from "src/rules/type_script_singleton_collector";
import { PythonClassVariableSingletons } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/python_class_variable_singletons";
import type { SingletonCollectorOptions } from "src/rules/types";

/** Responsibilities: _singleton instance detection_, _language-specific singleton diagnostics_. **/
export class SingletonCollector {
	private readonly _normalized_ast: NormalizedAstFile;

	private readonly _local_class_names: ReadonlySet<string>;

	private readonly _file: string;

	private readonly _typescript: TypeScriptSingletonCollectorContract;

	private readonly _class_variable_singletons: PythonClassVariableSingletonsContract;

	/** Responsibilities: _Python module instances collection_. **/
	private python_instances(): AstModuleInstance[] {
		const ast = this._normalized_ast;
		if (!ast.control_flow.module_instances) {
			return [];
		}
		const project_class_names = new Set([...this._local_class_names, ...this.imported_class_names()]);
		const imported_module_names = this.imported_module_names();
		return ast.control_flow.module_instances
			.filter((instance) => this.project_class_instance(instance, project_class_names, imported_module_names))
			.filter((instance) => !BUILTIN_CONSTRUCTORS.has(instance.constructor));
	}

	/** Responsibilities: _Python imported classes collection_. **/
	private imported_class_names(): ReadonlySet<string> {
		const names = new Set<string>();
		for (const import_node of this._normalized_ast.source.python_imports) {
			for (const imported of import_node.names) {
				if (!/^[A-Z]\w*$/u.test(imported.name)) {
					continue;
				}
				let name = imported.name;
				if (imported.alias.length > 0) {
					name = imported.alias;
				}
				names.add(name);
			}
		}
		return names;
	}

	/** Responsibilities: _Python imported modules collection_. **/
	private imported_module_names(): ReadonlySet<string> {
		const names = new Set<string>();
		for (const import_node of this._normalized_ast.source.python_imports) {
			for (const imported of import_node.names) {
				let name = imported.name;
				if (imported.alias.length > 0) {
					name = imported.alias;
				}
				if (import_node.module === imported.name) {
					names.add(name);
					continue;
				}
				if (!/^[A-Z]\w*$/u.test(imported.name)) {
					names.add(name);
				}
			}
		}
		return names;
	}

	/** Responsibilities: _Python class instance identification_. **/
	private project_class_instance(
		instance: AstModuleInstance,
		class_names: ReadonlySet<string>,
		module_names: ReadonlySet<string>,
	): boolean {
		if (class_names.has(instance.constructor)) {
			return true;
		}
		const separator = instance.constructor.lastIndexOf(".");
		if (separator < 0) {
			return false;
		}
		const module_name = instance.constructor.slice(0, separator);
		if (!module_names.has(module_name)) {
			return false;
		}
		const class_name = instance.constructor.slice(separator + 1);
		return /^[A-Z]\w*$/u.test(class_name);
	}

	/** Responsibilities: _Python singleton violations construction_. **/
	private python_violations(instances: AstModuleInstance[]): ViolationContract[] {
		const violations: ViolationContract[] = [];
		for (const instance of instances) {
			const rule = new DiagnosticRule("singleton");
			violations.push(rule.violation(this._file, instance.line + 1));
		}
		return violations;
	}

	/** Responsibilities: _singleton analysis state initialization_. **/
	public constructor(options: SingletonCollectorOptions) {
		this._file = options.file;
		this._normalized_ast = options.normalized_ast;
		this._local_class_names = options.local_class_names;
		this._typescript = new TypeScriptSingletonCollector(
			options.file,
			options.source_file,
			options.local_class_names,
			options.expression_names,
			options.ast_adapters,
		);
		this._class_variable_singletons = new PythonClassVariableSingletons(options.file, options.normalized_ast);
	}

	/** Responsibilities: _collection singleton violations language_. **/
	public collect_python(): ViolationContract[] {
		const instances = this.python_instances();
		const module_violations = this.python_violations(instances);
		const class_violations = this._class_variable_singletons.violations();
		return [...module_violations, ...class_violations];
	}

	/** Responsibilities: _language singleton violations collection_. **/
	public collect_violations(python: boolean): ViolationContract[] {
		if (python) {
			return this.collect_python();
		}
		return this._typescript.collect();
	}
}
