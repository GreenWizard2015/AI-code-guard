export const ARCHITECTURE_RULE_DATA = {
	"finite-variant-mapping-is-incomplete": {
		message: "finite enum mapping sends unhandled variants to a generic fallback",
		hint: "Map each source enum variant explicitly. Do not: collapse unhandled source variants into one target enum value.",
		scope_category: "file",
	},
	"concrete-collaborator-created-per-operation": {
		message: "operation creates a concrete implementation of a project contract",
		hint: "Inject the collaborator through its project contract and create it at the composition boundary. Do not: choose the concrete implementation inside each operation.",
		scope_category: "project",
	},
	"hidden-constructor-dependency": {
		message: "constructor hides a dependency by creating a project class without arguments",
		hint: "Pass the project object as an explicit constructor dependency. Do not: instantiate it inside the constructor.",
		scope_category: "project",
	},
	"protocol-downcast-to-implementation": {
		message: "project contract value is downcast to a concrete implementation",
		hint: "Move implementation-specific behavior into the project contract or handle external input at its boundary. Do not: branch on a concrete implementation inside domain behavior.",
		scope_category: "project",
	},
	"python-class-method": {
		message: "avoid class methods",
		hint: "replace the class-level factory or operation with a module-level function. Do not: keep behavior on @classmethod.",
		scope_category: "file",
	},
	"python-data-class-method": {
		message: "avoid logic methods in Python dataclasses",
		hint: "keep dataclasses as state; allow only special methods and __post_init__. Move logic into a normal class.",
		scope_category: "file",
	},
	"python-abstract-class": {
		message: "replace Python abstract classes with Protocols or interfaces",
		hint: "use a structural Protocol or interface for the contract and a normal class for behavior. Do not: inherit from ABC or ABCMeta or use abstractmethod in a project class.",
		scope_category: "file",
	},
	"single-item-array-state": {
		message: "do not use a single-item array as nullable state",
		hint: "return an explicit state class or a named result contract. Do not: return T[] only to represent a missing value and read the result with [0].",
		scope_category: "file",
	},
	"callable-feature-detection": {
		message: "avoid callable feature detection for project-owned interfaces",
		hint: "call the project-owned interface directly. Do not: probe callable and silently choose a fallback.",
		scope_category: "project",
	},
	"public-state-exposure": {
		message: "public mutable collection field exposes owned state",
		hint: "make the collection private or protected and expose a read-only view or an owning method. Do not: let callers mutate a class collection directly.",
		scope_category: "file",
	},
	"public-field-on-contract-implementation": {
		message: "contract implementation declares a public field",
		hint: "keep implementation state private and expose contract behavior through methods. Do not: add public fields to a class implementing an interface or protocol.",
		scope_category: "file",
	},
	"object-field-write": {
		message: "assignment writes to a field outside the owner's private state",
		hint: "write only to this._field or self._field and their nested named fields. Do not: write to another object, a public own field, or a computed field.",
		scope_category: "file",
	},
	"python-direct-class-init": {
		message: "avoid direct calls to Class.__init__",
		hint: "use super().__init__ inside the subclass constructor or construct the object normally. Do not: invoke another class constructor through Class.__init__(...).",
		scope_category: "file",
	},
	"field-in-constructor": {
		message: "initialize object fields in the constructor",
		hint: "Keep simple scalar defaults inline. Declare collections, constructed objects, and computed values without initializers, then assign them in the constructor, __init__, or __post_init__. Do not: create or compute object state in a field initializer.",
		scope_category: "file",
	},
	"proxy-callable": {
		message: "avoid proxy methods and forwarding functions",
		hint: "call the dependency directly or move the behavior into the owning class. Do not: keep a method or function that only forwards the same arguments and return value.",
		scope_category: "file",
	},
	"module-api-adapter-protocol": {
		message: "calls or references to API {module} must go through one shared *AdapterProtocol implementation",
		hint: "Create one adapter for this imported module or ambient API and inject it in every source file listed for that API in the lint report. Keep direct module/API access inside that adapter. Do not: create separate adapters for each call site.",
		scope_category: "project",
	},
	"proxy-lambda": {
		message: "avoid forwarding lambdas",
		hint: "call the owning method directly or pass the owning object through its interface. The rule compares lambda parameters with forwarded call arguments; external API callbacks are outside this rule.",
		scope_category: "file",
	},
	"stateless-class": {
		message: "class is stateless",
		hint: "Refactor only after identifying what data, dependencies, or lifecycle should become object state. If no meaningful state remains, prefer a module-level function with explicit arguments; keep a class for a protocol/adapter boundary or when it will own state, not as a namespace for stateless helpers.",
		scope_category: "file",
	},
	"procedural-class-name": {
		message: 'class name describes a job: "{name}"',
		hint: "Make the class represent a domain entity, value, collection, adapter, or protocol; as one option, rename it after that object. If it is truly stateless, move the operation to its owning class or a focused module function. Do not: rename mechanically or add state only to silence this information.",
		scope_category: "file",
	},
	"unused-callable": {
		message:
			'{kind} "{label}" has insufficient production usage (found {count} other production {file_word}; candidate for removal/refactor)',
		hint: "Review it for deletion or refactoring; test-only references do not count. If it is an external entry point, document the boundary or add an explicit exemption. If you checked the code and this advice is not appropriate for its context, ignore it.",
		scope_category: "file",
	},
	"unused-class": {
		message: 'class "{name}" has no production usage',
		hint: "Remove the class or add a real production usage. Do not: keep an implementation class only because it is exported or mentioned by tests.",
		scope_category: "file",
	},
	"unused-public-field": {
		message: 'public field "{name}" has no production usage',
		hint: "Remove the field or expose it through a real production contract. Do not: keep public state without a production consumer.",
		scope_category: "file",
	},
	"class-method-count-info": {
		message: "class has many {visibility} methods (found {count})",
		hint: "Refactor toward a focused class with a cohesive API. Do not: keep a class as a namespace for unrelated helpers or add private methods only to satisfy the count.",
		scope_category: "project",
	},
	"class-method-min-count": {
		message: "class has too few {visibility} methods (found {count})",
		hint: "Add meaningful behavior or move the class to a boundary where one method is sufficient. Do not: add placeholder methods only to satisfy the count.",
		scope_category: "project",
	},
	"class-method-max-count": {
		message: "class has too many {visibility} methods (found {count})",
		hint: "Refactor toward a focused class with a cohesive API. Do not: keep a class as a namespace for unrelated helpers or add private methods only to satisfy the count.",
		scope_category: "project",
	},
	"class-interface-count": {
		message: "class implements too many interfaces or protocols (found {count})",
		hint: "split the class into focused adapters or collaborators, each implementing a focused set of interfaces or protocols. Do not: keep unrelated contracts on one class.",
		scope_category: "file",
	},
	"class-max-size": {
		message: "class is too large",
		hint: "extract cohesive behavior into module functions or smaller focused classes/modules. Do not: hide the size behind wrappers.",
		scope_category: "file",
	},
	"class-min-size": {
		message: "class is too short",
		hint: "move shared behavior into a smaller focused module or add meaningful behavior before keeping a class. Do not: keep a class as a thin wrapper.",
		scope_category: "file",
	},
	"class-size": {
		message: "class has too many methods (found {count})",
		hint: "move cohesive behavior into module functions or split the class into smaller focused classes/modules. Do not: keep extending the large class.",
		scope_category: "file",
	},
	"callable-min-size": {
		message: "{callable} is too short",
		hint: "inline a short function or refactor the behavior into a focused function/module. Do not: retain a short indirection or wrapper.",
		scope_category: "file",
	},
	"callable-max-size": {
		message: "{callable} is too long",
		hint: "extract one cohesive operation into a named helper/module. Do not: split into arbitrary one-line wrappers.",
		scope_category: "file",
	},
	"callable-nesting-depth": {
		message: "callable control-flow nesting is too deep",
		hint: "Split nested control flow into focused predicates or operations. Do not: hide the nesting in arbitrary wrappers.",
		scope_category: "file",
	},
	"callable-branch-count": {
		message: "callable contains too many branch points",
		hint: "Split the decision tree into focused predicates or operations. Do not: hide one large branch tree behind arbitrary wrappers.",
		scope_category: "file",
	},
	"hidden-global-state": {
		message: "module-level mutable collection has multiple production owners",
		hint: "Move mutable state behind one owning class or module boundary. Do not: let several production callables mutate a module-level collection directly.",
		scope_category: "folder",
	},
	"temporal-coupling": {
		message: "field lifecycle depends on another method being called first",
		hint: "Initialize the field in the constructor or declaration, or expose an explicit ready state. Do not: require callers to discover an initialization method order.",
		scope_category: "file",
	},
	"retry-without-ownership": {
		message: "unbounded retry loop has no attempt owner",
		hint: "Give retries an explicit attempt limit, backoff, and owning operation. Do not: continue forever after a failed operation without a retry policy.",
		scope_category: "file",
	},
	singleton: {
		message: "module-level class instance may be a singleton",
		hint: "Create instances inside an explicit factory or composition root. Do not: keep shared mutable instances at module scope.",
		scope_category: "project",
	},
	"branch-duplication": {
		message: "repeated comparisons of one variable should use a lookup map",
		hint: "Replace repeated if/elif value checks with a dictionary or a table of handlers.",
		scope_category: "file",
	},
	"top-level-classes": {
		message: "file contains too many top-level classes",
		hint: "move each additional class into its own focused file. Do not: hide related classes in one large module.",
		scope_category: "folder",
	},
	"class-reference-info": {
		message: 'class "{name}" is referenced from {count} files outside its definition file',
		hint: "Optimize the class hierarchy: keep ownership in one focused class, move shared behavior behind a narrow interface, and reduce cross-file construction dependencies. Do not: add inheritance or aliases only to hide references.",
		scope_category: "project",
	},
	"class-reference-warning": {
		message: 'class "{name}" is referenced from {count} files outside its definition file',
		hint: "Optimize the class hierarchy: keep ownership in one focused class, move shared behavior behind a narrow interface, and reduce cross-file construction dependencies. Do not: add inheritance or aliases only to hide references.",
		scope_category: "project",
	},
	"composition-depth": {
		message: "class composition is too deep (found {depth} levels): {chain}",
		hint: "remove pass-through class layers and keep only classes with their own state or lifecycle. Do not: add another wrapper just to forward calls; split a large class into focused modules instead.",
		scope_category: "project",
	},
	"class-like-prefix": {
		message: 'functions share class-like prefix "{prefix}" ({count} functions)',
		hint: "prefer focused module functions; use a real small class for {class_name} only when the functions share state or lifecycle. Do not: rename the functions, add wrappers, or keep extending the group.",
		scope_category: "file",
	},
} as const;
