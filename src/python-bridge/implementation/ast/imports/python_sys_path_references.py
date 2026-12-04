from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.ast.sys_path_protocols import (
    PythonSysPathImportAliasesContract,
    PythonSysPathStateContract,
)
from implementation.references.protocols import PythonContainerValuesContract
from implementation.rules.constants import PYTHON_DICT_ATTRIBUTE


class PythonSysPathReferences:
    """Responsibilities: _path entries_, _mutation sites_."""

    def _path_attribute_target(self, target: ast.Attribute) -> bool:
        """Responsibilities: _sys.path attribute target_."""
        match target.value:
            case ast.Name(id=name):
                if target.attr != "path":
                    return False
                return self._import_aliases.system_name(name)
            case _:
                return False

    def _path_subscript_target(self, target: ast.Subscript) -> bool:
        """Responsibilities: _sys.path subscript target_."""
        match target.value:
            case ast.Name(id=name):
                return self._import_aliases.path_name(name)
            case ast.Attribute(attr="path", value=ast.Name(id=name)):
                return self._import_aliases.system_name(name)
            case _:
                return False

    def _path_reference(self, value: ast.AST) -> bool:
        """Responsibilities: _sys.path reference resolution_."""
        match value:
            case ast.Name(id=name):
                return self._import_aliases.path_name(name)
            case ast.Attribute():
                return self._aliases.path_target(value)
            case ast.Call():
                return self._path_call_reference(value)
            case ast.Subscript():
                return self._path_subscript_reference(value)
            case _:
                return False

    def _path_call_reference(self, value: ast.Call) -> bool:
        """Responsibilities: _getattr path reference_."""
        match value:
            case ast.Call(
                func=ast.Name(id="getattr"),
                args=[ast.Name(id=system_name), key, *_],
            ):
                if not self._import_aliases.system_name(system_name):
                    return False
                return self._aliases.container_keys().static_key(key) == "path"
            case _:
                return False

    def _path_subscript_reference(self, value: ast.Subscript) -> bool:
        """Responsibilities: _subscript path reference_."""
        resolved = self._container_values.container_value(value)
        if resolved.found():
            return self._path_reference(resolved.expression_node())
        match value.value:
            case ast.Attribute(
                attr=attribute,
                value=ast.Name(id=system_name),
            ) if (
                attribute == PYTHON_DICT_ATTRIBUTE
            ):
                if not self._import_aliases.system_name(system_name):
                    return self._path_subscript_target(value)
                return self._aliases.container_keys().static_key(value.slice) == "path"
            case _:
                return self._path_subscript_target(value)

    def _path_mutator_call(self, function: ast.AST, mutation_call: ast.Call) -> bool:
        """Responsibilities: _path mutator_."""
        match function:
            case ast.Name(id=name):
                return self._aliases.path_mutator_name(name)
            case ast.Attribute(attr=method_name, value=target):
                if not self._aliases.path_mutating(method_name):
                    return False
                if self._path_reference(target):
                    return True
                return self._path_mutator_argument(mutation_call, target)
            case _:
                return False

    def _path_mutator_argument(self, mutation_call: ast.Call, target: ast.expr) -> bool:
        """Responsibilities: _path mutator argument_."""
        match target:
            case ast.Name(id=parameter) if self._path_argument(mutation_call, parameter):
                return True
            case _:
                pass
        if not mutation_call.args:
            return False
        return self._path_reference(mutation_call.args[0])

    def _enclosing_callable(self, mutation: ast.Call) -> ast.FunctionDef | ast.AsyncFunctionDef | None:
        """Responsibilities: _mutation callable scope_."""
        parents = self._node_index.parents(mutation)
        current: ast.AST = mutation
        while parents:
            parent = parents[-1]
            match parent:
                case ast.FunctionDef() | ast.AsyncFunctionDef():
                    return parent
            current = parent
            parents = self._node_index.parents(current)
        return None

    def _path_call_sites(self, scope_name: str, position: int) -> bool:
        """Responsibilities: _sys.path call-site matching_."""
        if self._tree is None:
            return False
        for call in self._node_index.nodes(self._tree):
            match call:
                case ast.Call(func=ast.Name(id=call_name), args=arguments) if call_name == scope_name:
                    if position >= len(arguments):
                        continue
                    if self._path_reference(arguments[position]):
                        return True
        return False

    def _path_argument(self, mutation: ast.Call, parameter: str) -> bool:
        """Responsibilities: _path argument propagation_."""
        scope = self._enclosing_callable(mutation)
        if scope is None:
            return False
        match scope:
            case ast.FunctionDef(name=name, args=arguments) | ast.AsyncFunctionDef(name=name, args=arguments):
                parameters = [*arguments.posonlyargs, *arguments.args]
                position = next((index for index, item in enumerate(parameters) if item.arg == parameter), -1)
                if position < 0:
                    return False
                return self._path_call_sites(name, position)

    def __init__(
        self,
        aliases: PythonSysPathStateContract,
        import_aliases: PythonSysPathImportAliasesContract,
        container_values: PythonContainerValuesContract,
        node_index: PythonAstNodeIndexContract,
    ) -> None:
        """Responsibilities: _sys.path reference setup_."""
        self._aliases: PythonSysPathStateContract = aliases
        self._import_aliases: PythonSysPathImportAliasesContract = import_aliases
        self._container_values: PythonContainerValuesContract = container_values
        self._node_index: PythonAstNodeIndexContract = node_index
        self._tree: ast.AST | None = None

    def configure(self, tree: ast.AST) -> None:
        """Responsibilities: _sys.path call-site analysis setup_."""
        self._node_index.nodes(tree)
        self._tree = tree

    def path_alias_assignment(self, node: ast.AST) -> bool:
        """Responsibilities: _path alias assignment_."""
        match node:
            case ast.Assign(value=value):
                return self._path_reference(value)
            case _:
                return False

    def path_call(self, node: ast.Call) -> bool:
        """Responsibilities: _sys.path mutation_."""
        function: ast.AST = node.func
        match function:
            case ast.Subscript():
                resolved = self._container_values.container_value(function)
                if not resolved.found():
                    return False
                function = resolved.expression_node()
        return self._path_mutator_call(function, node)
