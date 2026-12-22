from __future__ import annotations

import ast
from collections.abc import Iterable
from functools import cached_property

from implementation.ast.protocols import (
    PythonAstNodeIndexContract,
    PythonAstSourceAdapterProtocol,
    PythonCallableArgumentsContract,
)
from implementation.references.aliases.python_reference_aliases import PythonReferenceAliases
from implementation.references.data_models import PythonReferenceAliasState
from implementation.references.protocols import PythonReferenceAliasesContract
from implementation.rules.constants import (
    PYTHON_TYPE_ALIAS_FACTORY_NAME,
    PYTHON_TYPE_ALIAS_NAME,
    PYTHON_TYPING_EXTENSIONS_MODULE,
    PYTHON_TYPING_MODULE,
)
from implementation.types import JsonObject


class PythonTypeDeclarationCollector:
    """Responsibilities: _type declaration extraction_, _annotation alias resolution_."""

    def _named_factory_name(self, name: str) -> str:
        """Responsibilities: _aliased TypeAliasType factory resolution_."""
        if self.aliases.resolved_name(
            name,
            frozenset({PYTHON_TYPE_ALIAS_FACTORY_NAME}),
        ):
            return PYTHON_TYPE_ALIAS_FACTORY_NAME
        return ""

    def _attribute_factory_name(self, function: ast.Attribute) -> str:
        """Responsibilities: _qualified TypeAliasType factory resolution_."""
        if function.attr != PYTHON_TYPE_ALIAS_FACTORY_NAME:
            return ""
        match function.value:
            case ast.Name(id=module_name) if module_name in {
                PYTHON_TYPING_MODULE,
                PYTHON_TYPING_EXTENSIONS_MODULE,
            }:
                return PYTHON_TYPE_ALIAS_FACTORY_NAME
            case _:
                return ""

    def _factory_name(self, function: ast.AST) -> str:
        """Responsibilities: _TypeAliasType factory name resolution_."""
        match function:
            case ast.Name(id=name):
                return self._named_factory_name(name)
            case ast.Attribute():
                return self._attribute_factory_name(function)
            case _:
                return ""

    def _type_alias_factory(self, value: ast.AST) -> bool:
        """Responsibilities: _classification TypeAliasType factory_."""
        match value:
            case ast.Call(func=function):
                return self._factory_name(function) != ""
            case _:
                return False

    def _factory_in_value(self, value: ast.AST) -> bool:
        """Responsibilities: _classification nested TypeAliasType factory_."""
        pending: list[ast.AST] = [value]
        pending_index = 0
        while pending_index < len(pending):
            node = pending[pending_index]
            pending_index += 1
            match node:
                case ast.Call() if self._type_alias_factory(node):
                    return True
            pending.extend(self._node_index.children(node))
        return False

    def _annotated_declaration(self, node: ast.AnnAssign) -> list[JsonObject]:
        """Responsibilities: _collection annotated type declaration_."""
        match node.target:
            case ast.Name(id=name):
                pass
            case _:
                return []
        is_alias_annotation = self.type_alias_annotation(node.annotation)
        is_factory = False
        if node.value is not None:
            is_factory = self._factory_in_value(node.value)
        if not is_alias_annotation and not is_factory:
            return []
        return [{"name": name, "line": node.lineno - 1}]

    def _structural_declaration(
        self,
        node: ast.Assign,
        target: ast.AST,
    ) -> list[JsonObject]:
        """Responsibilities: _structural type declaration_."""
        if len(node.targets) != 1:
            return []
        match target:
            case ast.Name(id=name) if name[:1].isupper():
                if not self._callable_arguments.structural_type(node.value):
                    return []
                return [{"name": name, "line": node.lineno - 1}]
            case _:
                return []

    def _assigned_declaration(self, node: ast.Assign) -> list[JsonObject]:
        """Responsibilities: _collection assigned type declaration_."""
        if len(node.targets) == 0:
            return []
        target = node.targets[0]
        if self._factory_in_value(node.value):
            return [{"name": self._source_adapter.unparse(target), "line": node.lineno - 1}]
        return self._structural_declaration(node, target)

    def __init__(
        self,
        tree: ast.Module,
        callable_arguments: PythonCallableArgumentsContract,
        node_index: PythonAstNodeIndexContract,
        source_adapter: PythonAstSourceAdapterProtocol,
    ) -> None:
        """Responsibilities: _initialization type declaration collector_."""
        self._tree: ast.Module = tree
        self._callable_arguments: PythonCallableArgumentsContract = callable_arguments
        self._node_index: PythonAstNodeIndexContract = node_index
        self._source_adapter: PythonAstSourceAdapterProtocol = source_adapter

    @cached_property
    def aliases(self) -> PythonReferenceAliasesContract:
        """Responsibilities: _collection type declaration aliases_."""
        aliases = PythonReferenceAliases(PythonReferenceAliasState(), self._source_adapter)
        aliases.collect(self._tree, self._node_index.nodes(self._tree))
        return aliases

    def type_alias_annotation(self, annotation: ast.AST) -> bool:
        """Responsibilities: _classification type alias annotation_."""
        match annotation:
            case ast.Name(id=name):
                return bool(
                    self.aliases.resolved_name(
                        name,
                        frozenset({PYTHON_TYPE_ALIAS_NAME}),
                    ),
                )
            case ast.Attribute(
                attr=attribute_name,
                value=ast.Name(id=module_name),
            ) if (
                attribute_name == PYTHON_TYPE_ALIAS_NAME
            ):
                return module_name in {PYTHON_TYPING_MODULE, PYTHON_TYPING_EXTENSIONS_MODULE}
            case _:
                return False

    def declaration(self, node: ast.AST) -> list[JsonObject]:
        """Responsibilities: _classification type declaration_."""
        match node:
            case ast.ClassDef(name=name, lineno=line):
                return [{"name": name, "line": line - 1}]
            case ast.AnnAssign():
                return self._annotated_declaration(node)
            case ast.Assign():
                return self._assigned_declaration(node)
            case _:
                return []

    def declarations(self, nodes: Iterable[ast.AST]) -> list[JsonObject]:
        """Responsibilities: _collection type declarations_."""
        declarations: list[JsonObject] = []
        for node in nodes:
            declarations.extend(self.declaration(node))
        return declarations
