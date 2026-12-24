from __future__ import annotations

import ast
from typing import TYPE_CHECKING, Protocol

if TYPE_CHECKING:
    from implementation.ast.protocols import PythonAstNodeFactoryAdapterProtocol
    from implementation.protocols import (
        PythonProxyCallableModuleApiIndexContract,
        PythonProxyCallableScopeIndexContract,
        PythonProxyCallableSyntaxContract,
    )


class PythonProxyCallableAnalyzerOptionsContract(Protocol):
    """Responsibilities: _proxy analyzer inputs_."""

    @property
    def syntax(self) -> PythonProxyCallableSyntaxContract: ...

    @property
    def receiver_aliases(self) -> PythonProxyReceiverValidatorContract: ...

    @property
    def node_factory(self) -> PythonAstNodeFactoryAdapterProtocol: ...

    @property
    def scope_index(self) -> PythonProxyCallableScopeIndexContract: ...

    @property
    def module_api_index(self) -> PythonProxyCallableModuleApiIndexContract: ...


class PythonProxyReceiverValidatorContract(Protocol):
    """Responsibilities: _proxy receiver validation_."""

    def lambda_receiver(self, node: ast.AST) -> bool: ...

    def valid(self, receiver_expression: ast.AST, name: str) -> bool: ...
