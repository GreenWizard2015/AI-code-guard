from __future__ import annotations

import ast

from implementation.ast.protocols import PythonSourceSegmentsContract


class PythonExpressionBoundary:
    """Responsibilities: _source grouping detection_, _boolean boundary analysis_."""

    def _previous_character(self, expression_start: ast.expr) -> str:
        """Responsibilities: _character before expression access_."""
        line = self._source_segments.line(expression_start.lineno)
        index = self._source_segments.character_column(
            line,
            expression_start.col_offset,
        )
        while index > 0:
            index -= 1
            if not line[index].isspace():
                return line[index]
        return ""

    def _next_character(self, expression_end: ast.expr) -> str:
        """Responsibilities: _character after expression access_."""
        end_line = expression_end.end_lineno
        if end_line is None:
            end_line = expression_end.lineno
        line = self._source_segments.line(end_line)
        end_column = expression_end.end_col_offset
        if end_column is None:
            end_column = 0
        index = self._source_segments.character_column(
            line,
            end_column,
        )
        while index < len(line):
            if not line[index].isspace():
                return line[index]
            index += 1
        return ""

    def _simple_boolean_wrapper(self, wrapper: ast.expr) -> bool:
        """Responsibilities: _simple boolean wrapper_."""
        match wrapper:
            case ast.UnaryOp():
                match wrapper.op:
                    case ast.Not():
                        return self._simple_boolean_operand(wrapper.operand)
                    case _:
                        return False
            case ast.Await() | ast.NamedExpr():
                return self._simple_boolean_operand(wrapper.value)
            case ast.IfExp():
                if not self._simple_boolean_operand(wrapper.body):
                    return False
                return self._simple_boolean_operand(wrapper.orelse)
            case _:
                return False

    def _simple_boolean_chain(self, boolean_chain: ast.BoolOp) -> bool:
        """Responsibilities: _simple boolean chain_."""
        match boolean_chain.op:
            case ast.And() | ast.Or():
                pass
            case _:
                return False
        if len(boolean_chain.values) < 2:
            return False
        return all(self._simple_boolean_operand(value) for value in boolean_chain.values)

    def _simple_boolean_operand(self, operand: ast.expr) -> bool:
        """Responsibilities: _simple boolean operand_."""
        if self.parenthesized(operand):
            return False
        match operand:
            case ast.Constant():
                match operand.value:
                    case bool():
                        return True
                    case _:
                        return False
            case ast.Name() | ast.Attribute() | ast.Call() | ast.Subscript():
                return True
            case ast.BoolOp():
                return self._simple_boolean_chain(operand)
            case _:
                return self._simple_boolean_wrapper(operand)

    def _single_complex_operand(self, expression_chain: ast.BoolOp) -> bool:
        """Responsibilities: _single complex boolean operand_."""
        nonsimple_count = 0
        boundary_found = False
        for value in expression_chain.values:
            if self._simple_boolean_operand(value):
                continue
            nonsimple_count += 1
            if self.ungrouped(value):
                boundary_found = True
        if not boundary_found:
            return False
        return nonsimple_count == 1

    def _boolean_boundary(self, boundary_expression: ast.BoolOp) -> bool:
        """Responsibilities: _boolean precedence boundary_."""
        match boundary_expression.op:
            case ast.And() | ast.Or():
                pass
            case _:
                return False
        if len(boundary_expression.values) < 2:
            return False
        return self._single_complex_operand(boundary_expression)

    def _not_comparison_boundary(self, negation: ast.expr) -> bool:
        """Responsibilities: _unparenthesized negation comparison_."""
        match negation:
            case ast.UnaryOp():
                match negation.op:
                    case ast.Not():
                        return not self.parenthesized(negation)
            case _:
                return False
        return False

    def _comparison_operand_boundary(self, operand: ast.expr) -> bool:
        """Responsibilities: _comparison operand negation boundary_."""
        match operand:
            case ast.UnaryOp():
                return self._not_comparison_boundary(operand)
            case _:
                return False

    def _negated_operand_boundary(self, expression: ast.UnaryOp) -> bool:
        """Responsibilities: _negated comparison operand boundary_."""
        match expression.op:
            case ast.Not():
                match expression.operand:
                    case ast.Compare():
                        return not self.parenthesized(expression.operand)
                    case _:
                        return False
            case _:
                return False

    def __init__(self, source_segments: PythonSourceSegmentsContract) -> None:
        """Responsibilities: _expression boundary initialization_."""
        self._source_segments: PythonSourceSegmentsContract = source_segments

    def negation_comparison_boundary(self, comparison: ast.expr) -> bool:
        """Responsibilities: _negation comparison boundary_."""
        match comparison:
            case ast.UnaryOp():
                return self._negated_operand_boundary(comparison)
            case ast.Compare():
                return any(
                    self._comparison_operand_boundary(operand) for operand in (comparison.left, *comparison.comparators)
                )
            case _:
                return False

    def parenthesized(self, source_expression: ast.expr) -> bool:
        """Responsibilities: _parenthesized expressions identification_."""
        previous = self._previous_character(source_expression)
        following = self._next_character(source_expression)
        if previous != "(":
            return False
        return following == ")"

    def ungrouped(self, candidate: ast.expr, root_parenthesized: bool = False) -> bool:
        """Responsibilities: _ungrouped boolean boundary_."""
        parenthesized = False
        if not root_parenthesized:
            parenthesized = self.parenthesized(candidate)
        if parenthesized:
            return False
        match candidate:
            case ast.Compare() | ast.BinOp():
                return True
            case ast.BoolOp():
                return self._boolean_boundary(candidate)
            case _:
                return False
