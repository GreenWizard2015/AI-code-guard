from __future__ import annotations

import ast
from functools import cached_property

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.rules.constants import (
    PYTHON_BUILTINS_MODULE,
    PYTHON_TYPING_EXTENSIONS_MODULE,
    PYTHON_TYPING_MODULE,
)
from implementation.rules.union.protocols import (
    PythonConditionalTypeAliasAnalysisContract,
)


class PythonUnionDeclarationAnnotations:
    """Responsibilities: _declaration annotation lookup_, _module alias indexing_."""

    def _module_alias_statement(self, statement: ast.stmt) -> bool:
        """Responsibilities: _module alias statement selection_."""
        match statement:
            case ast.Assign() | ast.AnnAssign():
                return True
            case ast.Import():
                return any(alias.name == PYTHON_BUILTINS_MODULE for alias in statement.names)
            case ast.ImportFrom():
                return statement.module in (PYTHON_TYPING_MODULE, PYTHON_TYPING_EXTENSIONS_MODULE)
            case _:
                return False

    def _class_field_annotations(self, class_node: ast.ClassDef) -> set[int]:
        """Responsibilities: _class field annotation collection_."""
        annotations: set[int] = set()
        for statement in class_node.body:
            match statement:
                case ast.AnnAssign():
                    annotations.add(id(statement))
        return annotations

    @cached_property
    def _field_annotations(self) -> set[int]:
        """Responsibilities: _class field annotation index_."""
        annotations: set[int] = set()
        for class_node in self._node_index.nodes(self._tree):
            match class_node:
                case ast.ClassDef():
                    annotations.update(self._class_field_annotations(class_node))
        return annotations

    @cached_property
    def _module_alias_statements(self) -> list[ast.stmt]:
        """Responsibilities: _module typing alias statements_."""
        match self._tree:
            case ast.Module():
                return [statement for statement in self._tree.body if self._module_alias_statement(statement)]
            case _:
                return []

    def _assignment_annotations(self, assignment_statement: ast.AST) -> list[ast.expr]:
        """Responsibilities: _assigned type annotation collection_."""
        match assignment_statement:
            case ast.Assign():
                if self._type_alias_analysis.type_alias(assignment_statement.value):
                    return [assignment_statement.value]
                return []
            case _:
                return []

    def _field_annotation(self, field_statement: ast.AST) -> list[ast.expr]:
        """Responsibilities: _field type annotation collection_."""
        match field_statement:
            case ast.AnnAssign():
                if not self.field_declaration(field_statement):
                    return []
                return [field_statement.annotation]
            case _:
                return []

    def _callable_annotations(self, callable_declaration: ast.AST) -> list[ast.expr]:
        """Responsibilities: _callable type annotation collection_."""
        match callable_declaration:
            case ast.arg():
                if callable_declaration.annotation is not None:
                    return [callable_declaration.annotation]
                return []
            case ast.FunctionDef() | ast.AsyncFunctionDef():
                returns = callable_declaration.returns
                if returns is None:
                    return []
                return [returns]
            case _:
                return []

    def __init__(
        self,
        tree: ast.AST,
        node_index: PythonAstNodeIndexContract,
        type_alias_analysis: PythonConditionalTypeAliasAnalysisContract,
    ) -> None:
        """Responsibilities: _annotation source ownership_."""
        self._tree: ast.AST = tree
        self._node_index: PythonAstNodeIndexContract = node_index
        self._type_alias_analysis: PythonConditionalTypeAliasAnalysisContract = type_alias_analysis

    def module_alias_statements(self) -> list[ast.stmt]:
        """Responsibilities: _module typing alias access_."""
        return self._module_alias_statements

    def field_declaration(self, field_candidate: ast.AST) -> bool:
        """Responsibilities: _field declaration classification_."""
        match field_candidate:
            case ast.AnnAssign():
                return id(field_candidate) in self._field_annotations
            case _:
                return False

    def annotations(self, declaration_node: ast.AST) -> list[ast.expr]:
        """Responsibilities: _declaration annotation lookup_."""
        values = self._assignment_annotations(declaration_node)
        if values:
            return values
        values = self._field_annotation(declaration_node)
        if values:
            return values
        return self._callable_annotations(declaration_node)
