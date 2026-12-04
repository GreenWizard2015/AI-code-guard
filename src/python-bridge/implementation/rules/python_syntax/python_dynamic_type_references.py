from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.references.aliases.python_container_lookup import PythonContainerLookup
from implementation.references.protocols import (
    PythonContainerAliasesContract,
    PythonContainerKeysContract,
    PythonContainerLookupContract,
    PythonContainerValuesContract,
)
from implementation.rules.constants import PYTHON_BUILTINS_MODULE


class PythonDynamicTypeReferences:
    """Responsibilities: _dynamic type names_, _factory identities_."""

    def _resolved_call_function(
        self,
        factory_call: ast.Call,
    ) -> PythonContainerLookupContract:
        """Responsibilities: _dynamic factory function expression_."""
        function: ast.AST = factory_call.func
        match function:
            case ast.Subscript():
                resolved = self._lookup_values.container_value(function)
                if not resolved.found():
                    return PythonContainerLookup(found_value=False, expression=function)
                function = resolved.expression_node()
        match function:
            case ast.Attribute():
                resolved = self._lookup_values.attribute_value(function)
                if resolved.found():
                    function = resolved.expression_node()
        return PythonContainerLookup(found_value=True, expression=function)

    def _attribute_call_name(self, function: ast.Attribute) -> str:
        """Responsibilities: _module dynamic factory name_."""
        target = function.value
        match target:
            case ast.Name(id=name) if name in self._module_names:
                return function.attr
            case _:
                return ""

    def _getattr_reference_name(self, getattr_call: ast.Call) -> str:
        """Responsibilities: _getattr reference name_."""
        if len(getattr_call.args) < 2:
            return ""
        match getattr_call.func:
            case ast.Name(id="getattr"):
                pass
            case _:
                return ""
        target = getattr_call.args[0]
        match target:
            case ast.Name(id=name) if name in self._module_names:
                return self._container_keys.static_key(getattr_call.args[1])
            case _:
                return ""

    def _module_type_reference(self, value: ast.Attribute) -> str:
        """Responsibilities: _module type reference_."""
        match value.value:
            case ast.Name(id=name) if name in self._module_names:
                return "type"
            case _:
                return ""

    def _reference_value(self, dynamic_reference: ast.AST) -> str:
        """Responsibilities: _dynamic type reference mapping_."""
        match dynamic_reference:
            case ast.Call():
                if self._getattr_reference_name(dynamic_reference) == "type":
                    return "type"
                return ""
            case ast.Name(id=name):
                if name in self._type_names:
                    return "type"
                return ""
            case ast.Attribute(attr="type"):
                return self._module_type_reference(dynamic_reference)
            case _:
                return ""

    def _type_call_count(self, type_factory_call: ast.Call) -> int:
        """Responsibilities: _dynamic type-call argument count_."""
        count = 0
        for argument in type_factory_call.args:
            match argument:
                case ast.Starred(value=ast.List(elts=elements)) | ast.Starred(
                    value=ast.Tuple(elts=elements),
                ):
                    count += len(elements)
                case ast.Starred():
                    return 0
                case _:
                    count += 1
        return count

    def __init__(
        self,
        type_names: set[str],
        module_names: set[str],
        container_aliases: PythonContainerAliasesContract,
    ) -> None:
        """Responsibilities: _dynamic type reference state_."""
        self._type_names: set[str] = type_names
        self._module_names: set[str] = module_names
        self._lookup_values: PythonContainerValuesContract = container_aliases.container_values()
        self._container_keys: PythonContainerKeysContract = container_aliases.container_keys()
        self._node_index: PythonAstNodeIndexContract = container_aliases.state().scope().node_index()

    def call_name(self, factory_invocation: ast.Call) -> str:
        """Responsibilities: _dynamic factory name_."""
        resolved = self._resolved_call_function(factory_invocation)
        if not resolved.found():
            return ""
        function = resolved.expression_node()
        match function:
            case ast.Call():
                if self._getattr_reference_name(function) == "type":
                    return "type"
                return ""
            case ast.Name(id=name):
                return name
            case ast.Attribute():
                return self._attribute_call_name(function)
            case _:
                return ""

    def reference_name(self, type_reference_expression: ast.AST) -> str:
        """Responsibilities: _dynamic type reference_."""
        match type_reference_expression:
            case ast.Subscript():
                resolved = self._lookup_values.container_value(type_reference_expression)
                if resolved.found():
                    return self.reference_name(resolved.expression_node())
                return ""
            case _:
                return self._reference_value(type_reference_expression)

    def module_reference(self, module_expression: ast.AST) -> str:
        """Responsibilities: _dynamic module reference_."""
        match module_expression:
            case ast.Name(id=name) if name in self._module_names:
                return PYTHON_BUILTINS_MODULE
        return ""

    def type_call_present(self, expression_tree: ast.AST) -> bool:
        """Responsibilities: _dynamic type-call presence_."""
        match expression_tree:
            case ast.Call():
                if self._type_call_count(expression_tree) == 3:
                    if self.call_name(expression_tree) in self._type_names:
                        return True
        return any(self.type_call_present(child) for child in self._node_index.children(expression_tree))
