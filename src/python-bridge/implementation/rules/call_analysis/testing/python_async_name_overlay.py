import ast

from implementation.ast.protocols import PythonAstTraversalAdapterProtocol
from implementation.references.instances.python_assignment_effects import (
    PythonAssignmentEffects,
)
from implementation.rules.protocols import PythonAssignmentEffectsContract


class PythonAsyncNameOverlay:
    """Responsibilities: _async-name shadowing_, _test-local async aliases_."""

    _ast_adapter: PythonAstTraversalAdapterProtocol

    def _contains(self, name: str) -> bool:
        """Responsibilities: _visible async-name lookup_."""
        if name in self._added:
            return True
        return name in self._base and name not in self._removed

    def _update_assignment_aliases(self, node: ast.AST) -> None:
        """Responsibilities: _assignment alias transitions_."""
        effects = PythonAssignmentEffects(node, self._ast_adapter)
        if not effects.runtime_value_present():
            return
        is_async_alias = self._is_async_alias(effects)
        for name in effects.target_names():
            self._update_target_alias(name, is_async_alias)

    def _is_async_alias(self, effects: PythonAssignmentEffectsContract) -> bool:
        """Responsibilities: _assigned async alias resolution_."""
        match effects.assigned_value():
            case ast.Name(id=alias_name):
                if alias_name:
                    return self._contains(alias_name)
            case _:
                pass
        return False

    def _update_target_alias(self, name: str, is_async_alias: bool) -> None:
        """Responsibilities: _assignment target alias transition_."""
        self._added.discard(name)
        if name in self._base:
            self._removed.add(name)
        if is_async_alias:
            self._removed.discard(name)
            self._added.add(name)

    def __init__(
        self,
        base: set[str],
        excluded: set[str],
        ast_adapter: PythonAstTraversalAdapterProtocol,
    ) -> None:
        """Responsibilities: _async-name overlay state_."""
        self._base: set[str] = base
        self._added: set[str] = set()
        self._removed: set[str] = set(excluded)
        self._ast_adapter = ast_adapter

    def update_test_aliases(self, node: ast.AST) -> None:
        """Responsibilities: _test-local async alias transitions_."""
        match node:
            case ast.AsyncFunctionDef():
                self._removed.discard(node.name)
                self._added.add(node.name)
                return
            case ast.FunctionDef():
                self._added.discard(node.name)
                if node.name in self._base:
                    self._removed.add(node.name)
                return
        self._update_assignment_aliases(node)

    def async_call_name(self, statement: ast.Expr) -> str:
        """Responsibilities: _visible async invocation identity_."""
        match statement.value:
            case ast.Call():
                pass
            case _:
                return ""
        match statement.value.func:
            case ast.Name():
                pass
            case _:
                return ""
        name = statement.value.func.id
        if not self._contains(name):
            return ""
        return name
