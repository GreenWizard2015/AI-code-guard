from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.rules.constants import PYTHON_MIXED_BOOLEAN_PRECEDENCE_KIND
from implementation.rules.control_flow.data_models import OperatorAppendOptions
from implementation.rules.control_flow.protocols import OperatorAppendOptionsContract
from implementation.rules.protocols import PythonExpressionBoundaryContract
from implementation.types import JsonObject, PythonOperatorKinds


class PythonOperatorPrecedence:
    """Responsibilities: _boolean operator grouping_, _arithmetic operator grouping_."""

    def _arithmetic_operator(self, candidate: ast.AST) -> bool:
        """Responsibilities: _arithmetic operators identification_."""
        match candidate:
            case ast.BinOp(op=ast.Add() | ast.Sub() | ast.Mult() | ast.Div() | ast.FloorDiv() | ast.Mod() | ast.Pow()):
                return True
            case _:
                return False

    def _same_group_parent(
        self,
        child_expression: ast.expr,
        boolean_group: bool,
    ) -> bool:
        """Responsibilities: _same-group parent operators identification_."""
        parents = self._node_index.parents(child_expression)
        if not parents:
            return False
        parent = parents[0]
        if self._expression_boundary.parenthesized(child_expression):
            return False
        if boolean_group:
            match parent:
                case ast.BoolOp(op=ast.And() | ast.Or()):
                    return True
                case _:
                    return False
        return self._arithmetic_operator(parent)

    def _append_operators(
        self,
        traversal_expression: ast.expr,
        options: OperatorAppendOptionsContract,
        root_expression: bool = True,
    ) -> PythonOperatorKinds:
        """Responsibilities: _collection operators expression_."""
        if self._expression_boundary.parenthesized(traversal_expression):
            if not root_expression:
                return set()
            if not options.root_parenthesized:
                return set()
        if options.boolean_group:
            return self._append_boolean_operators(traversal_expression, options)
        match traversal_expression:
            case ast.BinOp(op=operator, left=left, right=right):
                return (
                    {type(operator)}
                    | self._append_operators(left, options, root_expression=False)
                    | self._append_operators(right, options, root_expression=False)
                )
            case _:
                return set()

    def _append_boolean_operators(
        self,
        traversal_node: ast.expr,
        boolean_options: OperatorAppendOptionsContract,
        root_expression: bool = True,
    ) -> PythonOperatorKinds:
        """Responsibilities: _boolean operator traversal_."""
        if self._expression_boundary.parenthesized(traversal_node):
            if not root_expression or not boolean_options.root_parenthesized:
                return set()
        match traversal_node:
            case ast.BoolOp(op=operator, values=values):
                operators: PythonOperatorKinds = {type(operator)}
                for value in values:
                    operators.update(
                        self._append_boolean_operators(value, boolean_options, root_expression=False),
                    )
                return operators
            case ast.UnaryOp(op=ast.Not(), operand=operand):
                return {ast.Not} | self._append_boolean_operators(
                    operand,
                    boolean_options,
                    root_expression=False,
                )
            case _:
                return set()

    def _mixed(self, candidate_expression: ast.expr, boolean_group: bool) -> bool:
        """Responsibilities: _mixed operator precedence identification_."""
        if self._same_group_parent(candidate_expression, boolean_group):
            return False
        operators = self._append_operators(
            candidate_expression,
            OperatorAppendOptions(
                boolean_group,
                self._expression_boundary.parenthesized(candidate_expression),
            ),
        )
        if boolean_group:
            return self._mixed_boolean_operators(candidate_expression, operators)
        return len(operators) > 1

    def _mixed_boolean_operators(
        self,
        candidate_boolean: ast.expr,
        operators: PythonOperatorKinds,
    ) -> bool:
        """Responsibilities: _mixed boolean operator classification_."""
        if ast.Not not in operators:
            return len(operators) > 1
        if self._binary_operator_count(candidate_boolean) < 2:
            return False
        return len(operators) > 1

    def _binary_operator_count(self, boolean_expression: ast.expr) -> int:
        """Responsibilities: _binary operator count_."""
        if self._expression_boundary.parenthesized(boolean_expression):
            return 0
        match boolean_expression:
            case ast.BoolOp(values=values):
                return 1 + sum(self._binary_operator_count(value) for value in values)
            case ast.UnaryOp(op=ast.Not(), operand=operand):
                return self._binary_operator_count(operand)
            case _:
                return 0

    def _mixed_boolean_issue(self, candidate: ast.expr) -> bool:
        """Responsibilities: _mixed boolean precedence classification_."""
        if self._expression_boundary.negation_comparison_boundary(candidate):
            return True
        match candidate:
            case ast.BoolOp(op=ast.And() | ast.Or()):
                pass
            case _:
                return False
        if self._same_group_parent(candidate, boolean_group=True):
            return False
        return self._mixed(candidate, boolean_group=True)

    def __init__(
        self,
        tree: ast.AST,
        node_index: PythonAstNodeIndexContract,
        expression_boundary: PythonExpressionBoundaryContract,
    ) -> None:
        """Responsibilities: _operator precedence analysis initialization_."""
        self._tree: ast.AST = tree
        self._expression_boundary: PythonExpressionBoundaryContract = expression_boundary
        self._node_index: PythonAstNodeIndexContract = node_index

    def mixed_boolean_operator(self, expression: ast.expr) -> list[JsonObject]:
        """Responsibilities: _collection mixed boolean precedence_."""
        if self._mixed_boolean_issue(expression):
            return [{"line": expression.lineno - 1, "kind": PYTHON_MIXED_BOOLEAN_PRECEDENCE_KIND}]
        return []

    def mixed_arithmetic_operator(
        self,
        node: ast.expr,
    ) -> list[JsonObject]:
        """Responsibilities: _collection mixed arithmetic precedence_."""
        if self._arithmetic_operator(node):
            if self._mixed(node, boolean_group=False):
                return [
                    {
                        "line": node.lineno - 1,
                        "kind": "mixed-arithmetic-precedence",
                    },
                ]
        return []
