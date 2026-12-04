from __future__ import annotations

import ast
from collections.abc import Sequence

from implementation.rules.constants import (
    PYTHON_MOCK_FACTORIES,
    PYTHON_QUALIFIED_NAME_SEPARATOR,
)


class PythonPatchCallableIndex:
    """Responsibilities: _callable replacement identities_, _callable alias closure_."""

    _aliases: dict[str, str]
    _callable_names: set[str]

    def _callable_assignment(self, assignment: ast.AST, names: set[str]) -> set[str]:
        """Responsibilities: _callable alias extraction_."""
        match assignment:
            case ast.Assign(targets=targets, value=value):
                pass
            case ast.AnnAssign(target=annotated_target, value=value) if value is not None:
                targets = [annotated_target]
            case _:
                return set()
        if not self._is_callable(value, names):
            return set()
        assigned_names: set[str] = set()
        for assignment_target in targets:
            match assignment_target:
                case ast.Name(id=name):
                    assigned_names.add(name)
        return assigned_names

    def _expand_callable_names(self, assignments: Sequence[ast.AST]) -> None:
        """Responsibilities: _callable alias closure_."""
        changed = True
        while changed:
            changed = False
            for assignment in assignments:
                names = self._callable_assignment(assignment, self._callable_names)
                names.difference_update(self._callable_names)
                if names:
                    self._callable_names.update(names)
                    changed = True

    def _is_callable(self, callable_expression: ast.AST, known_names: set[str]) -> bool:
        """Responsibilities: _callable expression classification_."""
        match callable_expression:
            case ast.Lambda():
                return True
            case ast.Name(id=name):
                return name in known_names
            case ast.Call(func=function):
                return self.dotted_name(function) in PYTHON_MOCK_FACTORIES
            case _:
                return False

    def __init__(self, aliases: dict[str, str]) -> None:
        """Responsibilities: _callable alias state binding_."""
        self._aliases = aliases
        self._callable_names = set()

    def dotted_name(self, qualified_expression: ast.AST) -> str:
        """Responsibilities: _qualified API name resolution_."""
        parts: list[str] = []
        current = qualified_expression
        while True:
            match current:
                case ast.Attribute(value=owner, attr=attribute):
                    parts.append(attribute)
                    current = owner
                case ast.Name(id=name):
                    parts.append(name)
                    break
                case _:
                    return ""
        parts.reverse()
        parts[0] = self._aliases.get(parts[0], parts[0])
        return PYTHON_QUALIFIED_NAME_SEPARATOR.join(parts)

    def known_callable(self, name: str) -> bool:
        """Responsibilities: _callable identity lookup_."""
        return name in self._callable_names

    def collect(self, nodes: list[ast.AST]) -> None:
        """Responsibilities: _callable declaration indexing_."""
        for node in nodes:
            match node:
                case ast.FunctionDef(name=name) | ast.AsyncFunctionDef(name=name):
                    self._callable_names.add(name)
        self._callable_names.update(
            name for name, qualified in self._aliases.items() if qualified in PYTHON_MOCK_FACTORIES
        )
        assignments: list[ast.AST] = []
        for node in nodes:
            match node:
                case ast.Assign() | ast.AnnAssign():
                    assignments.append(node)
        self._expand_callable_names(assignments)
