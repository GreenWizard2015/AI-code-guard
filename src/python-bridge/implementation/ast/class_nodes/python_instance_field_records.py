from __future__ import annotations

import ast

from implementation.ast.protocols import (
    PythonAstNodeIndexContract,
    PythonClassFieldRecordContract,
    PythonInstanceFieldNamesContract,
)
from implementation.rules.constants import PYTHON_DICT_ATTRIBUTE
from implementation.types import JsonObject


class PythonInstanceFieldRecords:
    """Responsibilities: _method field discovery_, _instance field records_."""

    def _method_body_nodes(self, statements: list[ast.stmt]) -> list[ast.AST]:
        """Responsibilities: _method execution-scope traversal_."""
        pending: list[ast.AST] = list(reversed(statements))
        nodes: list[ast.AST] = []
        while pending:
            current = pending.pop()
            nodes.append(current)
            match current:
                case ast.FunctionDef() | ast.AsyncFunctionDef() | ast.ClassDef() | ast.Lambda():
                    continue
            pending.extend(reversed(self._node_index.children(current)))
        return nodes

    def _assignment_fields(self, assignment: ast.stmt) -> list[JsonObject]:
        """Responsibilities: _assignment field record collection_."""
        match assignment:
            case ast.Assign():
                return self._assigned_instance_fields(assignment)
            case ast.AnnAssign():
                return self._annotated_instance_fields(assignment)
            case _:
                return []

    def _dict_update_fields(self, call: ast.Call) -> list[JsonObject]:
        """Responsibilities: _dynamic instance field records_."""
        if not self._instance_dictionary_update(call.func):
            return []
        if not call.args:
            return []
        match call.args[0]:
            case ast.Dict() as dictionary:
                return self._dictionary_field_records(call.lineno, dictionary)
            case _:
                return []

    def _instance_dictionary_update(self, update_function: ast.expr) -> bool:
        """Responsibilities: _instance dictionary update recognition_."""
        match update_function:
            case ast.Attribute(
                attr="update",
                value=ast.Attribute(
                    attr=attribute_name,
                    value=ast.Name(id=receiver_name),
                ),
            ) if attribute_name == PYTHON_DICT_ATTRIBUTE and receiver_name in {"self", "cls"}:
                return True
            case _:
                return False

    def _dictionary_field_records(self, call_line: int, dictionary: ast.Dict) -> list[JsonObject]:
        """Responsibilities: _dictionary entry field records_."""
        fields: list[JsonObject] = []
        for key, value in zip(dictionary.keys, dictionary.values, strict=False):
            match key:
                case ast.Constant(value=str() as str_value):
                    fields.append(
                        self._field_records.instance_field(call_line, value, str_value),
                    )
        return fields

    def _assigned_instance_fields(self, assignment: ast.Assign) -> list[JsonObject]:
        """Responsibilities: _assigned instance field records_."""
        fields: list[JsonObject] = []
        for target in assignment.targets:
            match target:
                case ast.Attribute() if self._instance_field_names.instance_target(target):
                    fields.append(
                        self._field_records.instance_field(
                            assignment.lineno,
                            assignment.value,
                            target.attr,
                        ),
                    )
        return fields

    def _annotated_instance_fields(self, assignment: ast.AnnAssign) -> list[JsonObject]:
        """Responsibilities: _annotated instance field records_."""
        target = assignment.target
        match target:
            case ast.Attribute() if self._instance_field_names.instance_target(target):
                return [
                    self._field_records.annotated_field(
                        assignment,
                        target.attr,
                        class_scope=False,
                    ),
                ]
            case _:
                return []

    def __init__(
        self,
        node_index: PythonAstNodeIndexContract,
        instance_field_names: PythonInstanceFieldNamesContract,
        field_records: PythonClassFieldRecordContract,
    ) -> None:
        """Responsibilities: _instance field analysis dependencies_."""
        self._node_index: PythonAstNodeIndexContract = node_index
        self._instance_field_names: PythonInstanceFieldNamesContract = instance_field_names
        self._field_records: PythonClassFieldRecordContract = field_records

    def for_method(self, method: ast.stmt) -> list[JsonObject]:
        """Responsibilities: _method instance field collection_."""
        match method:
            case ast.FunctionDef(body=statements) | ast.AsyncFunctionDef(body=statements):
                pass
            case _:
                return []
        fields: list[JsonObject] = []
        for node in self._method_body_nodes(statements):
            match node:
                case ast.Assign() | ast.AnnAssign():
                    fields.extend(self._assignment_fields(node))
                case ast.Call():
                    fields.extend(self._dict_update_fields(node))
        return fields

    def for_class(self, methods: list[ast.stmt]) -> list[JsonObject]:
        """Responsibilities: _class instance field collection_."""
        fields: list[JsonObject] = []
        for method in methods:
            fields.extend(self.for_method(method))
        return fields
