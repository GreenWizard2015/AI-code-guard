from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.rules.coding_issues.assemblies.python_patch_callable_index import PythonPatchCallableIndex
from implementation.rules.constants import (
    PYTHON_BUILTINS_MODULE,
    PYTHON_BUILTINS_SETATTR,
    PYTHON_MOCK_FACTORIES,
    PYTHON_MOCK_IMPORTS,
    PYTHON_MOCK_MODULE,
    PYTHON_MOCK_MODULES,
    PYTHON_OBJECT_SETATTR,
    PYTHON_PATCH_API_NAMES,
    PYTHON_PATCH_API_PREFIXES,
    PYTHON_QUALIFIED_NAME_SEPARATOR,
    PYTHON_SETATTR,
    PYTHON_SHORT_MOCK_MODULE,
    PYTHON_UNITTEST_MODULE,
)


class PythonPatchAliasIndex:
    """Responsibilities: _patch API alias indexing_, _patch call classification_."""

    _aliases: dict[str, str]
    _callables: PythonPatchCallableIndex

    def _import_from_aliases(self, imported_module: ast.ImportFrom) -> None:
        """Responsibilities: _imported patch identity collection_."""
        for imported in imported_module.names:
            local_name = imported.asname or imported.name
            if imported_module.module == PYTHON_BUILTINS_MODULE and imported.name == PYTHON_SETATTR:
                self._aliases[local_name] = PYTHON_BUILTINS_SETATTR
            if imported_module.module in PYTHON_MOCK_MODULES and imported.name in PYTHON_MOCK_IMPORTS:
                self._aliases[local_name] = f"{imported_module.module}.{imported.name}"
            if imported_module.module == PYTHON_UNITTEST_MODULE and imported.name == PYTHON_SHORT_MOCK_MODULE:
                self._aliases[local_name] = PYTHON_MOCK_MODULE

    def _import_module_aliases(self, imported_module: ast.Import) -> None:
        """Responsibilities: _module alias collection_."""
        for imported in imported_module.names:
            if imported.asname is None:
                continue
            if imported.name in PYTHON_MOCK_MODULES | {PYTHON_BUILTINS_MODULE}:
                self._aliases[imported.asname] = imported.name

    def _alias_value(self, value: ast.expr) -> str:
        """Responsibilities: _qualified alias target resolution_."""
        match value:
            case ast.Name(id=name):
                return self._aliases.get(name, "")
            case ast.Attribute(value=ast.Name(id=name), attr=attribute):
                owner = self._aliases.get(name, name)
                return PYTHON_QUALIFIED_NAME_SEPARATOR.join((owner, attribute))
            case _:
                return ""

    def _is_patch_alias(self, qualified_name: str) -> bool:
        """Responsibilities: _patch alias eligibility_."""
        if qualified_name in PYTHON_PATCH_API_NAMES:
            return True
        return any(qualified_name.startswith(prefix) for prefix in PYTHON_PATCH_API_PREFIXES)

    def _record_alias_targets(self, targets: list[ast.expr], qualified_name: str) -> bool:
        """Responsibilities: _patch alias registration_."""
        changed = False
        for target in targets:
            match target:
                case ast.Name(id=name) if name not in self._aliases:
                    self._aliases[name] = qualified_name
                    changed = True
        return changed

    def _alias_assignment(self, assignment: ast.AST) -> bool:
        """Responsibilities: _patch alias assignment recognition_."""
        match assignment:
            case ast.Assign(targets=targets, value=value):
                pass
            case ast.AnnAssign(target=target, value=value) if value is not None:
                targets = [target]
            case _:
                return False
        qualified_name = self._alias_value(value)
        if not self._is_patch_alias(qualified_name):
            return False
        return self._record_alias_targets(targets, qualified_name)

    def _propagate_patch_aliases(self, nodes: list[ast.AST]) -> None:
        """Responsibilities: _patch alias closure_."""
        changed = True
        while changed:
            changed = False
            for node in nodes:
                if self._alias_assignment(node):
                    changed = True

    def __init__(self) -> None:
        """Responsibilities: _patch alias state initialization_."""
        self._aliases = {}
        self._callables = PythonPatchCallableIndex(self._aliases)

    def patch_call(self, call_expression: ast.AST) -> bool:
        """Responsibilities: _patch API call classification_."""
        match call_expression:
            case ast.Call(func=function):
                return self._is_patch_alias(self._callables.dotted_name(function))
            case _:
                return False

    def callable_replacement(self, replacement_expression: ast.AST) -> bool:
        """Responsibilities: _callable replacement classification_."""
        match replacement_expression:
            case ast.Lambda():
                return True
            case ast.Name(id=name):
                return self._callables.known_callable(name)
            case ast.Call(func=function):
                return self._callables.dotted_name(function) in PYTHON_MOCK_FACTORIES
            case _:
                return False

    def dynamic_replacement(self, call_expression: ast.AST) -> bool:
        """Responsibilities: _dynamic patch replacement detection_."""
        match call_expression:
            case ast.Call(args=args, func=function) if len(args) >= 3:
                pass
            case _:
                return False
        patch_names = {PYTHON_SETATTR, PYTHON_BUILTINS_SETATTR, PYTHON_OBJECT_SETATTR}
        if self._callables.dotted_name(function) not in patch_names:
            return False
        match args[1]:
            case ast.Constant(value=str()):
                return True
            case _:
                return False

    def collect(self, tree: ast.Module, node_index: PythonAstNodeIndexContract) -> None:
        """Responsibilities: _patch alias index_."""
        nodes = node_index.nodes(tree)
        for node in nodes:
            match node:
                case ast.ImportFrom():
                    self._import_from_aliases(node)
                case ast.Import():
                    self._import_module_aliases(node)
        self._propagate_patch_aliases(nodes)
        self._callables.collect(nodes)
