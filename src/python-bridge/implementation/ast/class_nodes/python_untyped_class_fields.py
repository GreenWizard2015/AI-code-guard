from __future__ import annotations

import ast

from implementation.ast.adapter_protocols import PythonAstNodeFactoryAdapterProtocol
from implementation.ast.class_nodes.python_slot_statement import PythonSlotStatement
from implementation.ast.class_nodes.types import PythonUntypedClassFieldsOptionsContract
from implementation.ast.protocols import (
    PythonAstNodeIndexContract,
    PythonInstanceFieldNamesContract,
    PythonSlotFieldsContract,
)
from implementation.rules.constants import PYTHON_DICT_ATTRIBUTE
from implementation.types import JsonObject


class PythonUntypedClassFields:
    """Responsibilities: _untyped class assignments_, _untyped method assignments_."""

    _node_factory: PythonAstNodeFactoryAdapterProtocol

    def _untyped_class_fields(self, assignment: ast.stmt) -> list[JsonObject]:
        """Responsibilities: _untyped class assignment collection_."""
        match assignment:
            case ast.Assign(targets=targets):
                pass
            case _:
                return []
        statement = PythonSlotStatement(assignment, self._node_factory)
        if statement.metadata():
            return []
        fields: list[JsonObject] = []
        for target in targets:
            match target:
                case ast.Name(id=name):
                    fields.append({"line": assignment.lineno - 1, "name": name})
        return fields

    def _untyped_assignment_fields(self, assignment: ast.Assign) -> list[JsonObject]:
        """Responsibilities: _untyped instance assignment collection_."""
        fields: list[JsonObject] = []
        for target in assignment.targets:
            match target:
                case ast.Attribute() if self._instance_field_names.instance_target(target):
                    fields.append({"line": assignment.lineno - 1, "name": target.attr})
        return fields

    def _method_body_fields(self, statements: list[ast.stmt]) -> list[JsonObject]:
        """Responsibilities: _untyped method field collection_."""
        fields: list[JsonObject] = []
        for statement in statements:
            for node in self._node_index.nodes(statement):
                match node:
                    case ast.Assign():
                        fields.extend(self._untyped_assignment_fields(node))
                    case ast.Call():
                        fields.extend(self._method_dictionary_fields(node))
        return fields

    def _method_dictionary_fields(self, node: ast.Call) -> list[JsonObject]:
        """Responsibilities: _method dictionary field extraction_."""
        match node:
            case ast.Call(
                func=ast.Attribute(
                    attr="update",
                    value=ast.Attribute(
                        attr=attribute_name,
                        value=ast.Name(id=receiver_name),
                    ),
                ),
                args=[ast.Dict() as dictionary, *_],
            ) if attribute_name == PYTHON_DICT_ATTRIBUTE and receiver_name in {"self", "cls"}:
                return self._dictionary_fields(node.lineno, dictionary)
            case _:
                return []

    def _dictionary_fields(self, line: int, dictionary: ast.Dict) -> list[JsonObject]:
        """Responsibilities: _dictionary entry field extraction_."""
        fields: list[JsonObject] = []
        for key in dictionary.keys:
            match key:
                case ast.Constant(value=str() as name):
                    fields.append({"line": line - 1, "name": name})
        return fields

    def _typed_names(self, typed_fields: list[JsonObject]) -> set[str]:
        """Responsibilities: _typed field name exclusion_."""
        names: set[str] = set()
        for field in typed_fields:
            match field["name"]:
                case str() as name if field["type"]:
                    names.add(name)
        names.update(self._instance_field_names.names())
        return names

    def _class_field_candidates(self) -> list[JsonObject]:
        """Responsibilities: _untyped class field candidates_."""
        candidates: list[JsonObject] = []
        for item in self._node.body:
            candidates.extend(self._untyped_class_fields(item))
        return candidates

    def _append_missing(
        self,
        fields: list[JsonObject],
        known_names: set[str],
        candidates: list[JsonObject],
        excluded_names: set[str],
    ) -> None:
        """Responsibilities: _untyped field deduplication_."""
        for field in candidates:
            match field["name"]:
                case str() as name:
                    pass
                case _:
                    continue
            if name in excluded_names or name in known_names:
                continue
            known_names.add(name)
            fields.append(field)

    def __init__(self, options: PythonUntypedClassFieldsOptionsContract) -> None:
        """Responsibilities: _untyped field candidate dependencies_."""
        self._node: ast.ClassDef = options.node
        self._node_index: PythonAstNodeIndexContract = options.node_index
        self._instance_field_names: PythonInstanceFieldNamesContract = options.instance_field_names
        self._slot_fields: PythonSlotFieldsContract = options.slot_fields
        self._node_factory = options.node_factory

    def method_fields(self, candidate: ast.stmt) -> list[JsonObject]:
        """Responsibilities: _untyped instance field selection_."""
        match candidate:
            case ast.FunctionDef(body=statements) | ast.AsyncFunctionDef(
                body=statements,
            ):
                return self._method_body_fields(statements)
            case _:
                return []

    def collect(self, typed_fields: list[JsonObject]) -> list[JsonObject]:
        """Responsibilities: _untyped field aggregation_."""
        typed_names = self._typed_names(typed_fields)
        fields = self._slot_fields.untyped_fields(typed_names)
        known_names: set[str] = set()
        for field in fields:
            match field["name"]:
                case str() as name:
                    known_names.add(name)
        self._append_missing(fields, known_names, self._class_field_candidates(), set())
        method_fields = [field for item in self._node.body for field in self.method_fields(item)]
        self._append_missing(fields, known_names, method_fields, typed_names)
        return fields
