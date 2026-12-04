from __future__ import annotations

from implementation.ast.callables.callable_statements import CallableStatements
from implementation.rules.control_flow.python_control_flow_issues import (
    PythonControlFlowIssues,
)
from implementation.rules.control_flow.python_operator_precedence import (
    PythonOperatorPrecedence,
)
from implementation.rules.control_flow.types import PythonControlFlowOptions
from implementation.rules.protocols import (
    PythonCodingIssueComponentContextContract,
    PythonControlFlowIssuesContract,
    PythonOperatorPrecedenceContract,
)


class PythonCodingIssueFlowState:
    """Responsibilities: _control-flow analysis_, _operator precedence analysis_."""

    _control_flow: PythonControlFlowIssuesContract
    _precedence: PythonOperatorPrecedenceContract

    def __init__(self, context: PythonCodingIssueComponentContextContract) -> None:
        """Responsibilities: _flow state initialization_."""
        source_context = context.source()
        rule_context = context.rules()
        statements = CallableStatements(source_context.node_index)
        self._control_flow: PythonControlFlowIssuesContract = PythonControlFlowIssues(
            PythonControlFlowOptions(
                source_context.tree,
                source_context.source_text.splitlines(),
                statements.assignment_value_ids(source_context.tree),
                source_context.node_index,
                rule_context.terminal_branches,
                source_context.source_segments,
            ),
        )
        self._precedence: PythonOperatorPrecedenceContract = PythonOperatorPrecedence(
            source_context.tree,
            source_context.node_index,
            rule_context.expression_boundary,
        )

    def control_flow(self) -> PythonControlFlowIssuesContract:
        """Responsibilities: _control-flow access_."""
        return self._control_flow

    def precedence(self) -> PythonOperatorPrecedenceContract:
        """Responsibilities: _precedence access_."""
        return self._precedence
