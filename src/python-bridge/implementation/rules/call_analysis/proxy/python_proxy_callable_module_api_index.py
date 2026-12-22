from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstTraversalAdapterProtocol
from implementation.protocols import (
    PythonProxyCallableDefinitionContract,
    PythonProxyCallableModuleApiIndexContract,
    PythonProxyCallableScopeIndexContract,
)
from implementation.rules.constants import PYTHON_TYPING_EXTENSIONS_MODULE, PYTHON_UNITTEST_MODULE
from implementation.types import JsonObject


class PythonProxyCallableModuleApiIndex(PythonProxyCallableModuleApiIndexContract):
    """Responsibilities: _module API import aliases_, _callable module API diagnostics_."""

    _adapter_implementation: bool
    _imported_api_functions: set[str]
    _module_by_binding: dict[str, str]
    _module_namespace_bindings: set[str]
    _traversal: PythonAstTraversalAdapterProtocol

    def __init__(self, traversal: PythonAstTraversalAdapterProtocol) -> None:
        """Responsibilities: _module API index dependencies_."""
        self._traversal = traversal
        self._adapter_implementation = False
        self._module_namespace_bindings = set()
        self._imported_api_functions = set()
        self._module_by_binding = {}

    def _expression_name(self, expression: ast.AST) -> str:
        """Responsibilities: _AST expression name lookup_."""
        match expression:
            case ast.Name(id=name):
                return name
            case ast.Attribute(value=value, attr=attribute):
                prefix = self._expression_name(value)
                if prefix:
                    return f"{prefix}.{attribute}"
                return attribute
            case ast.Subscript(value=value):
                return self._expression_name(value)
            case _:
                return ""

    def _call_root_name(self, expression: ast.AST) -> str:
        """Responsibilities: _call target identification_."""
        current = expression
        while True:
            match current:
                case ast.Attribute(value=value) | ast.Subscript(value=value):
                    current = value
                case ast.Name(id=name):
                    return name
                case _:
                    return ""

    def _source_imports(self, tree: ast.Module) -> None:
        """Responsibilities: _module API import collection_."""
        ignored_module_roots = {
            "implementation",
            "src",
            "tests",
            "pytest",
            PYTHON_UNITTEST_MODULE,
            "typing",
            PYTHON_TYPING_EXTENSIONS_MODULE,
        }
        for node in tree.body:
            match node:
                case ast.Import(names=aliases):
                    for alias in aliases:
                        module_segments = alias.name.split(".")
                        module_root = module_segments[0]
                        if module_root in ignored_module_roots:
                            continue
                        local_name = alias.asname
                        if local_name is None:
                            local_name = module_root
                        self._module_namespace_bindings.add(local_name)
                        self._module_by_binding[local_name] = alias.name
                case ast.ImportFrom(module=module, names=aliases):
                    if module is None:
                        continue
                    if module.startswith("src."):
                        continue
                    self._append_from_imports(module, aliases, ignored_module_roots)

    def _uppercase_constant(self, imported_name: str) -> bool:
        """Responsibilities: _uppercase import classification_."""
        if not imported_name.isupper():
            return False
        for character in imported_name:
            if character.isalpha():
                return True
        return False

    def _append_from_imports(
        self,
        module: str,
        aliases: list[ast.alias],
        ignored_module_roots: set[str],
    ) -> None:
        """Responsibilities: _imported API alias mapping_."""
        module_segments = module.split(".")
        module_root = module_segments[0]
        if module_root in ignored_module_roots:
            return
        for alias in aliases:
            local_name = alias.asname
            if local_name is None:
                local_name = alias.name
            imported_name = alias.name
            if local_name[:1].islower():
                if self._uppercase_constant(imported_name):
                    continue
                self._imported_api_functions.add(local_name)
                self._module_by_binding[local_name] = module

    def _assignment_target_names(self, targets: list[ast.expr]) -> list[str]:
        """Responsibilities: _alias assignment targets_."""
        names: list[str] = []
        for target in targets:
            match target:
                case ast.Name(id=name):
                    names.append(name)
                case _:
                    pass
        return names

    def _alias_assignments(self, node: ast.AST) -> dict[str, ast.AST]:
        """Responsibilities: _alias assignment values_."""
        match node:
            case ast.Assign(targets=targets, value=value):
                match value:
                    case ast.Call():
                        return {}
                    case _:
                        names = self._assignment_target_names(targets)
                        return {name: value for name in names}
            case ast.AnnAssign(target=ast.Name(id=name), value=value) if value is not None:
                match value:
                    case ast.Call():
                        return {}
                    case _:
                        return {name: value}
            case _:
                return {}

    def _record_module_alias(self, name: str, module_name: str) -> bool:
        """Responsibilities: _module alias recording_."""
        if name in self._module_by_binding:
            return False
        self._module_by_binding[name] = module_name
        return True

    def _record_namespace_alias(self, name: str, root: str) -> bool:
        """Responsibilities: _namespace alias recording_."""
        if root not in self._module_namespace_bindings:
            return False
        if name in self._module_namespace_bindings:
            return False
        self._module_namespace_bindings.add(name)
        return True

    def _record_function_alias(self, name: str, root: str) -> bool:
        """Responsibilities: _function alias recording_."""
        if root not in self._imported_api_functions:
            return False
        if name in self._imported_api_functions:
            return False
        self._imported_api_functions.add(name)
        return True

    def _index_alias(self, name: str, value: ast.AST) -> bool:
        """Responsibilities: _single alias propagation_."""
        root = self._call_root_name(value)
        changed = False
        module_name = self._module_by_binding.get(root)
        if module_name is not None:
            changed = self._record_module_alias(name, module_name)
        namespace_changed = self._record_namespace_alias(name, root)
        if namespace_changed:
            changed = True
        function_changed = self._record_function_alias(name, root)
        if function_changed:
            changed = True
        return changed

    def _index_aliases(self, tree: ast.Module) -> None:
        """Responsibilities: _transitive imported API aliases_."""
        changed = True
        while changed:
            changed = False
            for node in self._traversal.walk(tree):
                assignments = self._alias_assignments(node)
                for name, value in assignments.items():
                    alias_changed = self._index_alias(name, value)
                    if alias_changed:
                        changed = True

    def index(self, tree: ast.Module) -> None:
        """Responsibilities: _module API source indexing_."""
        for node in self._traversal.walk(tree):
            match node:
                case ast.ClassDef(bases=bases):
                    is_adapter = any(self._expression_name(base).endswith("AdapterProtocol") for base in bases)
                    if is_adapter:
                        self._adapter_implementation = True
        self._source_imports(tree)
        self._index_aliases(tree)

    def _definition_call_nodes(self, definition: PythonProxyCallableDefinitionContract) -> list[ast.Call]:
        """Responsibilities: _callable-scope module API calls_."""
        pending: list[ast.AST] = [definition]
        calls: list[ast.Call] = []
        while pending:
            candidate = pending.pop()
            match candidate:
                case ast.FunctionDef() | ast.AsyncFunctionDef() if candidate is not definition:
                    continue
                case ast.Call() as call:
                    calls.append(call)
                case _:
                    pass
            pending.extend(self._traversal.children(candidate))
        return calls

    def module_api_issues(
        self,
        definition: PythonProxyCallableDefinitionContract,
        scope_index: PythonProxyCallableScopeIndexContract,
    ) -> list[JsonObject]:
        """Responsibilities: _module API classification_."""
        if self._adapter_implementation:
            return []
        issues: list[JsonObject] = []
        for node in self._definition_call_nodes(definition):
            call_root = self._call_root_name(node.func)
            imported_api_function = False
            match node.func:
                case ast.Name():
                    imported_api_function = call_root in self._imported_api_functions
                case _:
                    pass
            module_api_call = call_root in self._module_namespace_bindings
            api_call = module_api_call or imported_api_function
            if api_call:
                shadowed_api_name = scope_index.callable_binding_shadows(node, definition, call_root)
                if not shadowed_api_name:
                    issues.append(
                        {
                            "line": node.lineno - 1,
                            "kind": "module-api-adapter-protocol",
                            "name": self._module_by_binding[call_root],
                        }
                    )
        return issues

    def adapter_implementation(self) -> bool:
        """Responsibilities: _adapter implementation lookup_."""
        return self._adapter_implementation
