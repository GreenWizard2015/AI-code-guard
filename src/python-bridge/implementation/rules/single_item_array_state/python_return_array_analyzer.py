from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract


class PythonReturnArrayAnalyzer:
    """Responsibilities: _collection output expressions_, _single-item arrays identification_."""

    _node_index: PythonAstNodeIndexContract

    def _visit(self, statement: ast.AST, expressions: list[ast.expr]) -> None:
        """Responsibilities: _output nodes AST traversal_."""
        match statement:
            case ast.Return(value=expression) if expression is not None:
                expressions.append(expression)
                return
            case ast.FunctionDef() | ast.AsyncFunctionDef() | ast.Lambda():
                return
            case _:
                for child in self._node_index.children(statement):
                    self._visit(child, expressions)

    def _single_item_list(self, expression: ast.expr) -> bool:
        """Responsibilities: _single-item array detection_."""
        match expression:
            case ast.List():
                return len(expression.elts) <= self._maximum_single_item_count
            case _:
                return False

    def __init__(self, node_index: PythonAstNodeIndexContract) -> None:
        """Responsibilities: _array cardinality policy_."""
        self._maximum_single_item_count: int = 1
        self._node_index = node_index

    def returned_expressions(self, callable_node: ast.AST) -> list[ast.expr]:
        """Responsibilities: _collection expressions output node_."""
        match callable_node:
            case ast.FunctionDef(body=body) | ast.AsyncFunctionDef(body=body):
                pass
            case _:
                return []
        expressions: list[ast.expr] = []
        for statement in body:
            self._visit(statement, expressions)
        return expressions

    def single_arrays(self, callable_node: ast.AST) -> bool:
        """Responsibilities: _reporting output single-item arrays_."""
        match callable_node:
            case ast.FunctionDef() | ast.AsyncFunctionDef():
                expressions = self.returned_expressions(callable_node)
            case _:
                return False
        has_expressions = bool(expressions)
        if not has_expressions:
            return False
        return all(self._single_item_list(expression) for expression in expressions)
