from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from implementation.ast.protocols import PythonAstNodeFactoryAdapterProtocol
    from implementation.protocols import (
        PythonProxyCallableModuleApiIndexContract,
        PythonProxyCallableScopeIndexContract,
        PythonProxyCallableSyntaxContract,
    )
    from implementation.references.protocols import PythonProxyReceiverAliasesContract


@dataclass(frozen=True)
class PythonProxyCallableAnalyzerOptions:
    """Responsibilities: _proxy analysis dependencies_."""

    syntax: PythonProxyCallableSyntaxContract
    receiver_aliases: PythonProxyReceiverAliasesContract
    node_factory: PythonAstNodeFactoryAdapterProtocol
    scope_index: PythonProxyCallableScopeIndexContract
    module_api_index: PythonProxyCallableModuleApiIndexContract
