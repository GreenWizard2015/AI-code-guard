from __future__ import annotations

import ast
from collections.abc import Sequence

from implementation.references.protocols import (
    PythonContainerKeysContract,
    PythonContainerValuesContract,
    PythonExceptionAliasSnapshotContract,
)
from implementation.rules.constants import (
    PYTHON_BASE_EXCEPTION_NAME,
    PYTHON_BUILTINS_MODULE,
    PYTHON_EXCEPTION_NAME,
    PYTHON_GETATTR_FUNCTION,
)
from implementation.rules.python_syntax.exceptions.python_exception_alias_snapshot import (
    PythonExceptionAliasSnapshot,
)


class PythonExceptionBroadness:
    """Responsibilities: _exception alias observation_, _broad type resolution_."""

    _active_node_ids: set[int]
    _broad_exception_names: set[str]
    _container_keys: PythonContainerKeysContract
    _container_values: PythonContainerValuesContract
    _module_names: set[str]

    def _tuple_constructor_broad(self, tuple_call: ast.Call) -> bool:
        """Responsibilities: _tuple constructor classification_."""
        match tuple_call.func:
            case ast.Name():
                pass
            case _:
                return False
        if tuple_call.func.id != "tuple" or len(tuple_call.args) != 1:
            return False
        return self.broad(tuple_call.args[0])

    def _tuple_items_broad(self, values: Sequence[ast.AST]) -> bool:
        """Responsibilities: _tuple item classification_."""
        for item in values:
            match item:
                case ast.Starred():
                    if self.broad(item.value):
                        return True
                    continue
            if self.broad(item):
                return True
        return False

    def _broad_getattr(self, getattr_call: ast.Call) -> bool:
        """Responsibilities: _reflected exception classification_."""
        match getattr_call:
            case ast.Call(
                func=ast.Name(id=function_name),
                args=[ast.Name(id=module_name), name_expression, *_],
            ) if (
                function_name == PYTHON_GETATTR_FUNCTION and module_name in self._module_names
            ):
                name = self._container_keys.static_key(name_expression)
                return name in self._broad_exception_names
            case _:
                return False

    def _broad_attribute(self, value: ast.Attribute) -> bool:
        """Responsibilities: _qualified exception classification_."""
        target = value.value
        match target:
            case ast.Name():
                pass
            case _:
                return False
        if target.id not in self._module_names:
            return False
        return value.attr in self._broad_exception_names

    def _broad_subscript(self, subscript: ast.Subscript) -> bool:
        """Responsibilities: _subscript exception classification_."""
        resolved = self._container_values.container_value(subscript)
        if not resolved.found():
            return False
        return self.broad(resolved.expression_node())

    def _broad_container(self, container: ast.AST) -> bool:
        """Responsibilities: _container exception classification_."""
        match container:
            case ast.Tuple():
                return self._tuple_items_broad(container.elts)
            case ast.List():
                return any(self.broad(item) for item in container.elts)
            case ast.Subscript():
                return self._broad_subscript(container)
            case _:
                return False

    def _broad_value(self, candidate: ast.AST) -> bool:
        """Responsibilities: _broad value classification_."""
        match candidate:
            case ast.Name():
                return candidate.id in self._broad_exception_names
            case ast.Call():
                if self._tuple_constructor_broad(candidate):
                    return True
                return self._broad_getattr(candidate)
            case ast.Attribute():
                return self._broad_attribute(candidate)
            case _:
                return self._broad_container(candidate)

    def _imported_exception(self, node: ast.ImportFrom) -> None:
        """Responsibilities: _imported exception aliases_."""
        if node.module != PYTHON_BUILTINS_MODULE:
            return
        for imported in node.names:
            if imported.name not in {PYTHON_EXCEPTION_NAME, PYTHON_BASE_EXCEPTION_NAME}:
                continue
            local_name = imported.name
            if imported.asname is not None:
                local_name = imported.asname
            self._broad_exception_names.add(local_name)

    def _imported_module(self, node: ast.Import) -> None:
        """Responsibilities: _imported builtin aliases_."""
        for imported in node.names:
            if imported.name != PYTHON_BUILTINS_MODULE:
                continue
            local_name = imported.name
            if imported.asname is not None:
                local_name = imported.asname
            self._module_names.add(local_name)

    def __init__(
        self,
        container_keys: PythonContainerKeysContract,
        container_values: PythonContainerValuesContract,
    ) -> None:
        """Responsibilities: _broad exception state_."""
        self._broad_exception_names: set[str] = {
            PYTHON_EXCEPTION_NAME,
            PYTHON_BASE_EXCEPTION_NAME,
        }
        self._module_names: set[str] = {PYTHON_BUILTINS_MODULE}
        self._container_keys: PythonContainerKeysContract = container_keys
        self._container_values: PythonContainerValuesContract = container_values
        self._active_node_ids = set()

    def broad(self, candidate: ast.AST) -> bool:
        """Responsibilities: _cycle-safe broad exception lookup_."""
        node_identity = id(candidate)
        if node_identity in self._active_node_ids:
            return False
        self._active_node_ids.add(node_identity)
        try:
            return self._broad_value(candidate)
        finally:
            self._active_node_ids.remove(node_identity)

    def observe(self, node: ast.AST) -> None:
        """Responsibilities: _exception import observation_."""
        match node:
            case ast.ImportFrom() if node.module == PYTHON_BUILTINS_MODULE:
                self._imported_exception(node)
            case ast.Import():
                self._imported_module(node)

    def observe_alias(self, source: str, target: str, broad: bool = False) -> None:
        """Responsibilities: _exception alias observation_."""
        source_is_module = source in self._module_names
        source_is_broad = source in self._broad_exception_names
        self._module_names.discard(target)
        self._broad_exception_names.discard(target)
        if source_is_module:
            self._module_names.add(target)
        if source_is_broad:
            self._broad_exception_names.add(target)
        if broad:
            self._broad_exception_names.add(target)

    def snapshot(
        self,
        multi_names: frozenset[str],
    ) -> PythonExceptionAliasSnapshotContract:
        """Responsibilities: _exception alias snapshot_."""
        return PythonExceptionAliasSnapshot(
            frozenset(self._broad_exception_names),
            frozenset(self._module_names),
            multi_names,
        )

    def restore_snapshot(self, snapshot: PythonExceptionAliasSnapshotContract) -> None:
        """Responsibilities: _exception alias restoration_."""
        self._broad_exception_names.clear()
        self._broad_exception_names.update(snapshot.exception_names())
        self._module_names.clear()
        self._module_names.update(snapshot.module_names())
