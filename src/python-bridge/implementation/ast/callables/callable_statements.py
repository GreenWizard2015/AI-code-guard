from __future__ import annotations

import ast

from implementation.ast.protocols import (
    PythonAstNodeIndexContract,
)
from implementation.rules.constants import PYTHON_VALUE_NAME_KEY
from implementation.types import JsonObject


class CallableStatements:
    """Responsibilities: _statement normalization_, _assignment value identity collection_."""

    _assignment_kind: str = "assignment"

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
            "kind": self._assignment_kind,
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

    def _multiple_assignment_statement(self, statement: ast.Assign) -> JsonObject:
        """Responsibilities: _chained assignment statement normalization_."""
        value_name = self._assignment_value_name(statement.value)
        record: JsonObject = {
            "kind": self._assignment_kind,
            "line": statement.lineno - 1,
            "simple_alias": len(value_name) > 0,
            "destructured": False,
        }
        if value_name:
            record[PYTHON_VALUE_NAME_KEY] = value_name
        return record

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

    _node_index: PythonAstNodeIndexContract

    def __init__(self, node_index: PythonAstNodeIndexContract) -> None:
        """Responsibilities: _statement normalization dependencies_."""
        self._node_index = node_index

    def statement_node(self, item: ast.stmt) -> JsonObject:
        """Responsibilities: _classification normalization Python statement_."""
        match item:
            case ast.Assign():
                if len(item.targets) != 1:
                    return self._multiple_assignment_statement(item)
                return self._assignment_statement(item, item.targets[0])
            case ast.AnnAssign():
                return self._assignment_statement(item, item.target)
            case ast.Return():
                return self._return_statement(item)
            case _:
                return {"kind": "other", "line": item.lineno - 1}

    def assignment_value_ids(self, tree: ast.AST) -> set[int]:
        """Responsibilities: _assignment value identity collection_."""
        result: set[int] = set()
        for node in self._node_index.nodes(tree):
            self._append_assignment_value(result, node)
        return result
