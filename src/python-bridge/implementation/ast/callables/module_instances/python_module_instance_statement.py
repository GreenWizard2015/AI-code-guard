from __future__ import annotations

import ast

from implementation.references.protocols import PythonReferenceAliasesContract
from implementation.rules.constants import PYTHON_MAIN_NAME, PYTHON_MAIN_VALUE


class PythonModuleInstanceStatement:
    """Responsibilities: _module statement analysis_, _assignment extraction_."""

    def _main_comparison_operator(self, operator: ast.cmpop) -> bool:
        """Responsibilities: _main guard operator_."""
        match operator:
            case ast.Eq():
                return True
            case _:
                return False

    def _main_name(self, name_expression: ast.expr) -> bool:
        """Responsibilities: _main guard name_."""
        match name_expression:
            case ast.Name():
                return name_expression.id == PYTHON_MAIN_NAME
            case _:
                return False

    def _main_value(self, value_expression: ast.expr) -> bool:
        """Responsibilities: _main guard value_."""
        match value_expression:
            case ast.Constant():
                return value_expression.value == PYTHON_MAIN_VALUE
            case _:
                return False

    def _main_comparison(self, test: ast.AST) -> bool:
        """Responsibilities: _main guard comparison_."""
        match test:
            case ast.Compare():
                pass
            case _:
                return False
        if len(test.ops) != 1 or len(test.comparators) != 1:
            return False
        if not self._main_comparison_operator(test.ops[0]):
            return False
        if not self._main_name(test.left):
            return False
        return self._main_value(test.comparators[0])

    def __init__(self, node: ast.AST) -> None:
        """Responsibilities: _module statement initialization_."""
        self._node: ast.AST = node

    def node(self) -> ast.AST:
        """Responsibilities: _module statement node access_."""
        return self._node

    def main_guard(self) -> bool:
        """Responsibilities: _main guard classification_."""
        match self._node:
            case ast.If():
                return self._main_comparison(self._node.test)
            case _:
                return False

    def assignment_target_values(
        self,
        reference_aliases: PythonReferenceAliasesContract,
    ) -> dict[str, ast.AST]:
        """Responsibilities: _assignment target value extraction_."""
        node = self._node
        match node:
            case ast.Assign():
                if len(node.targets) == 1:
                    return reference_aliases.target_values(node.targets[0], node.value)
                return {}
            case ast.AnnAssign():
                if node.value is not None:
                    return reference_aliases.target_values(node.target, node.value)
                return {}
            case _:
                return {}

    def assignment_value(self) -> ast.expr:
        """Responsibilities: _assignment value identification_."""
        node = self._node
        match node:
            case ast.Assign():
                return node.value
            case ast.AnnAssign():
                if node.value is not None:
                    return node.value
                return ast.Constant(value=None)
            case _:
                return ast.Constant(value=None)
