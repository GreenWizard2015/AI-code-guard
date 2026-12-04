from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.rules.constants import PYTHON_UNION_NAME
from implementation.rules.protocols import PythonTypingAliasesContract


class PythonUnionAnnotationClassifier:
    """Responsibilities: _composite annotation flattening_, _optional type classification_."""

    def _annotation_name(self, name_expression: ast.expr) -> str:
        """Responsibilities: _annotation expression name resolution_."""
        name = self._python_typing_aliases.expression_name(name_expression)
        if name:
            return name
        match name_expression:
            case ast.Name(id=identifier):
                return identifier
            case ast.Attribute(attr=attribute):
                return attribute
            case _:
                return ""

    def _flatten_types(
        self,
        node: ast.expr,
        operation: type[ast.operator],
    ) -> list[ast.expr]:
        """Responsibilities: _binary annotation type flattening_."""
        match node:
            case ast.BinOp(left=left, op=ast.BitOr(), right=right) if operation is ast.BitOr:
                return self._flatten_types(left, operation) + self._flatten_types(right, operation)
            case ast.BinOp(left=left, op=ast.BitAnd(), right=right) if operation is ast.BitAnd:
                return self._flatten_types(left, operation) + self._flatten_types(right, operation)
            case _:
                return [node]

    def _annotation_union_types(self, union_annotation: ast.expr) -> list[ast.expr]:
        """Responsibilities: _annotation union member collection_."""
        match union_annotation:
            case ast.BinOp(op=ast.BitOr()):
                return self._flatten_types(union_annotation, ast.BitOr)
            case ast.Subscript(value=value, slice=ast.Tuple(elts=members)):
                name = self._annotation_name(value)
                if self._python_typing_aliases.matches_union(name):
                    return list(members)
                return [union_annotation]
            case ast.Subscript(value=value, slice=member):
                name = self._annotation_name(value)
                if self._python_typing_aliases.matches_union(name):
                    return [member]
                return [union_annotation]
            case _:
                return [union_annotation]

    def _annotation_intersection_types(
        self,
        intersection_annotation: ast.expr,
    ) -> list[ast.expr]:
        """Responsibilities: _annotation intersection member collection_."""
        match intersection_annotation:
            case ast.BinOp(op=ast.BitAnd()):
                return self._flatten_types(intersection_annotation, ast.BitAnd)
            case _:
                return [intersection_annotation]

    def _is_none(self, expression: ast.expr) -> bool:
        """Responsibilities: _None union member identification_."""
        match expression:
            case ast.Constant(value=None):
                return True
            case _:
                return False

    def __init__(
        self,
        node_index: PythonAstNodeIndexContract,
        python_typing_aliases: PythonTypingAliasesContract,
    ) -> None:
        """Responsibilities: _union annotation classification initialization_."""
        self._node_index: PythonAstNodeIndexContract = node_index
        self._python_typing_aliases: PythonTypingAliasesContract = python_typing_aliases

    def annotation_composite_types(
        self,
        composite_annotation: ast.expr,
    ) -> list[ast.expr]:
        """Responsibilities: _composite annotation member collection_."""
        union_values = self._annotation_union_types(composite_annotation)
        if len(union_values) > 1:
            return union_values
        return self._annotation_intersection_types(composite_annotation)

    def optional_type(self, optional_annotation: ast.AST) -> bool:
        """Responsibilities: _optional annotation types identification_."""
        match optional_annotation:
            case ast.Subscript(value=value, slice=slice_node):
                name = self._annotation_name(value)
                if self._python_typing_aliases.matches_optional(name):
                    return slice_node is not None
                if name != PYTHON_UNION_NAME:
                    return False
                match slice_node:
                    case ast.Tuple(elts=values):
                        contains_none = any(self._is_none(item) for item in values)
                        contains_value = any(not self._is_none(item) for item in values)
                        return contains_none and contains_value
                    case _:
                        return False
            case _:
                return False

    def nullish_type(self, result_annotation: ast.AST) -> bool:
        """Responsibilities: _nullish annotation types identification_."""
        match result_annotation:
            case ast.Constant(value=None):
                return True
            case ast.Name(id=name):
                return name in {"Never", "NoReturn", "undefined"}
            case _:
                return False

    def contains_union(self, annotation: ast.expr) -> bool:
        """Responsibilities: _composite annotation identification_."""
        for item in self._node_index.nodes(annotation):
            match item:
                case ast.expr() as expression:
                    if len(self.annotation_composite_types(expression)) > 1:
                        return True
        return False

    def nodes(self, annotation: ast.AST) -> list[ast.AST]:
        """Responsibilities: _annotation node traversal_."""
        return list(self._node_index.nodes(annotation))
