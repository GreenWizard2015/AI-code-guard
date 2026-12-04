from __future__ import annotations

import ast

from implementation.ast.protocols import (
    PythonAstNodeIndexContract,
)
from implementation.rules.constants import PYTHON_VALUE_NAME_KEY
from implementation.types import JsonObject


class CallableStatements:
    """Responsibilities: _statement normalization_, _docstring line exclusion_."""

    _node_index: PythonAstNodeIndexContract

    def _assignment_value_name(self, value: ast.AST) -> str:
        """Responsibilities: _assigned alias name extraction_."""
        match value:
            case ast.Name():
                return value.id
            case _:
                return ""

    def _assignment_record(
        self,
        source_statement: ast.stmt,
        assignment_target: ast.expr,
        value_name: str,
        simple_alias: bool,
    ) -> JsonObject:
        """Responsibilities: _assignment statement record creation_."""
        name = ""
        destructured = False
        match assignment_target:
            case ast.Name():
                name = assignment_target.id
            case ast.Tuple() | ast.List():
                destructured = True
        statement: JsonObject = {
            "kind": "assignment",
            "line": source_statement.lineno - 1,
            "simple_alias": simple_alias,
            "destructured": destructured,
        }
        if name:
            statement["name"] = name
        if value_name:
            statement[PYTHON_VALUE_NAME_KEY] = value_name
        return statement

    def _value_assignment_record(
        self,
        assignment_statement: ast.stmt,
        target: ast.expr,
        value: ast.AST,
    ) -> JsonObject:
        """Responsibilities: _assignment value normalization_."""
        match value:
            case ast.Name():
                simple_alias = True
            case _:
                simple_alias = False
        return self._assignment_record(
            assignment_statement,
            target,
            self._assignment_value_name(value),
            simple_alias,
        )

    def _assignment_statement(self, statement: ast.AST, target: ast.expr) -> JsonObject:
        """Responsibilities: _assignment statement normalization_."""
        match statement:
            case ast.Assign():
                return self._value_assignment_record(statement, target, statement.value)
            case ast.AnnAssign():
                if statement.value is None:
                    return self._assignment_record(statement, target, "", simple_alias=False)
                return self._value_assignment_record(statement, target, statement.value)
            case _:
                return {}

    def _return_statement(self, item: ast.Return) -> JsonObject:
        """Responsibilities: _normalization output statement_."""
        statement: JsonObject = {
            "kind": "return",
            "line": item.lineno - 1,
        }
        match item.value:
            case ast.Name(id=name):
                statement["name"] = name
        return statement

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
            case ast.Expr(
                value=ast.Constant(value=str(), lineno=line, end_lineno=end_line),
            ):
                pass
            case _:
                return set()
        if end_line is None:
            end_line = line
        return set(range(line, end_line + 1))

    def _append_assignment_value(self, result: set[int], statement_node: ast.AST) -> None:
        """Responsibilities: _assignment value identity recording_."""
        value: ast.expr
        match statement_node:
            case ast.Assign(value=assigned_value) | ast.AugAssign(value=assigned_value):
                value = assigned_value
            case ast.AnnAssign(value=assigned_value):
                if assigned_value is None:
                    result.add(id(None))
                    return
                value = assigned_value
            case _:
                return
        match value:
            case ast.Constant(value=None):
                return
            case _:
                result.add(id(value))

    def __init__(self, node_index: PythonAstNodeIndexContract) -> None:
        """Responsibilities: _per-file AST index ownership_."""
        self._node_index = node_index

    def statement_node(self, item: ast.stmt) -> JsonObject:
        """Responsibilities: _classification normalization Python statement_."""
        match item:
            case ast.Assign():
                target: ast.expr = ast.Constant(value=None)
                if len(item.targets) == 1:
                    target = item.targets[0]
                return self._assignment_statement(item, target)
            case ast.AnnAssign():
                return self._assignment_statement(item, item.target)
            case ast.Return():
                return self._return_statement(item)
            case _:
                return {"kind": "other", "line": item.lineno - 1}

    def assignment_value_ids(self, tree: ast.AST) -> set[int]:
        """Responsibilities: _collection names assigned statement_."""
        result: set[int] = set()
        for node in self._node_index.nodes(tree):
            self._append_assignment_value(result, node)
        return result

    def body_without_docstring(self, body: list[ast.stmt]) -> list[ast.stmt]:
        """Responsibilities: _removal leading docstring callable_."""
        if body:
            if self.string_statement(body[0]):
                return body[1:]
        return body

    def collect_docstring_lines(
        self,
        root: ast.AST,
    ) -> set[int]:
        """Responsibilities: _collection source lines occupied_."""
        lines: set[int] = set()
        for node in self._node_index.nodes(root):
            lines.update(self._docstring_lines_for(node))
        return lines

    def count_code_lines(
        self,
        root: ast.AST,
        first_line: int,
        last_line: int,
    ) -> int:
        """Responsibilities: _source line span analysis_."""
        span_length = last_line - first_line
        span_length += 1
        docstring_line_count = 0
        for line in self.collect_docstring_lines(root):
            if first_line <= line <= last_line:
                docstring_line_count += 1
        return span_length - docstring_line_count

    def string_statement(self, statement: ast.stmt) -> bool:
        """Responsibilities: _classification statement string literal_."""
        match statement:
            case ast.Expr():
                match statement.value:
                    case ast.Constant(value=str()):
                        return True
                    case _:
                        return False
            case _:
                return False
