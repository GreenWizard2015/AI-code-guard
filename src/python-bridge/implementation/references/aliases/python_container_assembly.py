from __future__ import annotations

import ast

from implementation.references.protocols import (
    PythonContainerAliasesContract,
    PythonContainerKeysContract,
    PythonContainerValuesContract,
)


class PythonContainerAssembly:
    """Responsibilities: _container analyzer composition_, _container collection access_."""

    _aliases: PythonContainerAliasesContract
    _values: PythonContainerValuesContract
    _keys: PythonContainerKeysContract
    _observed_nodes: set[ast.AST]

    def __init__(
        self,
        aliases: PythonContainerAliasesContract,
        values: PythonContainerValuesContract,
        keys: PythonContainerKeysContract,
    ) -> None:
        """Responsibilities: _container analysis dependencies_."""
        self._aliases = aliases
        self._values = values
        self._keys = keys
        self._observed_nodes = set()

    def container_aliases(self) -> PythonContainerAliasesContract:
        """Responsibilities: _container alias access_."""
        return self._aliases

    def container_values(self) -> PythonContainerValuesContract:
        """Responsibilities: _container value access_."""
        return self._values

    def container_keys(self) -> PythonContainerKeysContract:
        """Responsibilities: _container key access_."""
        return self._keys

    def clear(self) -> None:
        """Responsibilities: _container alias reset_."""
        self._aliases.clear()
        self._observed_nodes.clear()

    def observe(self, node: ast.AST) -> None:
        """Responsibilities: _container alias observations_."""
        if node in self._observed_nodes:
            return
        self._aliases.observe(node)
        self._observed_nodes.add(node)
