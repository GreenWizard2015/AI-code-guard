from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.references.protocols import (
    PythonContainerValuesContract,
    PythonReferenceAliasesContract,
)

PythonExceptionFactoryReturns = list[ast.AST]


class PythonExceptionMultiplicity:
    """Responsibilities: _exception sequence detection_, _multiplicity alias tracking_."""

    _node_index: PythonAstNodeIndexContract

    def _tuple_many(self, source: ast.AST) -> bool:
        """Responsibilities: _tuple exception values_."""
        match source:
            case ast.Tuple(elts=items):
                pass
            case _:
                return False
        values: list[ast.AST] = []
        for item in items:
            match item:
                case ast.Starred(value=value):
                    values.extend(self._container_values.container_values(value))
                case _:
                    values.append(item)
        return len(values) > 1

    def _subscript_matches(self, source: ast.Subscript) -> bool:
        """Responsibilities: _sliced exception source_."""
        resolved = self._container_values.container_value(source)
        if not resolved.found():
            return False
        values = self._container_values.container_values(resolved.expression_node())
        return len(values) > 1

    def _function_call_matches(self, source: ast.Call) -> bool:
        """Responsibilities: _exception tuple factory calls_."""
        if len(self._container_values.container_values(source)) > 1:
            return True
        match source.func:
            case ast.Name(id=name):
                function_name = name
            case ast.Attribute(attr=name):
                function_name = name
            case _:
                return False
        return any(self._tuple_many(value) for value in self._function_returns.get(function_name, []))

    def _return_expressions(
        self,
        function_node: ast.AST,
    ) -> PythonExceptionFactoryReturns:
        """Responsibilities: _exception return collection_."""
        return_values: PythonExceptionFactoryReturns = []
        for child in self._node_index.nodes(function_node):
            match child:
                case ast.Return(value=value) if value is not None:
                    return_values.append(value)
        return return_values

    def __init__(
        self,
        container_values: PythonContainerValuesContract,
        assignment_aliases: PythonReferenceAliasesContract,
        multiple_names: set[str],
        node_index: PythonAstNodeIndexContract,
    ) -> None:
        """Responsibilities: _exception multiplicity setup_."""
        self._container_values: PythonContainerValuesContract = container_values
        self._assignment_aliases: PythonReferenceAliasesContract = assignment_aliases
        self._multiple_names: set[str] = set(multiple_names)
        self._function_returns: dict[str, PythonExceptionFactoryReturns] = {}
        self._node_index: PythonAstNodeIndexContract = node_index

    def matches(self, source: ast.AST) -> bool:
        """Responsibilities: _multiple exception source_."""
        match source:
            case ast.Subscript():
                return self._subscript_matches(source)
            case ast.Tuple():
                return self._tuple_many(source)
            case ast.Call():
                return self._function_call_matches(source)
            case ast.Name(id=name):
                return name in self._multiple_names
            case _:
                return False

    def configure_functions(self, tree: ast.AST) -> None:
        """Responsibilities: _exception factory indexing_."""
        self._function_returns.clear()
        for node in self._node_index.nodes(tree):
            match node:
                case ast.FunctionDef(name=name) | ast.AsyncFunctionDef(name=name):
                    returns = self._return_expressions(node)
                case _:
                    continue
            if returns:
                self._function_returns[name] = returns

    def configure(self, targets: list[ast.AST], value: ast.AST) -> None:
        """Responsibilities: _exception sequence alias configuration_."""
        target_values: dict[str, ast.AST] = {}
        for target in targets:
            target_values.update(
                self._assignment_aliases.target_values(
                    target,
                    value,
                    references_only=False,
                ),
            )
        for target_name, source in target_values.items():
            self._multiple_names.discard(target_name)
            if self.matches(source):
                self._multiple_names.add(target_name)

    def names(self) -> set[str]:
        """Responsibilities: _multiple exception names_."""
        return set(self._multiple_names)

    def restore_names(self, names: set[str]) -> None:
        """Responsibilities: _exception name state restoration_."""
        self._multiple_names.clear()
        self._multiple_names.update(names)

    def aliases(self) -> PythonReferenceAliasesContract:
        """Responsibilities: _exception assignment aliases_."""
        return self._assignment_aliases
