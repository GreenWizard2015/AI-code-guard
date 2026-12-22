from __future__ import annotations

import ast
from dataclasses import dataclass
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from implementation.ast.protocols import PythonAstNodeIndexContract, PythonAstSourceAdapterProtocol
    from implementation.rules.protocols import PythonNameBindingIndexContract
    from implementation.ast.protocols import PythonTestOrderDependencyContract
    from implementation.rules.type_rule_protocols import PythonUnboundedTypeRulesContract
    from implementation.types import PythonAstParentIndex


@dataclass(frozen=True)
class PythonConstructorCallScopeOptions:
    """Responsibilities: _constructor scope analysis dependencies_."""

    tree: ast.Module
    node_index: PythonAstNodeIndexContract
    binding_index: PythonNameBindingIndexContract
    parents: PythonAstParentIndex
    source_adapter: PythonAstSourceAdapterProtocol


@dataclass(frozen=True)
class PythonGlobalCodingIssueOptions:
    """Responsibilities: _global issue dependency configuration_."""

    binding_index: PythonNameBindingIndexContract
    test_order_dependency: PythonTestOrderDependencyContract
    unbounded_type_rules: PythonUnboundedTypeRulesContract
    phase_timings: dict[str, float]


