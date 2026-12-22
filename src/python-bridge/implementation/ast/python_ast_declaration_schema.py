from __future__ import annotations

from implementation.ast.constants import (
    AST_CLASSIFICATION_KEY,
    AST_DECLARATION_KEY,
    AST_FIELD_ANALYSIS_KEY,
    AST_FIELD_OBJECT_RECORD_REQUIRED,
    AST_FIELD_RECORDS_REQUIRED,
    AST_IDENTITY_KEY,
    AST_METHODS_KEY,
    AST_METRICS_KEY,
    AST_SIGNATURE_KEY,
    AST_STRUCTURE_KEY,
    AST_TEST_BEHAVIOR_KEY,
    CALLABLE_DECLARATION_FIELDS,
    CALLABLE_GROUPED_FIELDS,
    CALLABLE_IDENTITY_FIELDS,
    CALLABLE_METRIC_FIELDS,
    CALLABLE_SIGNATURE_FIELDS,
    CALLABLE_TEST_BEHAVIOR_FIELDS,
    CLASS_FIELD_ANALYSIS_FIELDS,
    CLASS_GROUPED_FIELDS,
    CLASS_IDENTITY_FIELDS,
    CLASS_STRUCTURE_FIELDS,
    CLASSIFICATION_FIELDS,
)
from implementation.ast.types import PythonAstFieldGroupMap
from implementation.types import JsonObject, JsonValueList


class PythonAstDeclarationSchema:
    """Responsibilities: _callable declaration schema_, _class declaration schema_."""

    _field_groups: PythonAstFieldGroupMap

    def __init__(self) -> None:
        """Responsibilities: _schema section configuration_."""
        self._field_groups = {
            "callable_identity": CALLABLE_IDENTITY_FIELDS,
            "callable_metrics": CALLABLE_METRIC_FIELDS,
            "callable_signature": CALLABLE_SIGNATURE_FIELDS,
            "callable_test_behavior": CALLABLE_TEST_BEHAVIOR_FIELDS,
            "callable_declaration": CALLABLE_DECLARATION_FIELDS,
            "class_identity": CLASS_IDENTITY_FIELDS,
            "class_structure": CLASS_STRUCTURE_FIELDS,
            "class_classification": CLASSIFICATION_FIELDS,
            "class_field_analysis": CLASS_FIELD_ANALYSIS_FIELDS,
        }

    def schema_fields(self, data: JsonObject, group_name: str) -> JsonObject:
        """Responsibilities: _AST schema field selection_."""
        selected: JsonObject = {}
        for key, value in data.items():
            if key in self._field_groups[group_name]:
                selected[key] = value
        return selected

    def object_records(self, data: JsonObject, field: str) -> list[JsonObject]:
        """Responsibilities: _nested AST record extraction_."""
        records = data[field]
        match records:
            case list() as record_values:
                result: list[JsonObject] = []
                for record in record_values:
                    match record:
                        case dict() as object_record:
                            result.append(object_record)
                        case _:
                            raise TypeError(AST_FIELD_OBJECT_RECORD_REQUIRED.format(field=field))
                return result
            case _:
                raise TypeError(AST_FIELD_RECORDS_REQUIRED.format(field=field))

    def callable_groups(self, callable_data: JsonObject) -> JsonObject:
        """Responsibilities: _callable schema sections_."""
        return {
            AST_IDENTITY_KEY: self.schema_fields(callable_data, "callable_identity"),
            AST_METRICS_KEY: self.schema_fields(callable_data, "callable_metrics"),
            AST_SIGNATURE_KEY: self.schema_fields(callable_data, "callable_signature"),
            AST_TEST_BEHAVIOR_KEY: self.schema_fields(callable_data, "callable_test_behavior"),
            AST_DECLARATION_KEY: self.schema_fields(callable_data, "callable_declaration"),
        }

    def nested_callable(self, callable_data: JsonObject) -> JsonObject:
        """Responsibilities: _callable schema grouping_."""
        result = {key: value for key, value in callable_data.items() if key not in CALLABLE_GROUPED_FIELDS}
        result.update(self.callable_groups(callable_data))
        return result

    def class_groups(self, class_data: JsonObject) -> JsonObject:
        """Responsibilities: _class schema sections_."""
        structure = self.schema_fields(class_data, "class_structure")
        methods = self.object_records(structure, AST_METHODS_KEY)
        nested_methods: JsonValueList = [self.nested_callable(method) for method in methods]
        structure[AST_METHODS_KEY] = nested_methods
        return {
            AST_IDENTITY_KEY: self.schema_fields(class_data, "class_identity"),
            AST_STRUCTURE_KEY: structure,
            AST_CLASSIFICATION_KEY: self.schema_fields(class_data, "class_classification"),
            AST_FIELD_ANALYSIS_KEY: self.schema_fields(class_data, "class_field_analysis"),
        }

    def nested_class(self, class_data: JsonObject) -> JsonObject:
        """Responsibilities: _class schema grouping_."""
        result = {key: value for key, value in class_data.items() if key not in CLASS_GROUPED_FIELDS}
        result.update(self.class_groups(class_data))
        return result
