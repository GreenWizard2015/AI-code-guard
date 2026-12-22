from __future__ import annotations

import ast

from implementation.ast.adapter_protocols import PythonTimeAdapterProtocol
from implementation.ast.protocols import (
    PythonAstNodeIndexContract,
    PythonCallableConditionContextContract,
)
from implementation.rules.call_analysis.options_protocols import CallRulesOptionsContract
from implementation.rules.constants import (
    CALLABLE_FEATURE_DETECTION_RULE,
    PROTOCOL_DOWNCAST_TIMING,
    PYTHON_CALLABLE_FUNCTION,
    PYTHON_ISINSTANCE_FUNCTION,
    PYTHON_MODULE_NAME_ABSENT,
    PYTHON_TYPE_FUNCTION,
)
from implementation.rules.protocols import (
    PythonDowncastAnalysisContract,
    PythonNameBindingIndexContract,
)
from implementation.types import JsonObject


class PythonCallReflectionRules:
    """Responsibilities: _reflection call classification_, _protocol downcast timing_."""

    _callable_condition_context: PythonCallableConditionContextContract
    _node_index: PythonAstNodeIndexContract
    _binding_index: PythonNameBindingIndexContract
    _protocol_downcast: PythonDowncastAnalysisContract
    _timings: dict[str, float]
    _performance_counter: PythonTimeAdapterProtocol

    def _callable_issue(self, callable_condition_call: ast.Call) -> list[JsonObject]:
        """Responsibilities: _callable feature diagnostic_."""
        if not self._callable_condition_context.contains_callable_condition(callable_condition_call):
            return []
        return [{"line": callable_condition_call.lineno - 1, "kind": CALLABLE_FEATURE_DETECTION_RULE}]

    def _type_reflection_issue(self, type_identity_call: ast.Call) -> list[JsonObject]:
        """Responsibilities: _type reflection diagnostic_."""
        if not self.type_identity_comparison(type_identity_call):
            return []
        if self._callable_condition_context.test_function(type_identity_call):
            return []
        return [{"line": type_identity_call.lineno - 1, "kind": f"python-{PYTHON_ISINSTANCE_FUNCTION}"}]

    def _isinstance_reflection_issue(self, instance_check_call: ast.Call, name: str) -> list[JsonObject]:
        """Responsibilities: _isinstance reflection diagnostic_."""
        if self._callable_condition_context.test_function(instance_check_call):
            return []
        downcast_issues = self.protocol_downcast_issues(instance_check_call)
        if downcast_issues:
            return downcast_issues
        return [{"line": instance_check_call.lineno - 1, "kind": f"python-{name}"}]

    def _in_comparison(self, type_identity_call: ast.Call) -> bool:
        """Responsibilities: _type comparison membership_."""
        parents = self._node_index.parents(type_identity_call)
        if not parents:
            return False
        match parents[-1]:
            case ast.Compare(left=left, comparators=comparators):
                return type_identity_call is left or type_identity_call in comparators
            case _:
                return False

    def _type_function_unbound(self, type_function_call: ast.Call) -> bool:
        """Responsibilities: _type function binding_."""
        if self._binding_index.module_binding(PYTHON_TYPE_FUNCTION) != PYTHON_MODULE_NAME_ABSENT:
            return False
        current: ast.AST = type_function_call
        while True:
            owners = self._node_index.parents(current)
            if not owners:
                return True
            parent = owners[-1]
            match parent:
                case ast.FunctionDef() | ast.AsyncFunctionDef() | ast.Lambda():
                    return not self._binding_index.function_binds(parent, PYTHON_TYPE_FUNCTION)
                case _:
                    current = parent

    def __init__(
        self,
        options: CallRulesOptionsContract,
        protocol_downcast: PythonDowncastAnalysisContract,
        timings: dict[str, float],
        performance_counter: PythonTimeAdapterProtocol,
    ) -> None:
        """Responsibilities: _reflection rule dependencies_."""
        self._callable_condition_context = options.callable_condition_context
        self._node_index = options.node_index
        self._binding_index = options.binding_index
        self._protocol_downcast = protocol_downcast
        self._timings = timings
        self._performance_counter = performance_counter

    def type_identity_comparison(self, type_comparison_call: ast.Call) -> bool:
        """Responsibilities: _runtime type identity comparison_."""
        if len(type_comparison_call.args) != 1:
            return False
        if not self._in_comparison(type_comparison_call):
            return False
        return self._type_function_unbound(type_comparison_call)

    def protocol_downcast_issues(self, downcast_candidate: ast.Call) -> list[JsonObject]:
        """Responsibilities: _protocol downcast diagnostic timing_."""
        started = self._performance_counter.perf_counter()
        protocol_issue = self._protocol_downcast.issue(downcast_candidate)
        elapsed_ms = self._performance_counter.elapsed_milliseconds(started)
        previous_duration = self._timings.get(PROTOCOL_DOWNCAST_TIMING, 0.0)
        self._timings[PROTOCOL_DOWNCAST_TIMING] = previous_duration + elapsed_ms
        if protocol_issue:
            return [protocol_issue]
        return []

    def issue(self, reflection_invocation: ast.Call, name: str) -> list[JsonObject]:
        """Responsibilities: _reflection call diagnostic_."""
        if name == PYTHON_TYPE_FUNCTION:
            return self._type_reflection_issue(reflection_invocation)
        if name == PYTHON_CALLABLE_FUNCTION:
            return self._callable_issue(reflection_invocation)
        if name == PYTHON_ISINSTANCE_FUNCTION:
            return self._isinstance_reflection_issue(reflection_invocation, name)
        return [{"line": reflection_invocation.lineno - 1, "kind": name}]
