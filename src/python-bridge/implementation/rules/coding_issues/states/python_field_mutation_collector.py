from __future__ import annotations

import ast

from implementation.rules.constants import PYTHON_OBJECT_FIELD_WRITE_RULE
from implementation.types import JsonObject


class PythonFieldMutationCollector:
    """Responsibilities: _field mutation collection_, _assignment target classification_."""

    def _raw_targets(self, statement: ast.AST) -> list[ast.AST]:
        """Responsibilities: _assignment target extraction_."""
        match statement:
            case ast.Assign():
                return list(statement.targets)
            case ast.AnnAssign() | ast.AugAssign() | ast.For() | ast.AsyncFor() | ast.comprehension():
                return [statement.target]
            case ast.With() | ast.AsyncWith():
                return [item.optional_vars for item in statement.items if item.optional_vars is not None]
            case _:
                return []

    def _flatten_targets(self, pending_targets: list[ast.AST]) -> list[ast.AST]:
        """Responsibilities: _nested target expansion_."""
        targets: list[ast.AST] = []
        while pending_targets:
            target = pending_targets.pop()
            match target:
                case ast.Tuple() | ast.List():
                    pending_targets.extend(target.elts)
                case ast.Starred():
                    pending_targets.append(target.value)
                case _:
                    targets.append(target)
        return targets

    def _invalid_field_owner(self, store_target: ast.Attribute) -> bool:
        """Responsibilities: _field owner validation_."""
        current: ast.AST = store_target
        root_field = ""
        while True:
            match current:
                case ast.Attribute(attr=field_name, value=parent):
                    root_field = field_name
                    current = parent
                case ast.Name(id="self"):
                    return not root_field.startswith(self._private_prefix)
                case _:
                    return True

    def _invalid_store_target(self, store_target: ast.Attribute) -> bool:
        """Responsibilities: _invalid field target classification_."""
        match store_target.ctx:
            case ast.Store():
                return self._invalid_field_owner(store_target)
            case _:
                return False

    def __init__(self, private_prefix: str = "_") -> None:
        """Responsibilities: _private state prefix configuration_."""
        self._private_prefix: str = private_prefix

    def assignment_targets(self, statement_node: ast.AST) -> list[ast.AST]:
        """Responsibilities: _assignment target collection_."""
        raw_targets = self._raw_targets(statement_node)
        if not raw_targets:
            return []
        return self._flatten_targets(raw_targets)

    def collect_mutations(self, mutation_node: ast.AST) -> list[JsonObject]:
        """Responsibilities: _field mutation records_."""
        targets = self.assignment_targets(mutation_node)
        invalid_targets: list[ast.Attribute] = []
        for target in targets:
            match target:
                case ast.Attribute() as attribute:
                    if self._invalid_store_target(attribute):
                        invalid_targets.append(attribute)
        if not invalid_targets:
            return []
        invalid_target = invalid_targets[0]
        return [
            {
                "line": invalid_target.lineno - 1,
                "kind": PYTHON_OBJECT_FIELD_WRITE_RULE,
            },
        ]
