from __future__ import annotations

import ast

from implementation.ast.callables.python_scoped_type_alias_node import (
    PythonScopedTypeAliasNode,
)
from implementation.ast.callables.types import PythonTypeAliasRecord
from implementation.ast.protocols import PythonAstNodeIndexContract, PythonAstSourceAdapterProtocol
from implementation.references.aliases.python_reference_aliases import PythonReferenceAliases
from implementation.references.data_models import PythonReferenceAliasState
from implementation.references.protocols import PythonReferenceAliasesContract
from implementation.types import PythonASTLocatedNode


class PythonScopedTypeAliases:
    """Responsibilities: _lexical alias ownership_, _type alias resolution_."""

    def _scope_target(self, alias_name: str, scope: ast.AST, query_line: int) -> str:
        """Responsibilities: _scoped alias target lookup_."""
        candidates = [
            alias
            for alias in self._aliases
            if alias.name == alias_name and alias.scope is scope and alias.line <= query_line
        ]
        if not candidates:
            return ""
        return candidates[-1].target

    def _resolve_chain(self, alias_name: str, reference_line: int, scopes: list[ast.AST]) -> str:
        """Responsibilities: _transitive alias chain traversal_."""
        current = alias_name
        visited: set[str] = set()
        while current not in visited:
            visited.add(current)
            target = ""
            for scope in scopes:
                target = self._scope_target(current, scope, reference_line)
                if target != "":
                    break
            if target == "":
                return current
            current = target
        return current

    def __init__(
        self,
        tree: ast.AST,
        node_index: PythonAstNodeIndexContract,
        source_adapter: PythonAstSourceAdapterProtocol,
    ) -> None:
        """Responsibilities: _scoped alias source state_."""
        self._tree: ast.AST = tree
        self._node_index: PythonAstNodeIndexContract = node_index
        self._source_adapter: PythonAstSourceAdapterProtocol = source_adapter
        self._aliases: list[PythonTypeAliasRecord] = []

    def source_tree(self) -> ast.AST:
        """Responsibilities: _alias source tree_."""
        return self._tree

    def source_node_index(self) -> PythonAstNodeIndexContract:
        """Responsibilities: _alias node index access_."""
        return self._node_index

    def source_adapter(self) -> PythonAstSourceAdapterProtocol:
        """Responsibilities: _alias source rendering access_."""
        return self._source_adapter

    def collect(self) -> None:
        """Responsibilities: _scoped aliases_."""
        self._aliases.clear()
        reference_aliases: PythonReferenceAliasesContract = PythonReferenceAliases(
            PythonReferenceAliasState(),
            self._source_adapter,
        )
        for node in self._node_index.nodes(self._tree):
            match node:
                case ast.ImportFrom() | ast.Assign() | ast.AnnAssign():
                    alias_node = PythonScopedTypeAliasNode(node, self, reference_aliases)
                    alias_node.collect()

    def add_alias(self, name: str, target: str, scope: ast.AST, source_line: int) -> None:
        """Responsibilities: _scoped type alias records_."""
        self._aliases.append(PythonTypeAliasRecord(name, target, scope, source_line))

    def resolve(self, name: str, context: PythonASTLocatedNode) -> str:
        """Responsibilities: _transitive scoped alias resolution_."""
        alias_node = PythonScopedTypeAliasNode(
            context,
            self,
            PythonReferenceAliases(PythonReferenceAliasState(), self._source_adapter),
        )
        return self._resolve_chain(name, context.lineno, alias_node.scope_chain())
