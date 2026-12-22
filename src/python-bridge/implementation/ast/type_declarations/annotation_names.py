from __future__ import annotations

import ast
from collections.abc import Mapping
from contextvars import ContextVar

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.types import PythonGenericNames


class AnnotationNames:
    """Responsibilities: _annotation name resolution_, _constructor alias resolution_."""

    _node_index: PythonAstNodeIndexContract
    _generics: ContextVar[PythonGenericNames]

    def _expression_children(self, parent: ast.AST) -> list[ast.expr]:
        """Responsibilities: _annotation expression child selection_."""
        expressions: list[ast.expr] = []
        for child in self._node_index.children(parent):
            match child:
                case ast.expr():
                    expressions.append(child)
        return expressions

    def _string_children(self, source: str) -> list[ast.expr]:
        """Responsibilities: _string annotation expression parsing_."""
        try:
            parsed = self._node_index.ast_module_adapter().syntax_tree(source, mode="eval")
        except SyntaxError:
            return []
        match parsed:
            case ast.Expression(body=body):
                return [body]
            case _:
                return []

    def _generic_children(self, current: ast.Subscript) -> list[ast.expr]:
        """Responsibilities: _transparent generic annotation children_."""
        match current:
            case ast.Subscript(value=ast.Name(id=name), slice=ast.Tuple() as elements):
                if name in self._generics.get():
                    return self._expression_children(elements)
                return []
            case ast.Subscript(value=ast.Name(id=name), slice=element):
                if name in self._generics.get():
                    return [element]
                return []
            case _:
                return []

    def _annotation_children(self, current: ast.expr) -> list[ast.expr]:
        """Responsibilities: _annotation traversal step_."""
        match current:
            case ast.Constant(value=str() as source):
                return self._string_children(source)
            case ast.BinOp(op=ast.BitOr()):
                return self._expression_children(current)
            case ast.Subscript():
                return self._generic_children(current)
            case _:
                return []

    def __init__(self, node_index: PythonAstNodeIndexContract) -> None:
        """Responsibilities: _annotation traversal state_."""
        self._node_index = node_index
        self._generics = ContextVar("annotation_generics", default=frozenset())

    def annotation_name(
        self,
        annotation: ast.expr,
        aliases: Mapping[str, str],
        generics: set[str],
    ) -> str:
        """Responsibilities: _recursive annotation name normalization_."""
        token = self._generics.set(frozenset(generics))
        try:
            pending: list[ast.expr] = [annotation]
            while pending:
                current = pending.pop()
                match current:
                    case ast.Name(id=name):
                        return aliases.get(name, name)
                pending.extend(reversed(self._annotation_children(current)))
            return ""
        finally:
            self._generics.reset(token)

    def resolve_constructor(
        self,
        value: ast.AST,
        class_names: set[str],
        constructor_aliases: Mapping[str, str],
    ) -> str:
        """Responsibilities: _constructor expression name resolution_."""
        match value:
            case ast.Call(func=ast.Name(id=name)) if name in class_names:
                return constructor_aliases.get(name, name)
            case _:
                return ""
