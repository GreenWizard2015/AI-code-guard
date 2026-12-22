from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstSourceAdapterProtocol
from implementation.rules.constants import (
    PYTHON_TYPE_ALIAS_NAME,
    PYTHON_TYPING_EXTENSIONS_MODULE,
    PYTHON_TYPING_MODULE,
)
from implementation.types import JsonObject


class PythonAnnotatedTypeAliasCollector:
    """Responsibilities: _annotated type alias recognition_, _target registration_."""

    def __init__(
        self,
        aliases: list[JsonObject],
        source_adapter: PythonAstSourceAdapterProtocol,
    ) -> None:
        """Responsibilities: _alias target ownership_."""
        self._aliases: list[JsonObject] = aliases
        self._source_adapter: PythonAstSourceAdapterProtocol = source_adapter

    def type_alias_annotation(self, annotation: ast.AST) -> bool:
        """Responsibilities: _TypeAlias annotation classification_."""
        match annotation:
            case ast.Name(id=name):
                return self.named_type_alias(name)
            case _:
                return self.qualified_type_alias(annotation)

    def named_type_alias(self, name: str) -> bool:
        """Responsibilities: _named TypeAlias resolution_."""
        if name == PYTHON_TYPE_ALIAS_NAME:
            return True
        return any(alias["name"] == name and alias["target"] == PYTHON_TYPE_ALIAS_NAME for alias in self._aliases)

    def qualified_type_alias(self, annotation: ast.AST) -> bool:
        """Responsibilities: _qualified TypeAlias recognition_."""
        match annotation:
            case ast.Attribute(attr=attribute, value=ast.Name(id=module_name)):
                if attribute != PYTHON_TYPE_ALIAS_NAME:
                    return False
                return module_name in {PYTHON_TYPING_MODULE, PYTHON_TYPING_EXTENSIONS_MODULE}
            case _:
                return False

    def append_type_alias(self, node: ast.AST) -> bool:
        """Responsibilities: _annotated type alias targets_."""
        match node:
            case ast.AnnAssign(annotation=annotation, target=ast.Name(id=name), value=value):
                if not self.type_alias_annotation(annotation):
                    return False
                if value is not None:
                    self._aliases.append({"name": name, "target": self._source_adapter.unparse(value)})
                return True
            case ast.AnnAssign(annotation=annotation):
                return self.type_alias_annotation(annotation)
            case _:
                return False
