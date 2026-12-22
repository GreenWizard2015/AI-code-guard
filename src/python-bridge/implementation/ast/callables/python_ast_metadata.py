from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstContentTreeViewContract
from implementation.types import JsonObject


class PythonAstMetadata:
    """Responsibilities: _module exports_, _scope docstring spans_."""

    def _expression_names(self, value: ast.AST) -> list[str]:
        """Responsibilities: _literal export name extraction_."""
        match value:
            case ast.Constant(value=str() as name):
                return [name]
            case ast.List(elts=elements) | ast.Tuple(elts=elements) | ast.Set(elts=elements):
                return self._sequence_names(elements)
            case ast.BinOp(op=ast.Add(), left=left, right=right):
                left_names = self._expression_names(left)
                right_names = self._expression_names(right)
                return left_names + right_names
            case _:
                return []

    def _sequence_names(self, expressions: list[ast.expr]) -> list[str]:
        """Responsibilities: _sequence export name extraction_."""
        names: list[str] = []
        for expression in expressions:
            names.extend(self._expression_names(expression))
        return names

    def _all_assignment(self, statement: ast.stmt) -> bool:
        """Responsibilities: _module export assignment recognition_."""
        match statement:
            case ast.Assign(targets=targets):
                return any(self._is_all_name(target) for target in targets)
            case ast.AnnAssign(target=target) | ast.AugAssign(target=target):
                return self._is_all_name(target)
            case _:
                return False

    def _is_all_name(self, candidate: ast.AST) -> bool:
        """Responsibilities: _module export name target_."""
        match candidate:
            case ast.Name(id="__all__"):
                return True
            case _:
                return False

    def _assigned_names(self, statement: ast.stmt) -> list[str]:
        """Responsibilities: _assigned export name extraction_."""
        match statement:
            case ast.Assign(value=value):
                return self._expression_names(value)
            case ast.AnnAssign(value=value) if value is not None:
                return self._expression_names(value)
            case ast.AugAssign(value=value):
                return self._expression_names(value)
            case _:
                return []

    def _span(self, value: ast.Constant) -> JsonObject:
        """Responsibilities: _docstring source span conversion_."""
        end_line = value.end_lineno
        if end_line is None:
            end_line = value.lineno
        end_column = value.end_col_offset
        if end_column is None:
            end_column = value.col_offset
        return {
            "start_line": value.lineno - 1,
            "start_column": value.col_offset,
            "end_line": end_line - 1,
            "end_column": end_column,
        }

    def _append_body_span(self, body: list[ast.stmt], spans: list[JsonObject]) -> None:
        """Responsibilities: _leading docstring span collection_."""
        if not body:
            return
        expression = body[0]
        if not self._tree.analysis_state().tree_dependencies().source_span_analysis().string_statement(expression):
            return
        match expression:
            case ast.Expr(value=ast.Constant() as value):
                spans.append(self._span(value))

    def __init__(self, tree: PythonAstContentTreeViewContract) -> None:
        """Responsibilities: _AST metadata source_."""
        self._tree: PythonAstContentTreeViewContract = tree

    def export_names(self) -> list[str]:
        """Responsibilities: _module export names_."""
        names: list[str] = []
        for statement in self._tree.tree().body:
            if not self._all_assignment(statement):
                continue
            match statement:
                case ast.AnnAssign(value=None):
                    continue
                case ast.AugAssign():
                    names.extend(self._assigned_names(statement))
                case _:
                    names = self._assigned_names(statement)
        return list(dict.fromkeys(names))

    def docstring_locations(self) -> list[JsonObject]:
        """Responsibilities: _scope docstring spans_."""
        spans: list[JsonObject] = []
        for node in self._tree.analysis_state().core().source_dependencies().node_index().nodes(self._tree.tree()):
            match node:
                case ast.Module(body=body) | ast.ClassDef(body=body):
                    self._append_body_span(body, spans)
                case ast.FunctionDef(body=body) | ast.AsyncFunctionDef(body=body):
                    self._append_body_span(body, spans)
        return spans
