from __future__ import annotations

from implementation.ast.adapter_protocols import (
    PythonAstTreeAssemblerOptionsAdapterProtocol,
)
from implementation.ast.adapter_protocols import PythonAstAdapterSetContract
from implementation.ast.protocols import (
    PythonAstCoreDependenciesContract,
    PythonAstNodeFactoryAdapterProtocol,
    PythonAstSourceAdapterProtocol,
    PythonAstTraversalAdapterProtocol,
    PythonCallableStatementsContract,
    PythonAstTreeDependenciesContract,
)
from implementation.ast.adapter_protocols import PythonTimeAdapterProtocol
from implementation.references.protocols import PythonScopedTypeAliasesContract


class PythonAstTreeAssemblerOptionsAdapter(PythonAstTreeAssemblerOptionsAdapterProtocol):
    """Responsibilities: _AST core dependency access_, _analysis adapter access_."""

    _core_dependencies: PythonAstCoreDependenciesContract
    _tree_dependencies: PythonAstTreeDependenciesContract
    _ast_adapters: PythonAstAdapterSetContract

    def __init__(
        self,
        core_dependencies: PythonAstCoreDependenciesContract,
        tree_dependencies: PythonAstTreeDependenciesContract,
        ast_adapters: PythonAstAdapterSetContract,
    ) -> None:
        """Responsibilities: _assembler options boundary_."""
        self._core_dependencies = core_dependencies
        self._tree_dependencies = tree_dependencies
        self._ast_adapters = ast_adapters

    def core_dependencies(self) -> PythonAstCoreDependenciesContract:
        """Responsibilities: _AST core dependency access_."""
        return self._core_dependencies

    def type_aliases(self) -> PythonScopedTypeAliasesContract:
        """Responsibilities: _type alias access_."""
        return self._tree_dependencies.type_aliases()

    def callable_statements(self) -> PythonCallableStatementsContract:
        """Responsibilities: _callable statement access_."""
        return self._tree_dependencies.callable_statements()

    def node_factory(self) -> PythonAstNodeFactoryAdapterProtocol:
        """Responsibilities: _AST node factory access_."""
        return self._ast_adapters.node_factory

    def source_adapter(self) -> PythonAstSourceAdapterProtocol:
        """Responsibilities: _source adapter access_."""
        return self._tree_dependencies.source_adapter()

    def performance_counter(self) -> PythonTimeAdapterProtocol:
        """Responsibilities: _performance counter access_."""
        return self._ast_adapters.time

    def traversal(self) -> PythonAstTraversalAdapterProtocol:
        """Responsibilities: _AST traversal access_."""
        return self._ast_adapters.traversal
