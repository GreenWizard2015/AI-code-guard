from __future__ import annotations

import ast

from implementation.ast.protocols import (
    PythonAstNodeIndexContract,
    PythonSourceSegmentsContract,
)
from implementation.rules.constants import (
    PYTHON_CONDITIONAL_EXECUTION_KIND,
    PYTHON_KNOWN_PREDICATE_NAMES,
    PYTHON_LOGICAL_CHAIN_MAX_CHARS,
    PYTHON_LOGICAL_CHAIN_SIZE_KIND,
)
from implementation.rules.control_flow.protocols import PythonControlFlowOptionsContract
from implementation.types import JsonObject


class PythonLogicalChainAnalysis:
    """Responsibilities: _logical chain policy_, _conditional execution policy_."""

    def _inside_lambda(self) -> bool:
        """Responsibilities: _lambda ancestor detection_."""
        ancestor: ast.AST = self._expression
        while True:
            parents = self._node_index.parents(ancestor)
            if not parents:
                return False
            ancestor = parents[-1]
            match ancestor:
                case ast.Lambda():
                    return True
                case _:
                    continue

    def _part_count(self) -> int:
        """Responsibilities: _logical expression part count_."""
        pending: list[ast.AST] = [self._expression]
        count = 0
        while pending:
            current = pending.pop()
            match current:
                case ast.BoolOp():
                    pending.extend(current.values)
                case _:
                    count += 1
        return count

    def _source_is_short(self) -> bool:
        """Responsibilities: _logical expression source measurement_."""
        lines = self._source_lines[self._expression.lineno - 1 : self._expression.end_lineno]
        if len(lines) == 1:
            source = lines[0][self._expression.col_offset : self._expression.end_col_offset]
        else:
            if not lines:
                source = ""
            else:
                lines[0] = lines[0][self._expression.col_offset :]
                lines[-1] = lines[-1][: self._expression.end_col_offset]
                source = "\n".join(lines)
        return self._source_metrics.significant_characters(source) < PYTHON_LOGICAL_CHAIN_MAX_CHARS

    def _predicate_is_pure(self, candidate: ast.AST) -> bool:
        """Responsibilities: _predicate call purity_."""
        match candidate:
            case ast.Call():
                pass
            case _:
                return True
        match candidate.func:
            case ast.Name(id=name) | ast.Attribute(attr=name):
                pass
            case _:
                return False
        return name in PYTHON_KNOWN_PREDICATE_NAMES

    def _conditional_execution_issue(self) -> list[JsonObject]:
        """Responsibilities: _conditional execution diagnostic_."""
        return [
            {
                "line": self._expression.lineno - 1,
                "kind": PYTHON_CONDITIONAL_EXECUTION_KIND,
            },
        ]

    def _logical_operator(self) -> bool:
        """Responsibilities: _logical operator recognition_."""
        match self._expression.op:
            case ast.And() | ast.Or():
                return True
            case _:
                return False

    def _pure_logical_expression(self) -> bool:
        """Responsibilities: _logical expression purity classification_."""
        return all(
            self._predicate_is_pure(candidate)
            for candidate in self._node_index.nodes(self._expression)
        )

    def _conditional_execution_exempt(self, parent: ast.AST) -> bool:
        """Responsibilities: _conditional execution exemptions_."""
        match parent:
            case ast.BoolOp():
                return True
            case _:
                pass
        if self._pure_logical_expression():
            return True
        if id(self._expression) in self._assignment_values:
            return False
        match parent:
            case ast.Module() | ast.FunctionDef() | ast.AsyncFunctionDef() | ast.ClassDef():
                return True
            case _:
                return False

    def _parent_node(self) -> ast.AST:
        """Responsibilities: _logical expression parent lookup_."""
        parents = self._node_index.parents(self._expression)
        if parents:
            return parents[-1]
        return self._node_index.ast_module_adapter().empty_node()

    def _size_suppressed(self) -> bool:
        """Responsibilities: _logical size exemptions_."""
        parent = self._parent_node()
        match parent:
            case ast.Assign(value=value) | ast.AnnAssign(value=value) if value is self._expression:
                return True
            case ast.BoolOp():
                return True
        return self._inside_lambda()

    def _size_issue_required(self) -> bool:
        """Responsibilities: _logical size policy_."""
        if self._part_count() > 3:
            return True
        return not self._source_is_short()

    def _logical_size_issue(self) -> JsonObject:
        """Responsibilities: _logical size diagnostic_."""
        return {
            "line": self._expression.lineno - 1,
            "kind": PYTHON_LOGICAL_CHAIN_SIZE_KIND,
        }

    def _is_constant_value(self, expression: ast.AST) -> bool:
        """Responsibilities: _constant boolean operand identification_."""
        match expression:
            case ast.Constant():
                return True
            case _:
                return False

    def __init__(
        self,
        expression: ast.BoolOp,
        options: PythonControlFlowOptionsContract,
    ) -> None:
        """Responsibilities: _logical analysis state initialization_."""
        self._expression: ast.BoolOp = expression
        self._node_index: PythonAstNodeIndexContract = options.node_index
        self._source_lines: list[str] = options.source_lines
        self._source_metrics: PythonSourceSegmentsContract = options.source_metrics
        self._assignment_values: set[int] = options.assignment_values

    def conditional_execution_issues(self) -> list[JsonObject]:
        """Responsibilities: _conditional execution classification_."""
        expression = self._expression
        if not self._logical_operator():
            return []
        if all(self._is_constant_value(value) for value in expression.values):
            return []
        parent = self._parent_node()
        match parent:
            case ast.Expr():
                return self._conditional_execution_issue()
            case _:
                pass
        if self._conditional_execution_exempt(parent):
            return []
        return self._conditional_execution_issue()

    def issues(self) -> list[JsonObject]:
        """Responsibilities: _logical chain diagnostics collection_."""
        issues = self.conditional_execution_issues()
        issues.extend(self.logical_size_issues())
        return issues

    def logical_size_issues(self) -> list[JsonObject]:
        """Responsibilities: _logical size issues_."""
        issues: list[JsonObject] = []
        if self._size_suppressed():
            return issues
        if self._size_issue_required():
            issues.append(self._logical_size_issue())
        return issues
