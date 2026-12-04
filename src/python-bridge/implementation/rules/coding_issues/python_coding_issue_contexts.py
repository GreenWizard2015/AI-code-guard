from __future__ import annotations

import ast
from dataclasses import dataclass

from implementation.ast.protocols import PythonAstNodeIndexContract, PythonSourceSegmentsContract
from implementation.rules.protocols import (
    PythonCodingIssueAliasesContract,
    PythonExpressionBoundaryContract,
    PythonTerminalBranchContract,
)


@dataclass(frozen=True)
class PythonCodingIssueSourceContext:
    """Responsibilities: _source snapshot values_."""

    tree: ast.AST
    node_index: PythonAstNodeIndexContract
    source_text: str
    source_segments: PythonSourceSegmentsContract


@dataclass(frozen=True)
class PythonCodingIssueRuleContext:
    """Responsibilities: _rule collaborator values_."""

    expression_boundary: PythonExpressionBoundaryContract
    aliases: PythonCodingIssueAliasesContract
    terminal_branches: PythonTerminalBranchContract
