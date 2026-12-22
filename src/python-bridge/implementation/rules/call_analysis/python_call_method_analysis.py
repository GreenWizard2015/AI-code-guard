from __future__ import annotations

import ast

from implementation.ast.adapter_protocols import PythonTimeAdapterProtocol
from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.rules.constants import PYTHON_CALL_METHOD, PYTHON_CALL_METHOD_RULE
from implementation.types import JsonObject


class PythonCallMethodAnalysis:
    """Responsibilities: _call assignment analysis_, _method definition analysis_."""

    _performance_counter: PythonTimeAdapterProtocol

    def _assignment_targets_call(self, target: ast.AST) -> bool:
        """Responsibilities: _call assignment target_."""
        match target:
            case ast.Name(id=name) if name == PYTHON_CALL_METHOD:
                return True
            case _:
                return False

    def _assigned_method_name(self, assignment: ast.Assign) -> str:
        """Responsibilities: _assigned callable identity_."""
        match assignment.value:
            case ast.Name(id=method_name):
                return method_name
            case _:
                return ""

    def _class_defines_method(self, owner: ast.ClassDef, method_name: str) -> bool:
        """Responsibilities: _call method lookup_."""
        for member in owner.body:
            match member:
                case ast.FunctionDef(name=name) | ast.AsyncFunctionDef(name=name) if name == method_name:
                    return True
        return False

    def _owner_has_method(self, assignment: ast.Assign, method_name: str) -> bool:
        """Responsibilities: _assigned class method ownership_."""
        for parent in self._node_index.parents(assignment):
            match parent:
                case ast.ClassDef() as owner:
                    return self._class_defines_method(owner, method_name)
        return False

    def _assignment_issue(self, candidate: ast.AST) -> list[JsonObject]:
        """Responsibilities: _call assignment diagnostic_."""
        match candidate:
            case ast.Assign() as assignment:
                pass
            case _:
                return []
        if not any(self._assignment_targets_call(target) for target in assignment.targets):
            return []
        method_name = self._assigned_method_name(assignment)
        if not method_name:
            return []
        if not self._owner_has_method(assignment, method_name):
            return []
        return [{"line": assignment.lineno - 1, "kind": PYTHON_CALL_METHOD_RULE}]

    def _record_elapsed(self, started: float) -> None:
        """Responsibilities: _call rule timing_."""
        elapsed_ms = self._performance_counter.elapsed_milliseconds(started)
        name = f"rule.{PYTHON_CALL_METHOD_RULE}"
        self._timings[name] = self._timings.get(name, 0.0) + elapsed_ms

    def __init__(
        self,
        node_index: PythonAstNodeIndexContract,
        timings: dict[str, float],
        performance_counter: PythonTimeAdapterProtocol,
    ) -> None:
        """Responsibilities: _call method analysis setup_."""
        self._node_index: PythonAstNodeIndexContract = node_index
        self._timings: dict[str, float] = timings
        self._performance_counter = performance_counter

    def method_definition_issues(
        self,
        definition: ast.AST,
    ) -> list[JsonObject]:
        """Responsibilities: _call method definition findings_."""
        match definition:
            case ast.FunctionDef(name=name, lineno=line) | ast.AsyncFunctionDef(name=name, lineno=line):
                if name == PYTHON_CALL_METHOD:
                    return [{"line": line - 1, "kind": PYTHON_CALL_METHOD_RULE}]
            case _:
                return []
        return []

    def issues(self, callable_node: ast.AST) -> list[JsonObject]:
        """Responsibilities: _call method findings_."""
        started = self._performance_counter.perf_counter()
        try:
            match callable_node:
                case ast.Assign() as assignment:
                    return self._assignment_issue(assignment)
                case ast.FunctionDef() | ast.AsyncFunctionDef() as definition:
                    return self.method_definition_issues(definition)
                case _:
                    return []
        finally:
            self._record_elapsed(started)
