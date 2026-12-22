from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstTraversalAdapterProtocol
from implementation.rules.call_analysis.aliases.python_callable_condition_alias_analysis import (
    PythonCallableConditionAliasAnalysis,
)


class PythonCallableConditionContext:
    """Responsibilities: _callable condition scope_, _test function context_."""

    _traversal: PythonAstTraversalAdapterProtocol

    def _parent_chain(self, leaf_node: ast.AST) -> list[ast.AST]:
        """Responsibilities: _AST parent chain construction_."""
        parents: list[ast.AST] = []
        current = leaf_node
        while True:
            parent = self._parents.get(id(current))
            if parent is None:
                return parents
            parents.append(parent)
            current = parent

    def _callable_assignment_parent(self, parent: ast.AST) -> bool:
        """Responsibilities: _callable assignment scope_."""
        match parent:
            case ast.Assign() | ast.AnnAssign():
                pass
            case _:
                return False
        name = self._alias_analysis.condition_variable(parent)
        if not name:
            return False
        return self._alias_analysis.live_alias(parent)

    def _condition_parent(self, parent: ast.AST, target: ast.AST) -> bool:
        """Responsibilities: _callable condition parent matching_."""
        for field in self._traversal.child_fields(parent):
            if field.field_name in ("test", "guard", "ifs") and any(node is target for node in field.nodes):
                return True
        return self._callable_assignment_parent(parent)

    def __init__(
        self,
        nodes: list[ast.AST],
        scopes: dict[ast.AST, str],
        parents: dict[int, ast.AST],
        traversal: PythonAstTraversalAdapterProtocol,
    ) -> None:
        """Responsibilities: _source scope index ownership_."""
        self._traversal = traversal
        self._alias_analysis: PythonCallableConditionAliasAnalysis = PythonCallableConditionAliasAnalysis(
            nodes,
            scopes,
            traversal,
        )
        self._parents: dict[int, ast.AST] = parents

    def contains_callable_condition(self, call_node: ast.Call) -> bool:
        """Responsibilities: _callable condition detection_."""
        target: ast.AST = call_node
        for parent in self._parent_chain(call_node):
            if self._condition_parent(parent, target):
                return True
            match parent:
                case ast.FunctionDef() | ast.AsyncFunctionDef() | ast.Lambda():
                    return False
            target = parent
        return False

    def test_function(self, candidate_node: ast.AST) -> bool:
        """Responsibilities: _test function nesting_."""
        for parent in self._parent_chain(candidate_node):
            match parent:
                case ast.FunctionDef(name=name) | ast.AsyncFunctionDef(name=name):
                    return name.startswith("test_")
                case ast.Lambda():
                    return False
        return False
