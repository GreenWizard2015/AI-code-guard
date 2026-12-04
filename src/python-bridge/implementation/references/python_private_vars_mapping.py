from __future__ import annotations

import ast
from collections.abc import Sequence
from collections.abc import Set as AbstractSet

from implementation.protocols import PythonReflectionNamesContract
from implementation.references.alias_types import CallablePythonStringValue
from implementation.rules.constants import (
    PRIVATE_ACCESS_CALLS,
    PYTHON_DICT_ATTRIBUTE,
    PYTHON_SETDEFAULT_METHOD,
)


class PythonPrivateVarsMapping:
    """Responsibilities: _mapping access classification_, _private member resolution_."""

    def _is_receiver(self, value: ast.AST) -> bool:
        """Responsibilities: _receiver identity_."""
        match value:
            case ast.Name(id=name):
                return name in {"self", "cls"}
            case _:
                return False

    def _dictionary_owner(self, value: ast.AST) -> bool:
        """Responsibilities: _dictionary owner classification_."""
        match value:
            case ast.Attribute(attr=attribute_name, value=ast.Name() as owner) if (
                attribute_name == PYTHON_DICT_ATTRIBUTE
            ):
                return not self._is_receiver(owner)
            case ast.Attribute(attr=attribute_name) if attribute_name == PYTHON_DICT_ATTRIBUTE:
                return True
            case _:
                return False

    def _vars_arguments(self, vars_expression: ast.AST) -> list[ast.expr]:
        """Responsibilities: _vars arguments_."""
        match vars_expression:
            case ast.Call() as call:
                pass
            case _:
                return []
        if self._reflection_names.resolve(call.func, PRIVATE_ACCESS_CALLS) != "vars":
            return []
        return call.args

    def _vars_method_arguments(self, function: ast.AST) -> list[ast.expr]:
        """Responsibilities: _vars method owner arguments_."""
        match function:
            case ast.Attribute(value=receiver):
                return self._vars_arguments(receiver)
            case _:
                return []

    def _supported_vars_method(self, function: ast.AST) -> bool:
        """Responsibilities: _vars method name classification_."""
        match function:
            case ast.Attribute(attr=method_name):
                return method_name in {
                    "get",
                    "pop",
                    PYTHON_SETDEFAULT_METHOD,
                    "__getitem__",
                    "__delitem__",
                }
            case _:
                return False

    def _vars_method_member(self, mapping_method_call: ast.Call) -> str:
        """Responsibilities: _vars method member extraction_."""
        function = mapping_method_call.func
        if not self._supported_vars_method(function):
            return ""
        arguments = self._vars_method_arguments(function)
        if len(arguments) != 1:
            return ""
        if len(mapping_method_call.args) == 0:
            return ""
        return self._string_value(mapping_method_call.args[0])

    def _private_access(self, access_expression: ast.AST) -> bool:
        """Responsibilities: _private mapping ownership_."""
        match access_expression:
            case ast.Subscript(value=value):
                if self._dictionary_owner(value):
                    return True
                arguments = self._vars_arguments(value)
                return self._non_receiver_argument(arguments)
            case ast.Call(func=function):
                arguments = self._vars_method_arguments(function)
                return self._non_receiver_argument(arguments)
            case _:
                return False

    def _non_receiver_argument(self, arguments: Sequence[ast.AST]) -> bool:
        """Responsibilities: _vars argument ownership classification_."""
        if len(arguments) != 1:
            return False
        return not self._is_receiver(arguments[0])

    def __init__(
        self,
        reflection_names: PythonReflectionNamesContract,
        string_value: CallablePythonStringValue,
    ) -> None:
        """Responsibilities: _initialization vars mapping state_."""
        self._reflection_names: PythonReflectionNamesContract = reflection_names
        self._string_value: CallablePythonStringValue = string_value

    def supports(self, candidate_expression: ast.AST) -> bool:
        """Responsibilities: _private mapping form detection_."""
        match candidate_expression:
            case ast.Subscript():
                return True
            case ast.Call() as call:
                return self._vars_method_member(call) != ""
            case _:
                return False

    def access(self, access_expression: ast.AST, members: AbstractSet[str]) -> bool:
        """Responsibilities: _private mapping access_."""
        match access_expression:
            case ast.Subscript(slice=member_expression) as subscript:
                member = self._string_value(member_expression)
                if member not in members:
                    return False
                return self._private_access(subscript)
            case ast.Call() as call:
                member = self._vars_method_member(call)
                if member not in members:
                    return False
                return self._private_access(call)
            case _:
                return False
