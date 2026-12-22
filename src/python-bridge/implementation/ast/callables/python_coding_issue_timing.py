from __future__ import annotations

import ast
from collections.abc import Iterator
from contextlib import contextmanager

from implementation.ast.adapter_protocols import PythonTimeAdapterProtocol
from implementation.ast.callables.python_coding_issue_node_analysis import PythonCodingIssueNodeAnalysis
from coding_issue_types import CallablePythonDispatchedNodeAnalysis, PythonRuleNodeDispatchIndex
from implementation.rules.constants import PYTHON_NODE_RULE_ANALYSIS_STAGE
from implementation.types import CallablePythonAstIssueAnalysis, JsonObject


class PythonCodingIssueTiming:
    """Responsibilities: _proxy rule timing_, _node rule timing aggregation_."""

    _node_analysis: PythonCodingIssueNodeAnalysis
    _performance_counter: PythonTimeAdapterProtocol

    def _publish_durations(self, started: float, proxy_duration: float) -> None:
        """Responsibilities: _node-stage timing publication_."""
        elapsed_ms = self._performance_counter.elapsed_milliseconds(started)
        proxy_elapsed_ms = self._performance_counter.milliseconds(proxy_duration)
        self._timings.update(
            {self._proxy_analysis_stage: proxy_elapsed_ms, PYTHON_NODE_RULE_ANALYSIS_STAGE: elapsed_ms},
        )

    def _record_dispatch_overhead(self) -> None:
        """Responsibilities: _AST dispatch timing residual_."""
        rule_time = sum(duration for name, duration in self._timings.items() if name.startswith("rule."))
        analysis_time = self._timings.get(PYTHON_NODE_RULE_ANALYSIS_STAGE, 0.0)
        proxy_time = self._timings.get(self._proxy_analysis_stage, 0.0)
        self._timings.update(
            {self._rule_dispatch_overhead_stage: max(0.0, analysis_time - rule_time - proxy_time)},
        )

    def __init__(
        self,
        proxy_analysis: CallablePythonAstIssueAnalysis,
        node_analysis: CallablePythonDispatchedNodeAnalysis,
        node_dispatch: PythonRuleNodeDispatchIndex,
        performance_counter: PythonTimeAdapterProtocol,
    ) -> None:
        """Responsibilities: _initialization coding timing_."""
        self._node_analysis = PythonCodingIssueNodeAnalysis(
            proxy_analysis,
            node_analysis,
            node_dispatch,
            performance_counter,
        )
        self._performance_counter = performance_counter
        self._timings: dict[str, float] = {}
        self._proxy_analysis_stage: str = "proxy-analysis"
        self._rule_dispatch_overhead_stage: str = "rule-dispatch-overhead"
        self._collection_finished: bool = False

    def collect(
        self,
        nodes: list[ast.AST],
        proxy_issue_output: list[JsonObject],
        rule_issue_output: list[JsonObject],
    ) -> None:
        """Responsibilities: _timed coding issue collection_."""
        started = self._performance_counter.perf_counter()
        proxy_duration = self._node_analysis.collect(nodes, proxy_issue_output, rule_issue_output)
        self._publish_durations(started, proxy_duration)
        self._record_dispatch_overhead()

    def add_duration(self, name: str, elapsed_ms: float) -> None:
        """Responsibilities: _rule stage duration accumulation_."""
        self._timings[name] = self._timings.get(name, 0.0) + elapsed_ms

    @contextmanager
    def measure(self, name: str) -> Iterator[None]:
        """Responsibilities: _coding issue stage duration_."""
        started = self._performance_counter.perf_counter()
        try:
            yield
        finally:
            self.add_duration(name, self._performance_counter.elapsed_milliseconds(started))

    def durations(self) -> dict[str, float]:
        """Responsibilities: _coding issue timing snapshot_."""
        return dict(self._timings.items())

    def finish_collection(self) -> None:
        """Responsibilities: _analysis completion state_."""
        if self._collection_finished:
            return
        self._node_analysis.finish_collection()
        self._collection_finished = True
