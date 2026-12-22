from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeFactoryAdapterProtocol
from implementation.rules.constants import (
    PYTHON_OPTIONAL_NAME,
    PYTHON_UNION_NAME,
    PYTHON_UNNECESSARY_UNDEFINED_CHECK_RULE,
)
from implementation.rules.protocols import PythonUndefinedCheckStateContract
from implementation.types import JsonObject, PythonClassFieldMap


class PythonUnnecessaryUndefinedCheck:
    """Responsibilities: _optional annotation analysis_, _redundant check collection_."""

    _node_factory: PythonAstNodeFactoryAdapterProtocol

    def _annotation_none(self, annotation: ast.expr) -> bool:
        """Responsibilities: _classification annotation explicitly allows_."""
        match annotation:
            case ast.Constant():
                return annotation.value is None
            case ast.Name():
                return annotation.id in {"Any", "None", PYTHON_OPTIONAL_NAME}
            case ast.BinOp():
                return self._union_annotation_none(annotation)
            case ast.Subscript():
                return self._subscript_annotation_none(annotation)
            case _:
                return False

    def _union_annotation_none(self, annotation: ast.BinOp) -> bool:
        """Responsibilities: _classification union annotation includes_."""
        match annotation.op:
            case ast.BitOr():
                if self._annotation_none(annotation.left):
                    return True
                return self._annotation_none(annotation.right)
            case _:
                return False

    def _subscript_annotation_none(self, annotation: ast.Subscript) -> bool:
        """Responsibilities: _classification generic annotation includes_."""
        match annotation.value:
            case ast.Name():
                pass
            case _:
                return False
        if annotation.value.id not in {PYTHON_OPTIONAL_NAME, PYTHON_UNION_NAME}:
            return False
        values: list[ast.expr] = [annotation.slice]
        match annotation.slice:
            case ast.Tuple():
                values = annotation.slice.elts
        return any(self._annotation_none(value) for value in values)

    def _attribute_path(self, attribute: ast.Attribute) -> list[str]:
        """Responsibilities: _attribute ownership path_."""
        path: list[str] = []
        current: ast.AST = attribute
        while True:
            match current:
                case ast.Attribute():
                    path.append(current.attr)
                    current = current.value
                case _:
                    break
        match current:
            case ast.Name():
                path.append(current.id)
            case _:
                return []
        path.reverse()
        return path

    def _field_annotation(
        self,
        attribute: ast.Attribute,
        bindings: dict[str, ast.expr],
        fields: PythonClassFieldMap,
    ) -> ast.expr:
        """Responsibilities: _resolution annotation field referenced_."""
        path = self._attribute_path(attribute)
        if not path:
            return self._node_factory.none_constant()
        annotation = bindings.get(path[0], self._node_factory.none_constant())
        for field_name in path[1:]:
            annotation = self._nested_field_annotation(annotation, field_name, fields)
        return annotation

    def _nested_field_annotation(
        self,
        annotation: ast.expr,
        field_name: str,
        fields: PythonClassFieldMap,
    ) -> ast.expr:
        """Responsibilities: _nested annotation field resolution_."""
        match annotation:
            case ast.Name():
                pass
            case _:
                return self._node_factory.none_constant()
        field = fields.get(annotation.id, {}).get(field_name)
        if field is None:
            return self._node_factory.none_constant()
        return field

    def _none_comparator(self, comparator: ast.expr) -> bool:
        """Responsibilities: _None comparison value_."""
        match comparator:
            case ast.Constant():
                return comparator.value is None
            case _:
                return False

    def _none_comparison_operator(self, operator: ast.cmpop) -> bool:
        """Responsibilities: _None comparison operator_."""
        match operator:
            case ast.Is() | ast.IsNot() | ast.Eq() | ast.NotEq():
                return True
            case _:
                return False

    def _is_none_comparison(self, comparison: ast.Compare) -> bool:
        """Responsibilities: _classification comparison against None_."""
        if len(comparison.ops) != 1:
            return False
        if len(comparison.comparators) != 1:
            return False
        match comparison.left:
            case ast.Attribute():
                pass
            case _:
                return False
        if not self._none_comparator(comparison.comparators[0]):
            return False
        return self._none_comparison_operator(comparison.ops[0])

    def __init__(
        self,
        tree: ast.Module,
        state: PythonUndefinedCheckStateContract,
        node_factory: PythonAstNodeFactoryAdapterProtocol,
    ) -> None:
        """Responsibilities: _initialization module tree caching_."""
        self._tree: ast.Module = tree
        self._state: PythonUndefinedCheckStateContract = state
        self._node_factory = node_factory

    def detected(self, candidate: ast.Compare) -> bool:
        """Responsibilities: _reporting comparison unnecessary undefined_."""
        if not self._is_none_comparison(candidate):
            return False
        match candidate.left:
            case ast.Attribute():
                annotation = self._field_annotation(
                    candidate.left,
                    self._state.bindings(),
                    self._state.fields(),
                )
            case _:
                return False
        return not self._annotation_none(annotation)

    def collect_checks(self, node: ast.AST) -> list[JsonObject]:
        """Responsibilities: _collection unnecessary undefined-check diagnostics_."""
        match node:
            case ast.Compare():
                if self.detected(node):
                    return [{"line": node.lineno - 1, "kind": PYTHON_UNNECESSARY_UNDEFINED_CHECK_RULE}]
            case _:
                return []
        return []
