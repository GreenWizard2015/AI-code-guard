from __future__ import annotations

import ast

from implementation.ast.adapter_protocols import PythonTimeAdapterProtocol
from implementation.ast.callables.constants import PYTHON_EXPLICITLY_TIMED_RULES
from implementation.ast.protocols import PythonCodingIssueTimingContract
from implementation.rules.constants import (
    PYTHON_OPERATOR_PRECEDENCE_STAGE,
)
from implementation.rules.protocols import PythonCodingIssueComponentsContract
from implementation.types import CallablePythonRuleStage, JsonObject


class PythonCodingIssueNode:
    """Responsibilities: _AST rule dispatch_, _stage duration recording_."""

    _performance_counter: PythonTimeAdapterProtocol

    def _record_rule_durations(
        self,
        issues: list[JsonObject],
        stage_name: str,
        elapsed_ms: float,
    ) -> None:
        """Responsibilities: _per-rule stage duration recording_."""
        measured_rules = set()
        for issue in issues:
            rule_id = issue.get("kind")
            if not rule_id:
                continue
            if stage_name == f"rule.{rule_id}":
                continue
            if rule_id in PYTHON_EXPLICITLY_TIMED_RULES:
                continue
            measured_rules.add(rule_id)
        for rule_id in measured_rules:
            self._timing.add_duration(f"rule.{rule_id}", elapsed_ms)

    def __init__(
        self,
        components: PythonCodingIssueComponentsContract,
        timing: PythonCodingIssueTimingContract,
        performance_counter: PythonTimeAdapterProtocol,
    ) -> None:
        """Responsibilities: _AST node state_."""
        self._components: PythonCodingIssueComponentsContract = components
        self._timing: PythonCodingIssueTimingContract = timing
        self._performance_counter = performance_counter

    def timed_stage(
        self,
        node: ast.AST,
        stage: CallablePythonRuleStage,
        stage_name: str,
    ) -> list[JsonObject]:
        """Responsibilities: _Python rule stage timing_."""
        started = self._performance_counter.perf_counter()
        issues = stage(node)
        elapsed_ms = self._performance_counter.elapsed_milliseconds(started)
        self._timing.add_duration(stage_name, elapsed_ms)
        if not issues:
            return issues
        self._record_rule_durations(issues, stage_name, elapsed_ms)
        return issues

    def timed_precedence(self, node: ast.AST) -> list[JsonObject]:
        """Responsibilities: _operator precedence timing_."""
        started = self._performance_counter.perf_counter()
        issues = self._components.precedence_issues(node)
        elapsed_ms = self._performance_counter.elapsed_milliseconds(started)
        self._timing.add_duration(PYTHON_OPERATOR_PRECEDENCE_STAGE, elapsed_ms)
        return issues
