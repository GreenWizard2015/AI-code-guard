from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.rules.constants import PYTHON_CONDITIONAL_TYPE_ALIAS_RULE
from implementation.types import JsonObject


class PythonConditionalTypeAliasAnalysis:
    """Responsibilities: _type alias classification_, _conditional diagnostics_."""

    def _attribute_alias(self, item: ast.expr) -> bool:
        """Responsibilities: _attribute alias classification_."""
        match item:
            case ast.Attribute():
                return True
            case _:
                return False

    def _alias_leaves(self, expression: ast.expr) -> list[ast.expr]:
        """Responsibilities: _flatten union expression alias_."""
        match expression:
            case ast.BinOp():
                pass
            case _:
                return [expression]
        match expression.op:
            case ast.BitOr() | ast.BitAnd():
                pass
            case _:
                return [expression]
        return self._alias_leaves(expression.left) + self._alias_leaves(
            expression.right,
        )

    def _type_value(self, type_expression: ast.AST) -> bool:
        """Responsibilities: _classification value type expression_."""
        match type_expression:
            case ast.Name() | ast.Attribute() | ast.Subscript():
                return True
            case ast.BinOp():
                match type_expression.op:
                    case ast.BitOr() | ast.BitAnd():
                        return True
                    case _:
                        return False
            case _:
                return False

    def _regular_type_alias(self, item: ast.Assign) -> bool:
        """Responsibilities: _regular type alias_."""
        if len(item.targets) != 1:
            return False
        target = item.targets[0]
        match target:
            case ast.Name():
                pass
            case _:
                return False
        if not target.id[:1].isupper():
            return False
        return self._type_value(item.value)

    def _annotated_type_alias(self, item: ast.AnnAssign) -> bool:
        """Responsibilities: _annotated type alias_."""
        match item.target:
            case ast.Name():
                pass
            case _:
                return False
        if not item.target.id[:1].isupper():
            return False
        if item.value is None:
            return False
        return self._type_value(item.value)

    def _type_alias_assignment(self, item: ast.AST) -> bool:
        """Responsibilities: _assignment type alias_."""
        match item:
            case ast.Assign():
                return self._regular_type_alias(item)
            case ast.AnnAssign():
                return self._annotated_type_alias(item)
            case _:
                return False

    def _nested_alias(self, branch_statement: ast.AST) -> bool:
        """Responsibilities: _nested branch aliases_."""
        match branch_statement:
            case ast.If():
                return False
        if self._type_alias_assignment(branch_statement):
            return True
        return any(self._nested_alias(child) for child in self._node_index.children(branch_statement))

    def __init__(self, node_index: PythonAstNodeIndexContract) -> None:
        """Responsibilities: _type alias source ownership_."""
        self._node_index: PythonAstNodeIndexContract = node_index

    def type_alias(self, alias_expression: ast.AST) -> bool:
        """Responsibilities: _classification expression defines type_."""
        match alias_expression:
            case ast.BinOp():
                pass
            case _:
                return False
        match alias_expression.op:
            case ast.BitOr() | ast.BitAnd():
                pass
            case _:
                return False
        return not all(self._attribute_alias(item) for item in self._alias_leaves(alias_expression))

    def issue(self, node: ast.AST) -> list[JsonObject]:
        """Responsibilities: _conditional composite annotation diagnosis_."""
        match node:
            case ast.If():
                pass
            case _:
                return []
        branches = (node.body, node.orelse)
        if not any(any(self._nested_alias(item) for item in branch) for branch in branches):
            return []
        return [{"line": node.lineno - 1, "kind": PYTHON_CONDITIONAL_TYPE_ALIAS_RULE}]
