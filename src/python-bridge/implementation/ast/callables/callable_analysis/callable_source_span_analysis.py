from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract


class CallableSourceSpanAnalysis:
    """Responsibilities: _docstring spans_, _callable source line counts_."""

    _node_index: PythonAstNodeIndexContract

    def _docstring_body(self, owner_node: ast.AST) -> list[ast.stmt]:
        """Responsibilities: _docstring owner body selection_."""
        match owner_node:
            case ast.Module():
                return owner_node.body
            case ast.ClassDef():
                return owner_node.body
            case ast.FunctionDef():
                return owner_node.body
            case ast.AsyncFunctionDef():
                return owner_node.body
            case _:
                return []

    def _docstring_lines_for(self, callable_node: ast.AST) -> set[int]:
        """Responsibilities: _collection docstring lines nested_."""
        body = self._docstring_body(callable_node)
        if not body:
            return set()
        return self._docstring_statement_lines(body[0])

    def _docstring_statement_lines(self, statement: ast.stmt) -> set[int]:
        """Responsibilities: _docstring statement source span_."""
        if not self.string_statement(statement):
            return set()
        match statement:
            case ast.Expr(value=ast.Constant(value=str(), lineno=line, end_lineno=end_line)):
                pass
            case _:
                return set()
        if end_line is None:
            end_line = line
        return set(range(line, end_line + 1))

    def _collect_docstring_lines(self, root: ast.AST) -> set[int]:
        """Responsibilities: _collection source lines occupied_."""
        lines: set[int] = set()
        for node in self._node_index.nodes(root):
            lines.update(self._docstring_lines_for(node))
        return lines

    def __init__(self, node_index: PythonAstNodeIndexContract) -> None:
        """Responsibilities: _source span analysis initialization_."""
        self._node_index = node_index

    def body_without_docstring(self, body: list[ast.stmt]) -> list[ast.stmt]:
        """Responsibilities: _removal leading docstring callable_."""
        if not body:
            return body
        if self.string_statement(body[0]):
            return body[1:]
        return body

    def count_code_lines(self, root: ast.AST, first_line: int, last_line: int) -> int:
        """Responsibilities: _source line span analysis_."""
        span_length = (last_line - first_line) + 1
        docstring_line_count = sum(
            1
            for line in self._collect_docstring_lines(root)
            if first_line <= line <= last_line
        )
        return span_length - docstring_line_count

    def string_statement(self, statement: ast.stmt) -> bool:
        """Responsibilities: _classification statement string literal_."""
        match statement:
            case ast.Expr(value=ast.Constant(value=str())):
                return True
            case _:
                return False
