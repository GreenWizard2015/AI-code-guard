from __future__ import annotations

from typing import TYPE_CHECKING, Protocol

if TYPE_CHECKING:
    from implementation.ast.protocols import PythonAstNodeFactoryAdapterProtocol
    from implementation.protocols import (
        PythonProxyCallableModuleApiIndexContract,
        PythonProxyCallableScopeIndexContract,
        PythonProxyCallableSyntaxContract,
    )
    from implementation.references.protocols import PythonProxyReceiverAliasesContract


class PythonProxyCallableAnalyzerOptionsContract(Protocol):
    """Responsibilities: _proxy analyzer inputs_."""

    @property
    def syntax(self) -> PythonProxyCallableSyntaxContract: ...

    @property
    def receiver_aliases(self) -> PythonProxyReceiverAliasesContract: ...

    @property
    def node_factory(self) -> PythonAstNodeFactoryAdapterProtocol: ...

    @property
    def scope_index(self) -> PythonProxyCallableScopeIndexContract: ...

    @property
    def module_api_index(self) -> PythonProxyCallableModuleApiIndexContract: ...
