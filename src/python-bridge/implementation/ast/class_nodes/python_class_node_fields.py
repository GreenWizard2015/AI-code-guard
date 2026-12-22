from __future__ import annotations

import ast

from implementation.ast.class_nodes.python_slot_statement import PythonSlotStatement
from implementation.ast.adapter_protocols import PythonAstNodeFactoryAdapterProtocol
from implementation.ast.protocols import (
    PythonClassFieldRecordContract,
    PythonInstanceFieldRecordsContract,
    PythonSlotFieldsContract,
    PythonUntypedClassFieldsContract,
)
from implementation.ast.class_nodes.protocols import (
    PythonClassNodeFieldDependenciesContract,
    PythonClassNodeOptionsContract,
)
from implementation.types import JsonObject

NodeData = JsonObject


class PythonClassNodeFields:
    """Responsibilities: _class field collection_, _instance field collection_."""

    _node_factory: PythonAstNodeFactoryAdapterProtocol
    _slot_fields: PythonSlotFieldsContract
    _field_records: PythonClassFieldRecordContract
    _instance_field_records: PythonInstanceFieldRecordsContract
    _untyped_field_records: PythonUntypedClassFieldsContract

    def _append_method_fields(
        self,
        fields: list[NodeData],
        known_instance_names: set[str],
    ) -> None:
        """Responsibilities: _instance field deduplication_."""
        for field in self._instance_field_records.for_class(self._node.body):
            name = self._field_records.field_name(field)
            if name not in known_instance_names:
                fields.append(field)
                known_instance_names.add(name)

    def _append_slot_fields(
        self,
        fields: list[NodeData],
        known_instance_names: set[str],
    ) -> None:
        """Responsibilities: _slot field completion_."""
        for name, line in self._slot_fields.fields().items():
            if name not in known_instance_names:
                fields.append(
                    {
                        "line": line,
                        "name": name,
                        "value_name": "",
                        "type": "",
                        "type_kind": "basic",
                        "readonly": False,
                        "class_variable": False,
                        "class_scope": False,
                        "visibility": self._field_records.visibility(name),
                    },
                )
                known_instance_names.add(name)

    def _class_fields(self, class_member: ast.stmt) -> list[NodeData]:
        """Responsibilities: _collection typed class fields_."""
        statement = PythonSlotStatement(class_member, self._node_factory)
        if statement.metadata():
            return []
        match class_member:
            case ast.AnnAssign(target=ast.Name(id=field_name)):
                is_slot = field_name in self._slot_fields.fields()
                return [
                    self._field_records.annotated_field(
                        class_member,
                        field_name,
                        not is_slot,
                    ),
                ]
            case ast.Assign():
                return self._field_records.assigned_fields(class_member)
            case _:
                return []

    def __init__(
        self,
        options: PythonClassNodeOptionsContract,
        field_dependencies: PythonClassNodeFieldDependenciesContract,
    ) -> None:
        """Responsibilities: _class field collection dependencies_."""
        self._node: ast.ClassDef = options.node
        self._node_factory = options.node_factory
        self._slot_fields = field_dependencies.slot_fields
        self._field_records = field_dependencies.field_records
        self._instance_field_records = field_dependencies.instance_field_records
        self._untyped_field_records = field_dependencies.untyped_field_records

    def fields(self) -> list[NodeData]:
        """Responsibilities: _collection typed class instance_."""
        fields = self.declared_fields()
        known_instance_names = {
            self._field_records.field_name(field) for field in fields if field["class_scope"] is False
        }
        self._append_method_fields(fields, known_instance_names)
        self._append_slot_fields(fields, known_instance_names)
        return fields

    def untyped_field_records(self) -> PythonUntypedClassFieldsContract:
        """Responsibilities: _untyped field classification access_."""
        return self._untyped_field_records

    def declared_fields(self) -> list[NodeData]:
        """Responsibilities: _class-level field declarations_."""
        fields: list[NodeData] = []
        for item in self._node.body:
            fields.extend(self._class_fields(item))
        return fields
