from __future__ import annotations

import ast

from implementation.ast.protocols import (
    PythonAstNodeIndexContract,
    PythonAstSourceAdapterProtocol,
    PythonAstTraversalAdapterProtocol,
)
from implementation.rules.coding_issues.assemblies.python_exception_handler_translations import (
    PythonExceptionHandlerTranslations,
)
from implementation.types import JsonObject


class PythonDuplicateErrorTranslation:
    """Responsibilities: _duplicate handler detection_, _translation issue reporting_."""

    def __init__(
        self,
        node_index: PythonAstNodeIndexContract,
        source_adapter: PythonAstSourceAdapterProtocol,
        traversal_adapter: PythonAstTraversalAdapterProtocol,
    ) -> None:
        """Responsibilities: _duplicate translation rule initialization_."""
        self._rule_id: str = "duplicate-error-translation"
        self._node_index: PythonAstNodeIndexContract = node_index
        self._source_adapter: PythonAstSourceAdapterProtocol = source_adapter
        self._traversal_adapter: PythonAstTraversalAdapterProtocol = traversal_adapter

    def exception_scopes(self, tree: ast.Module) -> list[ast.ExceptHandler]:
        """Responsibilities: _exception scope selection_."""
        scopes: list[ast.ExceptHandler] = []
        for node in self._node_index.nodes(tree):
            match node:
                case ast.ExceptHandler():
                    scopes.append(node)
        return scopes

    def issues(self, tree: ast.Module) -> list[JsonObject]:
        """Responsibilities: _duplicate handler translation reporting_."""
        issues: list[JsonObject] = []
        for handler in self.exception_scopes(tree):
            translation_scope = PythonExceptionHandlerTranslations(
                self._source_adapter,
                self._traversal_adapter,
            )
            keys = translation_scope.translations(handler)
            if len(keys) != len(set(keys)):
                issues.append(
                    {"line": handler.lineno - 1, "kind": self._rule_id, "name": ""},
                )
        return issues
