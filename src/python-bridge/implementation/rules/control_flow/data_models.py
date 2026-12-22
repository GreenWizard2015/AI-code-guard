from __future__ import annotations

import ast
from dataclasses import dataclass
from typing import TYPE_CHECKING

from implementation.ast.protocols import PythonAstNodeIndexContract, PythonSourceSegmentsContract
from implementation.references.decorator_protocols import PythonPropertyDecoratorContract
from implementation.references.protocols import PythonContainerKeysContract
from implementation.rules.protocols import PythonTerminalBranchContract
from implementation.rules.protocols import PythonMethodRecordContract, PythonTemporalFieldStateContract
from implementation.rules.types import PythonTemporalReaderIndex

if TYPE_CHECKING:
    from implementation.ast.protocols import PythonSubtestAliasesContract
    from implementation.rules.control_flow.types import PythonTestIssueStagesContract


@dataclass(frozen=True)
class PythonCodingIssueStagesOptions:
    """Responsibilities: _coding issue stage dependencies_."""

    container_keys: PythonContainerKeysContract
    python_decorator_rules: PythonPropertyDecoratorContract
    subtest_aliases: PythonSubtestAliasesContract
    node_index: PythonAstNodeIndexContract
    test_stages: PythonTestIssueStagesContract


@dataclass(frozen=True)
class PythonControlFlowOptions:
    """Responsibilities: _branch state_, _terminal rules_."""

    tree: ast.AST
    source_lines: list[str]
    assignment_values: set[int]
    node_index: PythonAstNodeIndexContract
    terminal_branches: PythonTerminalBranchContract
    source_metrics: PythonSourceSegmentsContract


@dataclass(frozen=True)
class OperatorAppendOptions:
    """Responsibilities: _operator family_, _parenthesized root boundary_."""

    boolean_group: bool
    root_parenthesized: bool


@dataclass
class ClassMethodRecords:
    """Responsibilities: _class method records_, _class field state_."""

    methods: list[PythonMethodRecordContract]
    field_state: PythonTemporalFieldStateContract


@dataclass
class PythonTemporalFieldState:
    """Responsibilities: _class field initialization_, _field reader index_."""

    initialized_fields: set[str]
    readers: PythonTemporalReaderIndex
