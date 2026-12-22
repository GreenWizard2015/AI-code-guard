from __future__ import annotations

import ast
from dataclasses import dataclass, field

from implementation.ast.protocols import PythonAstTraversalAdapterProtocol
from implementation.protocols import (
    PythonExceptionBroadnessContract,
    PythonExceptionMultiplicityContract,
)
from implementation.references.protocols import (
    PythonContainerAliasesContract,
    PythonContainerValuesContract,
    PythonExceptionAliasStateContract,
    PythonReferenceAliasesContract,
)
from implementation.rules.protocols import (
    PythonDynamicTypeRulesContract,
    PythonExceptionRulesContract,
)


@dataclass
class PythonExceptionBroadnessTraversalState:
    """Responsibilities: _exception traversal cycle state_."""

    active_node_ids: set[int] = field(default_factory=set)


@dataclass(frozen=True)
class PythonExceptionHandlerAnalysisOptions:
    """Responsibilities: _exception handler analysis inputs_."""

    handler: ast.ExceptHandler
    enclosing_statement: ast.AST
    aliases: PythonExceptionAliasStateContract
    broadness: PythonExceptionBroadnessContract
    multiplicity: PythonExceptionMultiplicityContract
    container_values: PythonContainerValuesContract


@dataclass(frozen=True)
class PythonPrimaryTypeStateOptions:
    """Responsibilities: _primary type analyzer dependencies_."""

    factory_container_aliases: PythonContainerAliasesContract
    dynamic_rules: PythonDynamicTypeRulesContract
    exception_aliases: PythonExceptionAliasStateContract
    exception_rules: PythonExceptionRulesContract
    type_factory_aliases: PythonReferenceAliasesContract
    tuple_type_aliases: PythonReferenceAliasesContract
    traversal_adapter: PythonAstTraversalAdapterProtocol
