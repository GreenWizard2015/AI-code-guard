from __future__ import annotations

import ast
from functools import cached_property

from implementation.ast.protocols import PythonAstNodeIndexContract, PythonAstSourceAdapterProtocol
from implementation.references.aliases.python_reference_aliases import PythonReferenceAliases
from implementation.references.data_models import PythonReferenceAliasState
from implementation.rules.constants import (
    PYTHON_CONSTANT_KIND,
    PYTHON_OTHER_DECLARATION_KIND,
    PYTHON_PROTOCOL_DECLARATION_KIND,
    PYTHON_PROTOCOL_NAME,
    PYTHON_TYPE_ALIAS_DECLARATION_KIND,
    PYTHON_TYPE_ALIAS_NAME,
    PYTHON_TYPING_EXTENSIONS_MODULE,
    PYTHON_TYPING_MODULE,
)
from implementation.types import JsonObject


class PythonModuleConstantSpans:
    """Responsibilities: _module constant spans_, _type alias spans_, _protocol spans_."""

    _tree: ast.Module
    _source_adapter: PythonAstSourceAdapterProtocol

    @cached_property
    def _type_alias_names(self) -> frozenset[str]:
        """Responsibilities: _imported TypeAlias names_."""
        references = PythonReferenceAliases(PythonReferenceAliasState(), self._source_adapter)
        names = {PYTHON_TYPE_ALIAS_NAME}
        type_alias_names = frozenset({PYTHON_TYPE_ALIAS_NAME})
        nodes = self._node_index.nodes(self._tree)
        for alias in references.collect(self._tree, nodes):
            name = str(alias["name"])
            if references.resolved_name(name, type_alias_names):
                names.add(name)
        return frozenset(names)

    def _final_annotation(self, annotation: ast.AST) -> bool:
        """Responsibilities: _Final annotation recognition_."""
        while True:
            match annotation:
                case ast.Subscript(value=value):
                    annotation = value
                case ast.Name(id=name):
                    return name == "Final"
                case ast.Attribute(attr=name):
                    return name == "Final"
                case _:
                    return False

    def _constant(self, declaration: ast.stmt) -> bool:
        """Responsibilities: _module constant recognition_."""
        match declaration:
            case ast.Assign(targets=targets):
                return any(self._uppercase_name(target) for target in targets)
            case ast.AnnAssign(target=target, annotation=annotation):
                if self._uppercase_name(target):
                    return True
                return self._final_annotation(annotation)
            case _:
                return False

    def _uppercase_name(self, candidate: ast.AST) -> bool:
        """Responsibilities: _uppercase declaration recognition_."""
        match candidate:
            case ast.Name(id=name):
                return name.isupper()
            case _:
                return False

    def _type_alias(self, declaration: ast.AnnAssign) -> bool:
        """Responsibilities: _module type alias recognition_."""
        match declaration.target:
            case ast.Name():
                pass
            case _:
                return False
        match declaration.annotation:
            case ast.Name(id=name):
                return name in self._type_alias_names
            case ast.Attribute(attr=attr, value=ast.Name(id=module_name)):
                if attr != PYTHON_TYPE_ALIAS_NAME:
                    return False
                return module_name in {
                    PYTHON_TYPING_MODULE,
                    PYTHON_TYPING_EXTENSIONS_MODULE,
                }
            case _:
                return False

    def _protocol(self, declaration: ast.ClassDef) -> bool:
        """Responsibilities: _Protocol class recognition_."""
        for base in declaration.bases:
            match base:
                case ast.Name(id=name) if name == PYTHON_PROTOCOL_NAME:
                    return True
                case ast.Attribute(attr=name) if name == PYTHON_PROTOCOL_NAME:
                    return True
        return False

    def _kind(self, declaration: ast.stmt) -> str:
        """Responsibilities: _module declaration classification_."""
        if self._constant(declaration):
            return PYTHON_CONSTANT_KIND
        match declaration:
            case ast.AnnAssign() if self._type_alias(declaration):
                return PYTHON_TYPE_ALIAS_DECLARATION_KIND
            case ast.ClassDef() if self._protocol(declaration):
                return PYTHON_PROTOCOL_DECLARATION_KIND
            case _:
                return PYTHON_OTHER_DECLARATION_KIND

    def _nested_statement_children(self, block_statement: ast.stmt) -> list[ast.stmt]:
        """Responsibilities: _nested block statement collection_."""
        statements: list[ast.stmt] = []
        for child in self._node_index.children(block_statement):
            match child:
                case ast.stmt() as statement:
                    statements.append(statement)
                case _:
                    continue
        return statements

    def _nested_clause_bodies(self, clause_owner: ast.stmt, statements: list[ast.stmt]) -> None:
        """Responsibilities: _clause body statements_."""
        for child in self._node_index.children(clause_owner):
            match child:
                case ast.ExceptHandler(body=body):
                    statements.extend(body)
                case ast.match_case(body=body):
                    statements.extend(body)

    def _has_nested_body(self, container_statement: ast.stmt) -> bool:
        """Responsibilities: _nested module container recognition_."""
        match container_statement:
            case (
                ast.If()
                | ast.For()
                | ast.AsyncFor()
                | ast.While()
                | ast.With()
                | ast.AsyncWith()
                | ast.Try()
                | ast.TryStar()
                | ast.Match()
            ):
                return True
            case _:
                return False

    def _nested_statements(self, statement: ast.stmt) -> list[ast.stmt]:
        """Responsibilities: _nested module statement extraction_."""
        if not self._has_nested_body(statement):
            return []
        statements = self._nested_statement_children(statement)
        self._nested_clause_bodies(statement, statements)
        return statements

    def _module_statements(self) -> list[ast.stmt]:
        """Responsibilities: _recursive module declaration traversal_."""
        statements: list[ast.stmt] = []
        pending = list(reversed(self._tree.body))
        while pending:
            statement = pending.pop()
            statements.append(statement)
            pending.extend(reversed(self._nested_statements(statement)))
        return statements

    def _span(self, source_statement: ast.stmt) -> JsonObject:
        """Responsibilities: _source span record creation_."""
        position = source_statement
        end_line = position.lineno
        source_end_line = position.end_lineno
        if source_end_line is not None:
            end_line = source_end_line
        end_column = position.col_offset
        source_end_column = position.end_col_offset
        if source_end_column is not None:
            end_column = source_end_column
        return {
            "start_line": position.lineno - 1,
            "start_column": position.col_offset,
            "end_line": end_line - 1,
            "end_column": end_column,
        }

    def _matching_spans(
        self,
        statements: list[ast.stmt],
        kind: str,
    ) -> list[JsonObject]:
        """Responsibilities: _matching declaration span collection_."""
        spans: list[JsonObject] = []
        for statement in statements:
            if self._kind(statement) != kind:
                continue
            spans.append(self._span(statement))
        return spans

    def __init__(
        self,
        tree: ast.Module,
        node_index: PythonAstNodeIndexContract,
        source_adapter: PythonAstSourceAdapterProtocol,
    ) -> None:
        """Responsibilities: _module declaration analysis dependencies_."""
        self._tree: ast.Module = tree
        self._node_index: PythonAstNodeIndexContract = node_index
        self._source_adapter = source_adapter

    def collect_spans(self) -> list[JsonObject]:
        """Responsibilities: _module constant span collection_."""
        return self._matching_spans(self._module_statements(), PYTHON_CONSTANT_KIND)

    def collect_types(self) -> list[JsonObject]:
        """Responsibilities: _module type span collection_."""
        return self._matching_spans(self._tree.body, PYTHON_TYPE_ALIAS_DECLARATION_KIND)

    def collect_protocols(self) -> list[JsonObject]:
        """Responsibilities: _module Protocol span collection_."""
        return self._matching_spans(self._tree.body, PYTHON_PROTOCOL_DECLARATION_KIND)
