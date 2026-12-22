from __future__ import annotations

import ast
from functools import cached_property

from implementation.ast.callables.callable_analysis.callable_source_span_analysis import CallableSourceSpanAnalysis
from implementation.ast.class_nodes.data_models import (
    PythonClassNodeFieldDependencies,
    PythonUntypedClassFieldsOptions,
)
from implementation.ast.class_nodes.python_class_field_record import PythonClassFieldRecord
from implementation.ast.class_nodes.python_instance_field_names import PythonInstanceFieldNames
from implementation.ast.class_nodes.python_instance_field_records import PythonInstanceFieldRecords
from implementation.ast.class_nodes.python_class_method_node import (
    PythonClassMethodNode,
)
from implementation.ast.class_nodes.python_class_node_details import (
    PythonClassNodeDetails,
)
from implementation.ast.class_nodes.python_class_node_fields import (
    PythonClassNodeFields,
)
from implementation.ast.class_nodes.python_slot_fields import PythonSlotFields
from implementation.ast.class_nodes.python_untyped_class_fields import PythonUntypedClassFields
from implementation.ast.constants import (
    AST_CALLBACK_FIELDS_KEY,
    AST_DEPENDENCIES_KEY,
    AST_FIELDS_KEY,
    AST_INLINE_CALLBACK_FIELDS_KEY,
    AST_METHODS_KEY,
    AST_UNTYPED_FIELDS_KEY,
)
from implementation.ast.protocols import (
    PythonCallableSourceSpanAnalysisContract,
    PythonClassNodeDetailsContract,
    PythonClassNodeFieldsContract,
)
from implementation.ast.class_nodes.protocols import (
    PythonClassNodeFieldDependenciesContract,
    PythonClassNodeOptionsContract,
)
from implementation.types import JsonObject, JsonValueList


class PythonClassNode:
    """Responsibilities: _Python class node normalization_, _method metadata collection_."""

    def _method_metadata(self) -> JsonValueList:
        """Responsibilities: _class method metadata_."""
        methods: JsonValueList = []
        methods.extend(self.method_nodes)
        return methods

    def _field_metadata(self, fields: list[JsonObject]) -> JsonValueList:
        """Responsibilities: _class field metadata_."""
        field_values: JsonValueList = []
        field_values.extend(fields)
        return field_values

    def _untyped_field_metadata(self, fields: list[JsonObject]) -> JsonValueList:
        """Responsibilities: _untyped field metadata_."""
        untyped_fields: JsonValueList = []
        untyped_fields.extend(self._field_details.untyped_field_records().collect(fields))
        return untyped_fields

    def _dependency_metadata(self) -> JsonValueList:
        """Responsibilities: _class dependency metadata_."""
        dependencies: JsonValueList = []
        dependencies.extend(self._details.dependencies())
        return dependencies

    def _field_dependencies(
        self,
        options: PythonClassNodeOptionsContract,
    ) -> PythonClassNodeFieldDependenciesContract:
        """Responsibilities: _class field-analysis collaborator composition_."""
        instance_field_names = PythonInstanceFieldNames(options.node, options.node_index)
        slot_fields = PythonSlotFields(options.node, options.module_body, options.node_factory)
        field_records = PythonClassFieldRecord(options.container_aliases, options.source_adapter)
        instance_field_records = PythonInstanceFieldRecords(
            options.node_index,
            instance_field_names,
            field_records,
        )
        untyped_field_records = PythonUntypedClassFields(
            PythonUntypedClassFieldsOptions(
                node=options.node,
                node_index=options.node_index,
                instance_field_names=instance_field_names,
                slot_fields=slot_fields,
                node_factory=options.node_factory,
            ),
        )
        return PythonClassNodeFieldDependencies(
            slot_fields,
            field_records,
            instance_field_records,
            untyped_field_records,
        )

    def __init__(self, options: PythonClassNodeOptionsContract) -> None:
        """Responsibilities: _class AST normalization state_."""
        self._node: ast.ClassDef = options.node
        self._options: PythonClassNodeOptionsContract = options
        self._source_span_analysis: PythonCallableSourceSpanAnalysisContract = CallableSourceSpanAnalysis(
            options.node_index,
        )
        self._field_details: PythonClassNodeFieldsContract = PythonClassNodeFields(
            options,
            self._field_dependencies(options),
        )
        self._details: PythonClassNodeDetailsContract = PythonClassNodeDetails(
            options.node,
            options.node_index,
            self._source_span_analysis,
            options.source_adapter,
        )

    @cached_property
    def method_nodes(self) -> list[JsonObject]:
        """Responsibilities: _method node serialization_."""
        methods: list[JsonObject] = []
        for item in self._node.body:
            match item:
                case ast.FunctionDef() | ast.AsyncFunctionDef():
                    method_node = PythonClassMethodNode(item, self._options, self._source_span_analysis)
                    methods.append(method_node.result())
        return methods

    @cached_property
    def result(self) -> JsonObject:
        """Responsibilities: _class metadata assembly_."""
        metadata = self._details.metadata(self.method_nodes)
        fields = self._field_details.fields()
        metadata[AST_METHODS_KEY] = self._method_metadata()
        metadata[AST_FIELDS_KEY] = self._field_metadata(fields)
        metadata[AST_UNTYPED_FIELDS_KEY] = self._untyped_field_metadata(fields)
        metadata[AST_CALLBACK_FIELDS_KEY] = 0
        metadata[AST_INLINE_CALLBACK_FIELDS_KEY] = 0
        metadata[AST_DEPENDENCIES_KEY] = self._dependency_metadata()
        return metadata
