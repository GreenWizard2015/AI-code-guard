from __future__ import annotations

import ast

from implementation.ast.constants import CLASS_BUILTIN_TYPES
from implementation.ast.protocols import PythonAstSourceAdapterProtocol
from implementation.references.protocols import PythonContainerAliasesContract
from implementation.rules.constants import PYTHON_CLASSVAR_NAME
from implementation.types import JsonObject


class PythonClassFieldRecord:
    """Responsibilities: _field scope classification_, _field metadata_."""

    def _annotation_root(self, annotation: ast.AST) -> ast.AST:
        """Responsibilities: _annotation root resolution_."""
        current = annotation
        while True:
            match current:
                case ast.Subscript(value=value):
                    resolved = self._container_aliases.container_values().container_value(current)
                    if resolved.found():
                        current = resolved.expression_node()
                        continue
                    current = value
                case _:
                    return current

    def _is_class_variable(self, annotation: ast.AST) -> bool:
        """Responsibilities: _ClassVar annotation classification_."""
        root = self._annotation_root(annotation)
        match root:
            case ast.Name(id=name):
                return name == PYTHON_CLASSVAR_NAME
            case ast.Attribute(attr=name):
                return name == PYTHON_CLASSVAR_NAME
            case _:
                return False

    def _annotation_kind(self, annotation: ast.expr) -> str:
        """Responsibilities: _field annotation category_."""
        match annotation:
            case ast.Subscript():
                return "generic"
            case ast.Name(id=name) if name in CLASS_BUILTIN_TYPES:
                return "basic"
            case _:
                return "named"

    def _value_name(self, value: ast.expr) -> str:
        """Responsibilities: _source value name resolution_."""
        match value:
            case ast.Name(id=name):
                return name
            case _:
                return ""

    def __init__(
        self,
        container_aliases: PythonContainerAliasesContract,
        source_adapter: PythonAstSourceAdapterProtocol,
    ) -> None:
        """Responsibilities: _field record dependency ownership_."""
        self._container_aliases: PythonContainerAliasesContract = container_aliases
        self._source_adapter: PythonAstSourceAdapterProtocol = source_adapter

    def visibility(self, name: str) -> str:
        """Responsibilities: _field visibility classification_."""
        if not name.startswith("_"):
            return "public"
        if name.startswith("__"):
            if name.endswith("__"):
                return "public"
        return "private"

    def field_name(self, field: JsonObject) -> str:
        """Responsibilities: _field name extraction_."""
        name = field["name"]
        match name:
            case str() as field_name:
                return field_name
            case _:
                raise TypeError("normalized field name must be text")

    def annotated_field(
        self,
        item: ast.AnnAssign,
        field_name: str,
        class_scope: bool = True,
    ) -> JsonObject:
        """Responsibilities: _annotated field record construction_."""
        annotation = item.annotation
        value_name = ""
        if item.value is not None:
            value_name = self._value_name(item.value)
        class_variable = False
        if class_scope:
            class_variable = self._is_class_variable(annotation)
        return {
            "line": item.lineno - 1,
            "name": field_name,
            "value_name": value_name,
            "type": self._source_adapter.unparse(annotation),
            "type_kind": self._annotation_kind(annotation),
            "readonly": False,
            "class_variable": class_variable,
            "class_scope": class_scope,
            "visibility": self.visibility(field_name),
        }

    def instance_field(self, line: int, value: ast.expr, field_name: str) -> JsonObject:
        """Responsibilities: _instance field record creation_."""
        return {
            "line": line - 1,
            "name": field_name,
            "value_name": self._value_name(value),
            "type": "",
            "type_kind": "basic",
            "readonly": False,
            "class_variable": False,
            "class_scope": False,
            "visibility": self.visibility(field_name),
        }

    def assigned_fields(self, item: ast.Assign) -> list[JsonObject]:
        """Responsibilities: _assigned class field records_."""
        fields: list[JsonObject] = []
        for target in item.targets:
            match target:
                case ast.Name(id=name):
                    fields.append(
                        {
                            "line": item.lineno - 1,
                            "name": name,
                            "value_name": self._value_name(item.value),
                            "type": "",
                            "type_kind": "basic",
                            "readonly": False,
                            "class_variable": False,
                            "class_scope": True,
                            "visibility": self.visibility(name),
                        },
                    )
        return fields
