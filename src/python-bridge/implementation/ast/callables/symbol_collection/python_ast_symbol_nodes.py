from __future__ import annotations

import ast

from implementation.ast.callables.symbol_collection.python_function_symbol import (
    PythonFunctionSymbol,
)
from implementation.ast.callables.symbol_collection.python_stored_symbol import (
    PythonStoredSymbol,
)
from implementation.ast.protocols import (
    PythonAstNodeIndexContract,
    PythonAstSymbolNodesOptionsContract,
    PythonCallableArgumentsContract,
    PythonTypeDeclarationCollectorContract,
)
from implementation.rules.constants import PYTHON_VARIABLE_KIND
from implementation.types import JsonObject
from protocols import PythonModuleInstanceCollectorContract


class PythonAstSymbolNodes:
    """Responsibilities: _symbol classification_, _symbol declaration normalization_."""

    def _function_record(self, node: ast.AST) -> list[JsonObject]:
        """Responsibilities: _callable symbol recording_."""
        match node:
            case ast.FunctionDef() | ast.AsyncFunctionDef():
                pass
            case _:
                return []
        function_symbol = PythonFunctionSymbol(
            node,
            self._tree,
            self._node_index,
            self._callable_arguments,
        )
        return [function_symbol.record()]

    def _stored_records(self, node: ast.Name) -> list[JsonObject]:
        """Responsibilities: _assignment target record construction_."""
        stored_symbol = PythonStoredSymbol(
            node,
            self._options,
        )
        return stored_symbol.records()

    def _named_symbol(self, node: ast.AST) -> list[JsonObject]:
        """Responsibilities: _named symbol collection_."""
        match node:
            case (ast.FunctionDef() | ast.AsyncFunctionDef()) as function_node:
                return self._function_record(function_node)
            case ast.arg(arg=name, lineno=line):
                return [
                    {
                        "name": name,
                        "line": line - 1,
                        "kind": PYTHON_VARIABLE_KIND,
                    },
                ]
            case ast.Name(ctx=ast.Store()):
                return self._stored_records(node)
            case _:
                return []

    def __init__(self, options: PythonAstSymbolNodesOptionsContract) -> None:
        """Responsibilities: _Python symbol analysis initialization_."""
        self._options: PythonAstSymbolNodesOptionsContract = options
        self._tree: ast.Module = options.tree
        self._node_index: PythonAstNodeIndexContract = options.node_index
        self._callable_arguments: PythonCallableArgumentsContract = options.callable_arguments
        self._type_collector: PythonTypeDeclarationCollectorContract = options.type_collector
        self._instance_collector: PythonModuleInstanceCollectorContract = options.instance_collector

    def named_symbols(self) -> list[JsonObject]:
        """Responsibilities: _named symbols exposure collection_."""
        symbols: list[JsonObject] = []
        for node in self._node_index.nodes(self._tree):
            symbols.extend(self._named_symbol(node))
        return symbols

    def type_declarations(self) -> list[JsonObject]:
        """Responsibilities: _type declarations exposure collection_."""
        nodes = self._node_index.nodes(self._tree)
        return self._type_collector.declarations(nodes)

    def module_instances(self) -> list[JsonObject]:
        """Responsibilities: _module instances exposure collection_."""
        instances = self._instance_collector.collect()
        return [instance for instance in instances if "line" in instance]
