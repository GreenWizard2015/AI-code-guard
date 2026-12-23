import { PYTHON_TESTCASE_BASE } from "src/constants";
import type {
	PythonTestBaseClassVisit,
	PythonTestClassBaseQuery,
	PythonTestClassQuery,
	PythonTestClassScope,
	PythonTestClassVisit,
	PythonTestEffectiveMethods,
	PythonTestMethodClassification,
} from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/types";
import type { PythonTestFrameworkIdentityContract } from "src/python_protocols";
import type { AstClassNode } from "src/types";
import type { AstCallableNode } from "src/types";

/** Responsibilities: _Python test class hierarchy_, _inherited setup methods_. **/
export class PythonTestClassHierarchy {
	private readonly _classes: readonly AstClassNode[];
	private readonly _framework_identity: PythonTestFrameworkIdentityContract;

	/** Responsibilities: _local test base lookup_. **/
	private append_local_base(request: PythonTestClassBaseQuery): void {
		const resolved_name = this._framework_identity.resolve(request.base_name);
		for (const class_node of this._classes) {
			if (class_node.identity.name === request.base_name) {
				request.matches.push(class_node);
				return;
			}
			if (class_node.identity.name === resolved_name) {
				request.matches.push(class_node);
				return;
			}
		}
	}

	/** Responsibilities: _unittest ancestry traversal_. **/
	private inherits_unittest(request: PythonTestClassVisit): boolean {
		if (request.visited.has(request.class_node.identity.name)) {
			return false;
		}
		request.visited.add(request.class_node.identity.name);
		for (const base_name of request.class_node.structure.base_class_names) {
			const base_query = { base_name, visited: request.visited };
			if (this.base_inherits_unittest(base_query)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _base class unittest inheritance_. **/
	private base_inherits_unittest(request: PythonTestBaseClassVisit): boolean {
		if (this._framework_identity.resolve(request.base_name) === PYTHON_TESTCASE_BASE) {
			return true;
		}
		const matches: AstClassNode[] = [];
		this.append_local_base({ base_name: request.base_name, matches });
		for (const base_class of matches) {
			if (this.inherits_unittest({ class_node: base_class, visited: request.visited })) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _effective test method traversal_. **/
	private append_effective_methods(request: PythonTestEffectiveMethods): void {
		if (request.visited_classes.has(request.class_node.identity.name)) {
			return;
		}
		request.visited_classes.add(request.class_node.identity.name);
		for (const method of request.class_node.structure.methods) {
			if (request.method_names.has(method.identity.name)) {
				continue;
			}
			request.method_names.add(method.identity.name);
			request.methods.push(method);
		}
		this.append_base_methods(request);
	}

	/** Responsibilities: _inherited base method traversal_. **/
	private append_base_methods(request: PythonTestEffectiveMethods): void {
		for (const base_name of request.class_node.structure.base_class_names) {
			const matches: AstClassNode[] = [];
			this.append_local_base({ base_name, matches });
			for (const base_class of matches) {
				this.append_effective_methods({
					class_node: base_class,
					visited_classes: request.visited_classes,
					method_names: request.method_names,
					methods: request.methods,
				});
			}
		}
	}

	/** Responsibilities: _test method classification_. **/
	private test_methods(request: PythonTestMethodClassification): AstCallableNode[] {
		const tests: AstCallableNode[] = [];
		for (const method of request.methods) {
			if (method.identity.name.startsWith("test_")) {
				tests.push(method);
				continue;
			}
			if (request.is_unittest && method.identity.name.startsWith("test")) {
				tests.push(method);
			}
		}
		return tests;
	}

	/** Responsibilities: _test hierarchy initialization_. **/
	public constructor(classes: readonly AstClassNode[], framework_identity: PythonTestFrameworkIdentityContract) {
		this._classes = classes;
		this._framework_identity = framework_identity;
	}

	/** Responsibilities: _effective test class methods_. **/
	public effective_methods(request: PythonTestClassQuery): AstCallableNode[] {
		const methods: AstCallableNode[] = [];
		this.append_effective_methods({
			class_node: request.class_node,
			visited_classes: new Set<string>(),
			method_names: new Set<string>(),
			methods,
		});
		return methods;
	}

	/** Responsibilities: _unittest class classification_. **/
	public unittest_based(request: PythonTestClassQuery): boolean {
		return this.inherits_unittest({ class_node: request.class_node, visited: new Set<string>() });
	}

	/** Responsibilities: _test class method scope_. **/
	public scope(class_node: AstClassNode): PythonTestClassScope {
		const query = { class_node };
		const methods = this.effective_methods(query);
		const is_unittest = this.unittest_based(query);
		const test_methods = this.test_methods({ methods, is_unittest });
		return { methods, test_methods, is_unittest };
	}
}
