from __future__ import annotations

import ast

from implementation.rules.constants import (
    PYTHON_LITERAL_NAME,
    PYTHON_TYPING_EXTENSIONS_MODULE,
    PYTHON_TYPING_MODULE,
)
from implementation.types import PythonNameSetIndex


class PythonLiteralVariantIndex:
    """Responsibilities: _Literal import resolution_, _Literal alias indexing_."""

    _members: PythonNameSetIndex
    _discriminants: dict[str, str]
    _literal_names: set[str]
    _literal_modules: set[str]

    def _import_name(self, imported: ast.alias) -> str:
        """Responsibilities: _import alias resolution_."""
        if imported.asname:
            return imported.asname
        return imported.name

    def _append_import_from(self, statement: ast.ImportFrom) -> None:
        """Responsibilities: _Literal symbol import registration_."""
        if statement.module not in (
            PYTHON_TYPING_MODULE,
            PYTHON_TYPING_EXTENSIONS_MODULE,
        ):
            return
        for imported in statement.names:
            if imported.name == PYTHON_LITERAL_NAME:
                self._literal_names.add(self._import_name(imported))

    def _append_module_import(self, statement: ast.Import) -> None:
        """Responsibilities: _typing module import registration_."""
        for imported in statement.names:
            if imported.name not in (
                PYTHON_TYPING_MODULE,
                PYTHON_TYPING_EXTENSIONS_MODULE,
            ):
                continue
            self._literal_modules.add(self._import_name(imported))

    def _is_literal(self, annotation: ast.AST) -> bool:
        """Responsibilities: _Literal expression recognition_."""
        match annotation:
            case ast.Name(id=name):
                return name in self._literal_names
            case ast.Attribute(
                attr=attribute_name,
                value=ast.Name(id=module_name),
            ) if (
                attribute_name == PYTHON_LITERAL_NAME
            ):
                return module_name in self._literal_modules
            case _:
                return False

    def _literal_elements(self, value: ast.AST) -> list[ast.expr]:
        """Responsibilities: _Literal argument extraction_."""
        match value:
            case ast.Subscript(value=literal, slice=ast.Tuple(elts=elements)):
                if self._is_literal(literal):
                    return elements
            case ast.Subscript(value=literal, slice=element):
                if self._is_literal(literal):
                    return [element]
        return []

    def _string_members(self, elements: list[ast.expr]) -> set[str]:
        """Responsibilities: _string Literal member extraction_."""
        if not elements:
            return set()
        members: set[str] = set()
        for element in elements:
            match element:
                case ast.Constant(value=str() as member):
                    members.add(member)
                case _:
                    return set()
        return members

    def _append_literal_members(self, name: str, alias_expression: ast.AST) -> None:
        """Responsibilities: _Literal member indexing_."""
        elements = self._literal_elements(alias_expression)
        members = self._string_members(elements)
        if members:
            self._members.update({name: members})

    def _append_assigned_alias(self, statement: ast.Assign) -> None:
        """Responsibilities: _assigned Literal alias indexing_."""
        if len(statement.targets) != 1:
            return
        match statement.targets[0]:
            case ast.Name(id=name):
                self._append_literal_members(name, statement.value)

    def _append_annotated_alias(self, statement: ast.AnnAssign) -> None:
        """Responsibilities: _annotated Literal alias indexing_."""
        if statement.value is None:
            return
        match statement.target:
            case ast.Name(id=name):
                self._append_literal_members(name, statement.value)

    def __init__(
        self,
        members: PythonNameSetIndex,
        discriminants: dict[str, str],
    ) -> None:
        """Responsibilities: _Literal index initialization_."""
        self._members = members
        self._discriminants = discriminants
        self._literal_names = set()
        self._literal_modules = set()

    def prepare_imports(self, tree: ast.Module) -> None:
        """Responsibilities: _Literal import indexing_."""
        self._literal_names.clear()
        self._literal_modules.clear()
        for statement in tree.body:
            match statement:
                case ast.ImportFrom():
                    self._append_import_from(statement)
                case ast.Import():
                    self._append_module_import(statement)

    def append_alias(self, alias_declaration: ast.AST) -> None:
        """Responsibilities: _Literal declaration indexing_."""
        match alias_declaration:
            case ast.Assign():
                self._append_assigned_alias(alias_declaration)
            case ast.AnnAssign():
                self._append_annotated_alias(alias_declaration)
