from __future__ import annotations

import ast

from implementation.types import PythonNameSetIndex


class PythonEnumVariantIndex:
    """Responsibilities: _enum base import resolution_, _enum member indexing_."""

    _members: PythonNameSetIndex
    _enum_names: set[str]
    _enum_modules: set[str]

    def _import_name(self, imported: ast.alias) -> str:
        """Responsibilities: _enum import alias resolution_."""
        if imported.asname:
            return imported.asname
        return imported.name

    def _append_import_from(self, statement: ast.ImportFrom) -> None:
        """Responsibilities: _enum symbol registration_."""
        if statement.module != "enum":
            return
        for imported in statement.names:
            if imported.name in {"Enum", "IntEnum", "StrEnum"}:
                self._enum_names.add(self._import_name(imported))

    def _append_import(self, statement: ast.Import) -> None:
        """Responsibilities: _enum module alias registration_."""
        for imported in statement.names:
            if imported.name != "enum":
                continue
            module_alias = imported.asname
            if not module_alias:
                module_name = imported.name
                separator = module_name.find(".")
                module_alias = module_name
                if separator >= 0:
                    module_alias = module_name[:separator]
            self._enum_modules.add(module_alias)

    def _enum_base(self, base: ast.AST) -> bool:
        """Responsibilities: _standard enum base recognition_."""
        match base:
            case ast.Name():
                return base.id in self._enum_names
            case ast.Attribute():
                match base.value:
                    case ast.Name():
                        if base.value.id not in self._enum_modules:
                            return False
                        return base.attr in {"Enum", "IntEnum", "StrEnum"}
            case _:
                return False
        return False

    def _member_name(self, target: ast.AST) -> str:
        """Responsibilities: _enum member target lookup_."""
        match target:
            case ast.Name() if not target.id.startswith("_"):
                return target.id
            case _:
                return ""

    def _member_identity(self, value: ast.AST) -> str:
        """Responsibilities: _enum member value identity_."""
        match value:
            case ast.Constant():
                return f"{type(value.value).__name__}:{value.value!r}"
            case _:
                return ""

    def _append_member(
        self,
        target: ast.AST,
        value: ast.AST,
        members: set[str],
        values: set[str],
    ) -> bool:
        """Responsibilities: _enum member uniqueness_."""
        name = self._member_name(target)
        if not name:
            return False
        identity = self._member_identity(value)
        if not identity:
            return False
        if identity in values:
            return False
        values.add(identity)
        members.add(name)
        return True

    def _append_statement(
        self,
        statement: ast.AST,
        members: set[str],
        values: set[str],
    ) -> bool:
        """Responsibilities: _enum assignment processing_."""
        match statement:
            case ast.Assign():
                for target in statement.targets:
                    if not self._append_member(target, statement.value, members, values):
                        return False
            case ast.AnnAssign() if statement.value is not None:
                if not self._append_member(statement.target, statement.value, members, values):
                    return False
        return True

    def _enum_members(self, node: ast.ClassDef) -> set[str]:
        """Responsibilities: _unambiguous enum member collection_."""
        members: set[str] = set()
        values: set[str] = set()
        for statement in node.body:
            if not self._append_statement(statement, members, values):
                return set()
        return members

    def __init__(self, members: PythonNameSetIndex) -> None:
        """Responsibilities: _enum index initialization_."""
        self._members = members
        self._enum_names = set()
        self._enum_modules = set()

    def prepare_imports(self, tree: ast.Module) -> None:
        """Responsibilities: _enum base import indexing_."""
        self._enum_names.clear()
        self._enum_modules.clear()
        for statement in tree.body:
            match statement:
                case ast.ImportFrom():
                    self._append_import_from(statement)
                case ast.Import():
                    self._append_import(statement)

    def append_declaration(self, node: ast.AST) -> None:
        """Responsibilities: _enum declaration indexing_."""
        match node:
            case ast.ClassDef():
                if any(self._enum_base(base) for base in node.bases):
                    members = self._enum_members(node)
                    if members:
                        self._members.update({node.name: members})
