from __future__ import annotations

from typing import TYPE_CHECKING, Protocol

if TYPE_CHECKING:
    import ast
    from implementation.ast.protocols import PythonAstNodeIndexContract, PythonAstSourceAdapterProtocol
    from implementation.rules.protocols import PythonNameBindingIndexContract
    from implementation.types import PythonAstParentIndex
    from implementation.ast.protocols import PythonTestOrderDependencyContract
    from implementation.rules.type_rule_protocols import PythonUnboundedTypeRulesContract


class PythonConstructorCallScopeOptionsContract(Protocol):
    """Responsibilities: _constructor scope inputs_."""

    @property
    def tree(self) -> ast.Module: ...

    @property
    def node_index(self) -> PythonAstNodeIndexContract: ...

    @property
    def binding_index(self) -> PythonNameBindingIndexContract: ...

    @property
    def parents(self) -> PythonAstParentIndex: ...

    @property
    def source_adapter(self) -> PythonAstSourceAdapterProtocol: ...


class PythonGlobalCodingIssueOptionsContract(Protocol):
    """Responsibilities: _global issue dependency configuration_."""

    @property
    def binding_index(self) -> PythonNameBindingIndexContract: ...

    @property
    def test_order_dependency(self) -> PythonTestOrderDependencyContract: ...

    @property
    def unbounded_type_rules(self) -> PythonUnboundedTypeRulesContract: ...

    @property
    def phase_timings(self) -> dict[str, float]: ...
