from __future__ import annotations

import ast
from typing import TYPE_CHECKING, Protocol

from implementation.ast.adapter_protocols import PythonTimeAdapterProtocol

if TYPE_CHECKING:
    from implementation.ast.protocols import (
        PythonAstNodeFactoryAdapterProtocol,
        PythonAstSourceAdapterProtocol,
        PythonAstTraversalAdapterProtocol,
    )
    from implementation.rules.protocols import (
        PythonCodingIssueRuleContextContract,
        PythonCodingIssueSourceContextContract,
    )


class PythonAstAdapterSetContract(Protocol):
    """Responsibilities: _AST traversal adapter_, _source adapter_, _node factory adapter_."""

    @property
    def traversal(self) -> PythonAstTraversalAdapterProtocol: ...

    @property
    def source(self) -> PythonAstSourceAdapterProtocol: ...

    @property
    def node_factory(self) -> PythonAstNodeFactoryAdapterProtocol: ...


class PythonCodingIssueComponentContextContract(Protocol):
    """Responsibilities: _Python coding issue context_."""

    def source(self) -> PythonCodingIssueSourceContextContract: ...

    def rules(self) -> PythonCodingIssueRuleContextContract: ...

    def ast_adapters(self) -> PythonAstAdapterSetContract: ...

    def performance_counter(self) -> PythonTimeAdapterProtocol: ...
