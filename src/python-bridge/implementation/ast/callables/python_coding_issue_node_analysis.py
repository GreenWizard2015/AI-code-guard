from __future__ import annotations

import ast

from implementation.ast.adapter_protocols import PythonTimeAdapterProtocol
from coding_issue_types import CallablePythonDispatchedNodeAnalysis, PythonRuleNodeDispatchIndex
from implementation.types import CallablePythonAstIssueAnalysis, JsonObject


class PythonCodingIssueNodeAnalysis:
    """Responsibilities: _Python node issue analysis_, _proxy issue analysis_."""

    _proxy_analysis: CallablePythonAstIssueAnalysis
    _node_analysis: list[CallablePythonDispatchedNodeAnalysis]
    _node_dispatch: PythonRuleNodeDispatchIndex
    _performance_counter: PythonTimeAdapterProtocol

    def _collect_proxy_issues(self, node: ast.AST, proxy_issues: list[JsonObject]) -> float:
        """Responsibilities: _proxy issue timing_, _proxy issue collection_."""
        proxy_started = self._performance_counter.perf_counter()
        proxy_issues.extend(self._proxy_analysis(node))
        return self._performance_counter.elapsed_seconds(proxy_started)

    def __init__(
        self,
        proxy_analysis: CallablePythonAstIssueAnalysis,
        node_analysis: CallablePythonDispatchedNodeAnalysis,
        node_dispatch: PythonRuleNodeDispatchIndex,
        performance_counter: PythonTimeAdapterProtocol,
    ) -> None:
        """Responsibilities: _node analysis inputs_."""
        self._proxy_analysis = proxy_analysis
        self._node_analysis = [node_analysis]
        self._node_dispatch = node_dispatch
        self._performance_counter = performance_counter

    def collect(
        self,
        nodes: list[ast.AST],
        proxy_issues: list[JsonObject],
        rule_issues: list[JsonObject],
    ) -> float:
        """Responsibilities: _ordered AST issue analysis_."""
        if not self._node_analysis:
            return 0.0
        node_analysis = self._node_analysis[0]
        proxy_duration = 0.0
        for node in nodes:
            dispatch = self._node_dispatch.get(type(node))
            if dispatch is None:
                continue
            if dispatch.checks_proxy:
                proxy_duration += self._collect_proxy_issues(node, proxy_issues)
            if dispatch.stages or dispatch.checks_precedence:
                rule_issues.extend(node_analysis(node, dispatch))
        return proxy_duration

    def finish_collection(self) -> None:
        """Responsibilities: _node analysis callback storage_."""
        self._node_analysis.clear()
