from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.rules.constants import (
    PYTHON_PROTOCOL_NAME,
    PYTHON_TYPING_EXTENSIONS_MODULE,
    PYTHON_TYPING_MODULE,
)
from implementation.types import (
    PythonNameSetIndex,
    PythonStructuralImplementationsIndex,
)


class PythonStructuralMemberIndex:
    """Responsibilities: _Protocol member index_, _implementation contract index_."""

    _protocol_members: PythonNameSetIndex
    _implementations: PythonStructuralImplementationsIndex
    _protocol_names: set[str]
    _protocol_modules: set[str]
    _tree: ast.AST
    _node_index: PythonAstNodeIndexContract

    def _append_from_import(self, statement: ast.ImportFrom) -> None:
        """Responsibilities: _Protocol name import bindings_."""
        if statement.module not in (
            PYTHON_TYPING_MODULE,
            PYTHON_TYPING_EXTENSIONS_MODULE,
        ):
            return
        for alias in statement.names:
            if alias.name != PYTHON_PROTOCOL_NAME:
                continue
            self._protocol_names.add(alias.asname or alias.name)

    def _append_module_import(self, statement: ast.Import) -> None:
        """Responsibilities: _typing module import bindings_."""
        for alias in statement.names:
            if alias.name not in (
                PYTHON_TYPING_MODULE,
                PYTHON_TYPING_EXTENSIONS_MODULE,
            ):
                continue
            self._protocol_modules.add(alias.asname or alias.name)

    def _append_typing_imports(self) -> None:
        """Responsibilities: _typing Protocol import bindings_."""
        match self._tree:
            case ast.Module(body=statements):
                for statement in statements:
                    match statement:
                        case ast.ImportFrom():
                            self._append_from_import(statement)
                        case ast.Import():
                            self._append_module_import(statement)

    def _protocol_base(self, base: ast.AST) -> bool:
        """Responsibilities: _typing Protocol inheritance classification_."""
        match base:
            case ast.Name(id=name):
                return name in self._protocol_names
            case ast.Attribute(
                attr=attribute_name,
                value=ast.Name(id=module_name),
            ) if (
                attribute_name == PYTHON_PROTOCOL_NAME
            ):
                return module_name in self._protocol_modules
            case _:
                return False

    def _callable_member_names(self, members: list[ast.stmt]) -> set[str]:
        """Responsibilities: _protocol callable member names_."""
        names: set[str] = set()
        for member in members:
            match member:
                case ast.FunctionDef(name=name) | ast.AsyncFunctionDef(name=name):
                    names.add(name)
        return names

    def _append_protocols(self) -> None:
        """Responsibilities: _project Protocol member collection_."""
        for node in self._node_index.nodes(self._tree):
            match node:
                case ast.ClassDef(name=name, bases=bases, body=body) if any(
                    self._protocol_base(base) for base in bases
                ):
                    self._protocol_members.update({name: self._callable_member_names(body)})

    def _append_named_implementation(
        self,
        class_name: str,
        base: ast.AST,
        members: set[str],
    ) -> None:
        """Responsibilities: _named Protocol implementation indexing_."""
        match base:
            case ast.Name():
                base_name = base.id
            case _:
                return
        contract = self._protocol_members.get(base_name)
        if contract is None:
            return
        if not contract.issubset(members):
            return
        implementations = self._implementations.setdefault(class_name, {})
        implementations[base_name] = contract

    def _append_class_implementations(self, node: ast.ClassDef) -> None:
        """Responsibilities: _class Protocol implementation indexing_."""
        members = self._callable_member_names(node.body)
        for base in node.bases:
            self._append_named_implementation(node.name, base, members)

    def _append_implementations(self) -> None:
        """Responsibilities: _concrete Protocol implementation indexing_."""
        for node in self._node_index.nodes(self._tree):
            match node:
                case ast.ClassDef():
                    self._append_class_implementations(node)

    def __init__(self, tree: ast.AST, node_index: PythonAstNodeIndexContract) -> None:
        """Responsibilities: _source-bound Protocol index construction_."""
        self._tree = tree
        self._node_index = node_index
        self._protocol_members = {}
        self._implementations = {}
        self._protocol_names = set()
        self._protocol_modules = set()

    def prepare(self) -> None:
        """Responsibilities: _source Protocol contract indexing_."""
        match self._tree:
            case ast.Module():
                pass
            case _:
                return
        self._append_typing_imports()
        self._append_protocols()
        self._append_implementations()

    def members(self, name: str) -> set[str]:
        """Responsibilities: _Protocol method lookup_."""
        return self._protocol_members.get(name, set())

    def contains(self, name: str) -> bool:
        """Responsibilities: _Protocol identity lookup_."""
        return name in self._protocol_members

    def implementation_contracts(self, class_name: str) -> PythonNameSetIndex:
        """Responsibilities: _implementation Protocol lookup_."""
        return self._implementations.get(class_name, {})
