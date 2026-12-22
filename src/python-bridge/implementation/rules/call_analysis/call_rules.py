from __future__ import annotations

import ast

from implementation.ast.adapter_protocols import PythonTimeAdapterProtocol
from implementation.ast.protocols import (
    PythonAstNodeIndexContract,
    PythonCallableConditionContextContract,
)
from implementation.protocols import (
    PythonCallAliasStateContract,
    PythonCallClassificationContract,
    PythonCallReflectionIndexContract,
    PythonTemporaryResultAccessContract,
)
from implementation.rules.call_analysis.testing.protocols import (
    PythonTestTimeDependencyContract,
)
from implementation.rules.call_analysis.types import (
    CallRulesCollaboratorsContract,
    PythonCallMethodAnalysisContract,
    PythonCallReflectionRulesContract,
)
from implementation.rules.constants import (
    PROTOCOL_DOWNCAST_PREPARE_TIMING,
    PROTOCOL_DOWNCAST_TIMING,
    PYTHON_ASSERTION_IN_TEST_RULE,
    PYTHON_ASSERTION_OUTSIDE_TEST_RULE,
    PYTHON_DIRECT_CLASS_INIT_RULE,
    PYTHON_OBJECT_SETATTR_RULE,
    PYTHON_TEMPORARY_RESULT_RULE,
    PYTHON_TEST_ASSERTION_RULE,
)
from implementation.rules.protocols import (
    PythonDowncastAnalysisContract,
)
from implementation.types import JsonObject


class CallRules:
    """Responsibilities: _invocation aliases_, _reflection rules_."""

    _timings: dict[str, float]
    _performance_counter: PythonTimeAdapterProtocol

    def _classify_call_kind(self, invocation: ast.Call) -> str:
        """Responsibilities: _call alias classification_."""
        function = invocation.func
        match function:
            case ast.Subscript():
                resolved = self._container_aliases.container_value(function)
                if resolved.found():
                    kind = self._python_call_classification.resolved_kind(
                        invocation,
                        resolved.expression_node(),
                    )
                    if kind:
                        return kind
        return self._python_call_classification.kind(invocation)

    def _call_kind(self, invocation: ast.Call) -> str:
        """Responsibilities: _call classification timing_."""
        started = self._performance_counter.perf_counter()
        kind = self._classify_call_kind(invocation)
        elapsed_ms = self._performance_counter.elapsed_milliseconds(started)
        for rule_id in (PYTHON_DIRECT_CLASS_INIT_RULE, PYTHON_OBJECT_SETATTR_RULE):
            name = f"rule.{rule_id}"
            self._timings[name] = self._timings.get(name, 0.0) + elapsed_ms
        return kind

    def _call_issues(self, source_node: ast.Call) -> list[JsonObject]:
        """Responsibilities: _Python call-specific diagnostics_."""
        kind = self._call_kind(source_node)
        if kind:
            return [{"line": source_node.lineno - 1, "kind": kind}]
        time_issues = self._test_time_dependency.issue(
            source_node,
            self._callable_condition_context,
        )
        if time_issues:
            return time_issues
        name = self._reflection_names.resolve(source_node.func)
        if not name:
            return []
        return self._reflection_rules.issue(source_node, name)

    def _assertion_issues(self, assertion: ast.Assert) -> list[JsonObject]:
        """Responsibilities: _assertion rule diagnostics_."""
        started = self._performance_counter.perf_counter()
        assertion_kind = PYTHON_ASSERTION_IN_TEST_RULE
        if not self._callable_condition_context.test_function(assertion):
            assertion_kind = PYTHON_ASSERTION_OUTSIDE_TEST_RULE
        issues: list[JsonObject] = [
            {"line": assertion.lineno - 1, "kind": PYTHON_TEST_ASSERTION_RULE},
            {"line": assertion.lineno - 1, "kind": assertion_kind},
        ]
        elapsed_ms = self._performance_counter.elapsed_milliseconds(started)
        name = f"rule.{PYTHON_TEST_ASSERTION_RULE}"
        self._timings[name] = self._timings.get(name, 0.0) + elapsed_ms
        return issues

    def _time_downcast_prepare(self) -> None:
        """Responsibilities: _protocol downcast preparation timing_."""
        started = self._performance_counter.perf_counter()
        self._protocol_downcast.prepare()
        elapsed_ms = self._performance_counter.elapsed_milliseconds(started)
        self._timings[PROTOCOL_DOWNCAST_PREPARE_TIMING] = (
            self._timings.get(PROTOCOL_DOWNCAST_PREPARE_TIMING, 0.0) + elapsed_ms
        )

    def __init__(
        self,
        dependencies: CallRulesCollaboratorsContract,
        performance_counter: PythonTimeAdapterProtocol,
    ) -> None:
        """Responsibilities: _rule state setup_."""
        options = dependencies.options()
        self._tree: ast.AST = options.tree
        self._node_index: PythonAstNodeIndexContract = options.node_index
        self._container_aliases: PythonCallAliasStateContract = options.container_aliases
        self._python_call_classification: PythonCallClassificationContract = options.python_call_classification
        self._callable_condition_context: PythonCallableConditionContextContract = options.callable_condition_context
        self._temporary_result_access: PythonTemporaryResultAccessContract = dependencies.temporary_result_access()
        self._protocol_downcast: PythonDowncastAnalysisContract = dependencies.protocol_downcast()
        self._reflection_names: PythonCallReflectionIndexContract = dependencies.reflection_names()
        self._test_time_dependency: PythonTestTimeDependencyContract = dependencies.test_time_dependency()
        self._timings: dict[str, float] = dependencies.timings()
        self._reflection_rules: PythonCallReflectionRulesContract = dependencies.reflection_rules()
        self._call_method_analysis: PythonCallMethodAnalysisContract = dependencies.call_method_analysis()
        self._performance_counter = performance_counter

    def timings_data(self) -> dict[str, float]:
        """Responsibilities: _protocol downcast timing access_."""
        timings = dict(self._timings.items())
        for name in (
            PROTOCOL_DOWNCAST_TIMING,
            PROTOCOL_DOWNCAST_PREPARE_TIMING,
            f"rule.{PYTHON_TEST_ASSERTION_RULE}",
        ):
            timings.setdefault(name, 0.0)
        return timings

    def configure_reflection(self) -> None:
        """Responsibilities: _reflection alias resolution_."""
        self._time_downcast_prepare()
        match self._tree:
            case ast.Module():
                nodes = self._node_index.nodes(self._tree)
                self._reflection_names.configure(self._tree, nodes)

    def issues(self, source_node: ast.AST) -> list[JsonObject]:
        """Responsibilities: _source node rule diagnostics_."""
        issues: list[JsonObject] = []
        issues.extend(self._call_method_analysis.issues(source_node))
        match source_node:
            case ast.Assert():
                issues.extend(self._assertion_issues(source_node))
            case ast.expr(lineno=line) as expression:
                if self._temporary_result_access.violates(expression):
                    issues.append({"line": line - 1, "kind": PYTHON_TEMPORARY_RESULT_RULE})
            case _:
                pass
        match source_node:
            case ast.Call():
                issues.extend(self._call_issues(source_node))
        return issues
