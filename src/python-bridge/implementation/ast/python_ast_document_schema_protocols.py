from __future__ import annotations

from typing import Protocol

from implementation.ast.adapter_protocols import PythonTimeAdapterProtocol
from implementation.ast.protocols import (
    PythonAstNodeFactoryAdapterProtocol,
    PythonAstSourceAdapterProtocol,
    PythonAstTraversalAdapterProtocol,
)
from implementation.types import JsonObject
from protocols import PythonAstParseOutcomeContract


class PythonAstBridgeAdapterSetContract(Protocol):
    """Responsibilities: _Python AST bridge adapters_."""

    @property
    def traversal(self) -> PythonAstTraversalAdapterProtocol: ...

    @property
    def source(self) -> PythonAstSourceAdapterProtocol: ...

    @property
    def node_factory(self) -> PythonAstNodeFactoryAdapterProtocol: ...

    @property
    def time(self) -> PythonTimeAdapterProtocol: ...


class PythonAstDeclarationSchemaContract(Protocol):
    """Responsibilities: _AST declaration schemas_."""

    def schema_fields(self, data: JsonObject, group_name: str) -> JsonObject: ...

    def object_records(self, data: JsonObject, field: str) -> list[JsonObject]: ...

    def nested_callable(self, callable_data: JsonObject) -> JsonObject: ...

    def nested_class(self, class_data: JsonObject) -> JsonObject: ...


class PythonAstDocumentSchemaContract(Protocol):
    """Responsibilities: _AST document serialization_."""

    def syntax_error_result(self, parse_result: PythonAstParseOutcomeContract) -> JsonObject: ...

    def nested_ast(self, ast_data: JsonObject) -> JsonObject: ...
