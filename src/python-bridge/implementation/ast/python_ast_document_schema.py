from __future__ import annotations

from implementation.ast.constants import (
    AST_CLASSES_KEY,
    AST_CONTROL_FLOW_FIELDS,
    AST_CONTROL_FLOW_KEY,
    AST_GROUPED_FIELDS,
    AST_MODULE_DECLARATION_FIELDS,
    AST_MODULE_DECLARATIONS_KEY,
    AST_REFERENCE_FIELDS,
    AST_REFERENCES_KEY,
    AST_SOURCE_FIELDS,
    AST_SOURCE_KEY,
    FUNCTIONS_KEY,
)
from implementation.ast.python_ast_document_schema_protocols import PythonAstDeclarationSchemaContract
from implementation.rules.constants import PYTHON_PARSE_ISSUES_KEY, PYTHON_REFERENCE_ALIASES_KEY
from implementation.types import JsonObject, JsonValueList
from protocols import PythonAstParseOutcomeContract


class PythonAstDocumentSchema:
    """Responsibilities: _AST document schema_, _syntax error schema_."""

    _declarations: PythonAstDeclarationSchemaContract

    def _empty_syntax_collections(self) -> JsonObject:
        """Responsibilities: _syntax error collection fields_."""
        return {
            "language": "python",
            AST_CLASSES_KEY: [],
            FUNCTIONS_KEY: [],
            "python_callable_count": {"count": 0, "first_line": 0},
            PYTHON_PARSE_ISSUES_KEY: [],
            "import_issues": [],
            "attribute_accesses": [],
            "call_references": [],
            "literal_references": [],
            "literal_constants": [],
            "private_accesses": [],
            "repeated_branches": [],
        }

    def _empty_syntax_metadata(self) -> JsonObject:
        """Responsibilities: _syntax error metadata fields_."""
        return {
            "module_constant_spans": [],
            "module_type_spans": [],
            "module_protocol_spans": [],
            "module_instances": [],
            "type_members": {},
            "named_symbols": [],
            "type_declarations": [],
            PYTHON_REFERENCE_ALIASES_KEY: [],
            "python_imports": [],
            "python_exports": [],
            "python_main_guard": False,
            "docstring_spans": [],
            "responsibility_targets": [],
            "coding_issues": [],
        }

    def _nested_source(self, source_data: JsonObject) -> JsonObject:
        """Responsibilities: _AST source section conversion_."""
        nested_classes: JsonValueList = []
        for class_data in self._declarations.object_records(source_data, AST_CLASSES_KEY):
            nested_classes.append(self._declarations.nested_class(class_data))
        source_data[AST_CLASSES_KEY] = nested_classes

        nested_callables: JsonValueList = []
        for callable_data in self._declarations.object_records(source_data, FUNCTIONS_KEY):
            nested_callables.append(self._declarations.nested_callable(callable_data))
        source_data[FUNCTIONS_KEY] = nested_callables
        return source_data

    def _nested_ast_sections(self, ast_data: JsonObject) -> JsonObject:
        """Responsibilities: _AST grouped sections_."""
        source_data = {key: value for key, value in ast_data.items() if key in AST_SOURCE_FIELDS}
        source = self._nested_source(source_data)
        references = {key: value for key, value in ast_data.items() if key in AST_REFERENCE_FIELDS}
        control_flow = {key: value for key, value in ast_data.items() if key in AST_CONTROL_FLOW_FIELDS}
        module_declarations = {key: value for key, value in ast_data.items() if key in AST_MODULE_DECLARATION_FIELDS}
        return {
            AST_SOURCE_KEY: source,
            AST_REFERENCES_KEY: references,
            AST_CONTROL_FLOW_KEY: control_flow,
            AST_MODULE_DECLARATIONS_KEY: module_declarations,
        }

    def __init__(self, declarations: PythonAstDeclarationSchemaContract) -> None:
        """Responsibilities: _AST declaration schema ownership_."""
        self._declarations = declarations

    def syntax_error_result(self, parse_result: PythonAstParseOutcomeContract) -> JsonObject:
        """Responsibilities: _syntax error result serialization_."""
        result = self._empty_syntax_collections()
        result.update(self._empty_syntax_metadata())
        result[PYTHON_PARSE_ISSUES_KEY] = [
            {"line": parse_result.issue_line(), "message": parse_result.issue_message()},
        ]
        return self.nested_ast(result)

    def nested_ast(self, ast_data: JsonObject) -> JsonObject:
        """Responsibilities: _AST schema grouping_."""
        sections = self._nested_ast_sections(ast_data)
        result = {key: value for key, value in ast_data.items() if key not in AST_GROUPED_FIELDS}
        result.update(sections)
        return result
