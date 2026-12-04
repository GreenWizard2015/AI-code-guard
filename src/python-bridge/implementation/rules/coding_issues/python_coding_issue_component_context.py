from __future__ import annotations

from implementation.rules.coding_issues.python_coding_issue_contexts import (
    PythonCodingIssueRuleContext,
    PythonCodingIssueSourceContext,
)
from implementation.rules.control_flow.python_expression_boundary import PythonExpressionBoundary
from implementation.rules.protocols import (
    PythonCodingIssueComponentContextContract,
    PythonCodingIssueOptionsContract,
    PythonCodingIssueRuleContextContract,
    PythonCodingIssueSourceContextContract,
)


class PythonCodingIssueComponentContext(PythonCodingIssueComponentContextContract):
    """Responsibilities: _source snapshot ownership_, _rule context ownership_."""

    _source: PythonCodingIssueSourceContextContract
    _rules: PythonCodingIssueRuleContextContract

    def __init__(self, options: PythonCodingIssueOptionsContract) -> None:
        """Responsibilities: _component context initialization_."""
        source = options.source
        source_context = PythonCodingIssueSourceContext(
            source.tree,
            source.node_index,
            source.source,
            source.source_segments,
        )
        rule_context = PythonCodingIssueRuleContext(
            PythonExpressionBoundary(source.source_segments),
            options.aliases,
            options.rules.terminal_branches,
        )
        self._source = source_context
        self._rules = rule_context

    def source(self) -> PythonCodingIssueSourceContextContract:
        """Responsibilities: _source snapshot access_."""
        return self._source

    def rules(self) -> PythonCodingIssueRuleContextContract:
        """Responsibilities: _rule collaborator access_."""
        return self._rules
