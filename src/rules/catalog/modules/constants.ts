export const MODULES_RULE_DATA = {
	"mixed-module": {
		message: "avoid mixing classes and functions or tests with module-level declarations",
		hint: "Keep implementation modules focused on class and function ownership. Jest test modules may contain imports and test declarations; move module-level helper classes, functions, values, and types to support files. Do not: mix tests with module-level entities.",
		scope_category: "folder",
	},
	"unused-module-variable": {
		message: 'module variable "{name}" has no production usage',
		hint: "Remove the variable or add a real production usage. Do not: keep mutable module state without a consumer.",
		scope_category: "file",
	},
	"import-fan-out": {
		message: "module imports too many distinct modules",
		hint: "Split the module by cohesive responsibility or move composition wiring to a focused assembly module. Do not: bypass the limit by importing individual objects through aliases.",
		scope_category: "folder",
	},
	"missing-import": {
		message: "Relative import cannot be resolved: {specifier}",
		hint: "restore the module or update the import to its current owner.",
		scope_category: "folder",
	},
	"unused-file": {
		message: "Source file is not imported by any project source file",
		hint: "remove the unused file or add a real production/test import that uses it.",
		scope_category: "folder",
	},
	reexports: {
		message: "avoid re-exporting imported symbols: {reason}",
		hint: "import from the defining module and use its real API at the call site. Do not: create a compatibility, barrel, or alias wrapper that only re-exports imports.",
		scope_category: "folder",
	},
	"dynamic-import": {
		message: "avoid dynamic imports",
		hint: "use a module-level static import. Do not: load modules at runtime with import(), require(), createRequire(), process.getBuiltinModule(), importlib.import_module(), or __import__(). In TypeScript, createRequire and getBuiltinModule are prohibited runtime loaders too.",
		scope_category: "file",
	},
	"nested-import": {
		message: "avoid nested imports",
		hint: "move the import to module scope and inject dependencies explicitly when needed. Do not: import inside functions, methods, classes, or conditional blocks.",
		scope_category: "file",
	},
	"relative-import": {
		message: "avoid relative imports",
		hint: "First configure the project import base at {project root} or {project root}/src, then replace relative imports with absolute module names. Do not: import project modules through ./, ../, or Python relative-import dots.",
		scope_category: "project",
	},
	"late-import": {
		message: "imports must be at the beginning of the file",
		hint: "move every static import to the module header, after the optional module docstring and future imports. Do not: place imports after executable statements or declarations.",
		scope_category: "file",
	},
	"single-class-file-name": {
		message: 'file with one class must use the file name "{expected_name}"',
		hint: "rename the file to the snake_case class name and keep its language extension. Do not: use kebab-case or hide the class behind an unrelated file name.",
		scope_category: "folder",
		task_report_scope: "file-placement",
	},
	"nested-class": {
		message: "nested classes are not allowed ({count})",
		hint: "Move each nested class to a focused top-level module or replace it with composition. Do not: hide a class inside another class or function.",
		scope_category: "folder",
	},
	"class-field-import": {
		message: "class field {field} references imported function {name}",
		hint: "wrap the dependency in an instance method or inject it through the constructor. Do not: alias a function from another file as a class attribute.",
		scope_category: "file",
	},
	"module-placement": {
		message:
			"{target} ({members}) is imported from {importers}; {placement_message}. Suggested location(s): {suggestions}. {guidance}",
		hint: "Move {target} with {members} to the listed ownership locations. Importers: {importers}. Keep each listed class, protocol, type, constant, and function together.",
		scope_category: "folder",
		task_report_scope: "file-placement",
	},
	"directory-min-size": {
		message: "directory contains too few files (found {count})",
		hint: "move the module to its parent directory or merge it with a focused sibling. Do not: add placeholder files just to satisfy the directory structure.",
		scope_category: "folder",
		task_report_scope: "directory",
	},
	"ai-code-guard-directory-ignored": {
		message: ".ai-code-guard directory is not ignored by Git",
		hint: "Add .ai-code-guard/ to the project-root .gitignore so reports, caches, and review state are not committed.",
		scope_category: "project",
		task_report_scope: "directory",
	},
	"directory-max-size": {
		message: "directory contains too many files (found {count})",
		hint: "split the directory by domain ownership or move one cohesive group into a child directory. Do not: add placeholder files or hide the size behind wrappers.",
		scope_category: "folder",
		task_report_scope: "directory",
	},
	"directory-max-source-subdirectories": {
		message: "directory contains too many source subdirectories (found {count})",
		hint: "group related source subdirectories under focused intermediate directories. Do not: count empty or test-only directories.",
		scope_category: "folder",
		task_report_scope: "directory",
	},
	"directory-class-min-size": {
		message: "directory contains too few classes (found {count})",
		hint: "move the module to its parent directory or group related classes in one focused sibling. Do not: add placeholder classes or files.",
		scope_category: "folder",
		task_report_scope: "directory",
	},
	"directory-class-max-size": {
		message: "directory contains too many classes (found {count})",
		hint: "hide implementation details one level below or move one cohesive group to a focused parent or child directory. Do not: add placeholder classes or files.",
		scope_category: "folder",
		task_report_scope: "directory",
	},
	"facade-file-content": {
		message: "facade file must contain only re-exports",
		hint: "keep index.ts, index.py, and __init__.py files limited to imports and re-exports. Move functions, classes, types, and values into implementation modules. Do not: put behavior or declarations in a facade file.",
		scope_category: "folder",
	},
	"file-min-size": {
		message: "file is too short",
		hint: "keep the file focused enough to justify its existence, or merge it into a nearby module. Do not: leave a thin file wrapper just to split the code.",
		scope_category: "folder",
	},
	"file-max-size": {
		message: "file is too large (found {count} raw lines)",
		hint: "split the file by ownership into focused modules. Do not: hide file size behind wrappers or generated-looking padding.",
		scope_category: "folder",
	},
	"free-function-outside-entry-point": {
		message: "module-level free functions must be moved into a class or recognized entry point",
		hint: "Move the operation and its state into a focused domain class. A file recognized as an entry point by the project scanner may contain one free function; keep all other behavior in domain classes. Entry-point status comes from an executable marker or configured entry-file path, not the filename.",
		scope_category: "folder",
		task_report_scope: "file-placement",
	},
	"entry-point-function-count": {
		message: "entry-point file contains more than one free function",
		hint: "Keep at most one free function in a source file recognized as an entry point; move every other operation into focused domain classes. Entry-point status comes from an executable marker or configured entry-file path, not the filename.",
		scope_category: "folder",
	},
	"functions-file-domain-class": {
		message: "functions file contains a free function",
		hint: "Move the function and its state into a focused domain class in a focused module, then remove the root functions file when it is empty. Do not: keep free functions or hide them behind a forwarding wrapper.",
		scope_category: "folder",
	},
	"module-constants-separation": {
		message: "module-level constants must move to {target} or a focused file",
		hint: "Move module-level constants out of ordinary implementation files. Use constants.ts or constants.py, or a focused file when the constants belong together. Do not: keep module-level constants beside implementation code.",
		scope_category: "folder",
	},
	"module-protocols-separation": {
		message: "module-level protocols must move to {target} or a focused file",
		hint: "Move module-level protocols out of ordinary implementation files. Use protocols.ts or protocols.py, or a focused file when the protocols belong together. Do not: keep module-level protocols beside implementation code.",
		scope_category: "folder",
	},
	"constants-file-content": {
		message: "constants file must contain only constants (found {kind})",
		hint: "Keep constants.{ext} limited to constant values. Do not: declare functions, types, or classes in the constants file.",
		scope_category: "folder",
	},
} as const;
