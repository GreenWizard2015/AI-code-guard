from __future__ import annotations

import ast
from functools import cached_property

from implementation.references.alias_types import (
    PythonSubtestAliasMap,
    PythonSubtestAssignmentList,
    PythonSubtestTargetValues,
)
from implementation.references.protocols import (
    PythonSubtestAliasesOptionsContract,
)
from implementation.references.test_assertions.data_models import PythonSubtestAliasAnalysisState
from implementation.types import PythonASTLocatedNode


class PythonSubtestAliasAnalysis:
    """Responsibilities: _single subtest scope analysis_, _receiver alias ownership_."""

    def _target_values(self, alias_assignment: PythonASTLocatedNode) -> PythonSubtestTargetValues:
        """Responsibilities: _destructured alias resolution_."""
        cached = self._state.assignment_aliases.get(alias_assignment)
        if cached is not None:
            return cached
        values = self._compute_target_values(alias_assignment)
        self._state.assignment_aliases.update({alias_assignment: values})
        return values

    def _compute_target_values(self, source_assignment: PythonASTLocatedNode) -> PythonSubtestTargetValues:
        """Responsibilities: _assignment target aliases_."""
        match source_assignment:
            case ast.Assign(targets=[target], value=value):
                return self._options.assignment_aliases.target_values(
                    target,
                    value,
                    references_only=False,
                )
            case ast.Assign():
                return {}
            case ast.AnnAssign(value=value) if value is not None:
                return self._options.assignment_aliases.target_values(
                    source_assignment.target,
                    value,
                    references_only=False,
                )
            case _:
                return {}

    def _assignment_precedes(self, earlier_assignment: PythonASTLocatedNode, node: PythonASTLocatedNode) -> bool:
        """Responsibilities: _single assignment source-order comparison_."""
        match earlier_assignment:
            case ast.Assign(lineno=line, col_offset=column) | ast.AnnAssign(lineno=line, col_offset=column):
                return (line, column) < (node.lineno, node.col_offset)
            case _:
                return False

    def _resolve(self, name: str, aliases: PythonSubtestAliasMap) -> str:
        """Responsibilities: _alias chain resolution_."""
        resolved = name
        seen: set[str] = set()
        while resolved in aliases and resolved not in seen:
            seen.add(resolved)
            resolved = aliases[resolved]
        return resolved

    def _bound_getattr_subtest(self, call: ast.Call, receivers: dict[str, str]) -> bool:
        """Responsibilities: _getattr subtest classification_."""
        match call:
            case ast.Call(
                func=ast.Name(id="getattr"),
                args=[ast.Name(id=target_name), key, *_],
            ):
                if self._resolve(target_name, receivers) != "self":
                    return False
                return self._options.container_keys.static_key(key) == "subTest"
            case _:
                return False

    def _bound_subtest(self, value: ast.AST, receivers: dict[str, str]) -> bool:
        """Responsibilities: _bound subtest classification_."""
        match value:
            case ast.Attribute(attr="subTest", value=ast.Name(id=receiver)):
                return self._resolve(receiver, receivers) == "self"
            case ast.Call() as call:
                if self._bound_getattr_subtest(call, receivers):
                    return True
                # functools.partial preserves the bound callable while returning a
                # context-manager factory when the bound method is self.subTest.
                if self._partial_call(call):
                    if call.args:
                        return self._bound_subtest(call.args[0], receivers)
                return False
            case _:
                return False

    def _partial_call(self, call: ast.Call) -> bool:
        """Responsibilities: _partial callable recognition_."""
        match call.func:
            case ast.Name(id="partial") | ast.Attribute(attr="partial"):
                return True
            case _:
                return False

    def _record_target(self, target: str, value: ast.AST) -> None:
        """Responsibilities: _subtest alias transitions_."""
        match value:
            case ast.Name(id=name):
                if name in self._state.subtests:
                    self._state.subtests.add(target)
                    return
                if self._resolve(name, self._state.receivers) == "self":
                    self._state.receivers.update({target: name})
                    return
            case _:
                if self._bound_subtest(value, self._state.receivers):
                    self._state.subtests.add(target)
                    return
        self._state.receivers.pop(target, None)
        self._state.subtests.discard(target)

    def _receiver_names(self, context: PythonASTLocatedNode) -> dict[str, str]:
        """Responsibilities: _receiver alias collection_."""
        receivers = {"self": "self"}
        for assignment in self._state.assignments:
            if not self._assignment_precedes(assignment, context):
                continue
            for target, value in self._target_values(assignment).items():
                match value:
                    case ast.Name(id=name) if self._resolve(name, receivers) == "self":
                        receivers[target] = name
        return receivers

    def _context_subtest(self, context: PythonASTLocatedNode, aliases: set[str]) -> bool:
        """Responsibilities: _context subtest classification_."""
        match context:
            case ast.Call(func=function):
                context = function
            case _:
                pass
        match context:
            case ast.Name(id=name) if name in aliases:
                return True
        receivers = self._receiver_names(context)
        return self._bound_subtest(context, receivers)

    def __init__(
        self,
        target: PythonASTLocatedNode,
        scope: ast.AST,
        assignments: PythonSubtestAssignmentList,
        options: PythonSubtestAliasesOptionsContract,
    ) -> None:
        """Responsibilities: _subtest scope state initialization_."""
        self._target: PythonASTLocatedNode = target
        self._scope: ast.AST = scope
        self._state: PythonSubtestAliasAnalysisState = PythonSubtestAliasAnalysisState(
            assignments,
            {"self": "self"},
            set(),
            {},
        )
        self._options: PythonSubtestAliasesOptionsContract = options

    @cached_property
    def aliases(self) -> set[str]:
        """Responsibilities: _subtest alias collection_."""
        for assignment in self._state.assignments:
            if not self._assignment_precedes(assignment, self._target):
                continue
            for target, value in self._target_values(assignment).items():
                self._record_target(target, value)
        return self._state.subtests

    def matches(self, aliases: set[str]) -> bool:
        """Responsibilities: _subtest context matching_."""
        match self._target:
            case ast.With(items=items) | ast.AsyncWith(items=items):
                return any(self._context_subtest(item.context_expr, aliases) for item in items)
            case _:
                return False
