from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstTraversalAdapterProtocol
from implementation.rules.protocols import PythonAssignmentEffectsContract


class PythonAssignmentEffects(PythonAssignmentEffectsContract):
    """Responsibilities: _assignment expression state_, _assignment target ownership_, _annotation state_."""

    _node: ast.AST
    _ast_adapter: PythonAstTraversalAdapterProtocol

    def __init__(self, node: ast.AST, ast_adapter: PythonAstTraversalAdapterProtocol) -> None:
        """Responsibilities: _assignment syntax ownership_."""
        self._node: ast.AST = node
        self._ast_adapter = ast_adapter

    def assignment_targets(self) -> list[ast.AST]:
        """Responsibilities: _assignment target access_."""
        match self._node:
            case ast.Assign(targets=targets):
                return list(targets)
            case ast.AnnAssign(target=target) | ast.NamedExpr(target=target):
                return [target]
            case _:
                return []

    def assigned_value(self) -> ast.AST:
        """Responsibilities: _assigned expression access_."""
        match self._node:
            case ast.Assign(value=value):
                return value
            case ast.AnnAssign(value=value) | ast.NamedExpr(value=value) if value is not None:
                return value
            case _:
                return self._ast_adapter.none_constant()

    def declared_annotation(self) -> ast.expr:
        """Responsibilities: _declared annotation access_."""
        match self._node:
            case ast.AnnAssign(annotation=annotation):
                return annotation
            case _:
                return self._ast_adapter.none_constant()

    def target_names(self) -> set[str]:
        """Responsibilities: _assignment binding names_."""
        names: set[str] = set()
        for target in self.assignment_targets():
            for node in self._ast_adapter.walk(target):
                match node:
                    case ast.Name(ctx=ast.Store(), id=name):
                        names.add(name)
        return names

    def runtime_value_present(self) -> bool:
        """Responsibilities: _runtime assignment classification_."""
        match self._node:
            case ast.Assign() | ast.NamedExpr():
                return True
            case ast.AnnAssign(value=value):
                return value is not None
            case _:
                return False

    def annotation_present(self) -> bool:
        """Responsibilities: _annotation classification_."""
        match self._node:
            case ast.AnnAssign():
                return True
            case _:
                return False
