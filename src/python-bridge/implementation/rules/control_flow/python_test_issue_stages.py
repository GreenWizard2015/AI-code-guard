from __future__ import annotations

import ast
from collections import Counter

from implementation.ast.protocols import PythonAstSourceAdapterProtocol, PythonAstTraversalAdapterProtocol
from implementation.rules.constants import PYTHON_ASSERTION_LIST_SIZE_RULE, PYTHON_TEST_ASSERTION_PREFIX
from implementation.types import JsonObject, PythonNameAccessKey


class PythonTestIssueStages:
    """Responsibilities: _test assertion analysis_, _inline object policy_."""

    _assertion_prefix: str
    _source_adapter: PythonAstSourceAdapterProtocol
    _traversal_adapter: PythonAstTraversalAdapterProtocol

    def _assertion_statement(self, assertion_candidate: ast.AST) -> bool:
        """Responsibilities: _test assertion statement_."""
        match assertion_candidate:
            case ast.Assert():
                return True
            case ast.Expr(value=ast.Call(func=ast.Attribute(attr=attribute))):
                return attribute.startswith(self._assertion_prefix)
            case _:
                return False

    def _setup_key(self, setup_candidate: ast.stmt) -> str:
        """Responsibilities: _setup statement identity_."""
        match setup_candidate:
            case ast.Assign(targets=targets, value=value):
                assignment_targets = targets
            case ast.AnnAssign(target=target, value=value):
                assignment_targets = [target]
            case _:
                return self._source_adapter.dump(setup_candidate, include_attributes=False)
        if not assignment_targets or value is None:
            return self._source_adapter.dump(setup_candidate, include_attributes=False)
        target_keys = tuple(
            self._source_adapter.dump(target, include_attributes=False) for target in assignment_targets
        )
        return repr((target_keys, self._source_adapter.dump(value, include_attributes=False)))

    def _duplicate_setup_pair(self, previous: ast.stmt, current: ast.stmt) -> list[JsonObject]:
        """Responsibilities: _duplicate setup pair_."""
        if self._setup_key(previous) != self._setup_key(current):
            return []
        return [{"line": current.lineno - 1, "kind": "test-duplicate-setup"}]

    def _assertion_list_issue(self, statement: ast.AST) -> list[JsonObject]:
        """Responsibilities: _assertion array candidates_."""
        if not self._assertion_statement(statement):
            return []
        match statement:
            case ast.Assert(lineno=line) | ast.Expr(lineno=line):
                pass
            case _:
                return []
        for candidate in self._traversal_adapter.walk(statement):
            match candidate:
                case ast.List(elts=elements) if len(elements) > 2:
                    return [{"line": line - 1, "kind": PYTHON_ASSERTION_LIST_SIZE_RULE}]
        return []

    def _object_assignment(self, assignment_candidate: ast.stmt) -> str:
        """Responsibilities: _object literal assignment name_."""
        match assignment_candidate:
            case ast.Assign(targets=[ast.Name(id=name)], value=ast.Dict()):
                return name
            case ast.AnnAssign(target=ast.Name(id=name), value=ast.Dict()):
                return name
            case _:
                return ""

    def _equality_names(self, equality_candidate: ast.stmt) -> list[str]:
        """Responsibilities: _equality assertion names_."""
        match equality_candidate:
            case ast.Expr(
                value=ast.Call(
                    func=ast.Attribute(attr=method_name),
                    args=[ast.Name(id=actual), ast.Name(id=expected), *_],
                ),
            ) if (
                method_name in {"assertEqual", "assertDictEqual"} and actual != expected
            ):
                return [actual, expected]
            case _:
                return []

    def _object_assignments(self, assignment_statements: list[ast.stmt]) -> dict[str, int]:
        """Responsibilities: _object literal assignment locations_."""
        assignments: dict[str, int] = {}
        for assignment in assignment_statements:
            name = self._object_assignment(assignment)
            if name:
                assignments[name] = assignment.lineno
        return assignments

    def _name_access_counts(self, body_statements: list[ast.stmt]) -> Counter[PythonNameAccessKey]:
        """Responsibilities: _name access counts_."""
        counts: Counter[PythonNameAccessKey] = Counter()
        for statement in body_statements:
            for candidate in self._traversal_adapter.walk(statement):
                match candidate:
                    case ast.Name(id=name, ctx=ast.Load()):
                        counts[(name, "read")] += 1
                    case ast.Name(id=name):
                        counts[(name, "write")] += 1
        return counts

    def _inline_assertion_line(
        self,
        assertion_candidate: ast.stmt,
        assignments: dict[str, int],
        access_counts: Counter[PythonNameAccessKey],
    ) -> int:
        """Responsibilities: _disposable object assertion line_."""
        for name in self._equality_names(assertion_candidate):
            assignment_line = assignments.get(name, assertion_candidate.lineno)
            if assignment_line >= assertion_candidate.lineno:
                continue
            if access_counts[(name, "read")] != 1:
                continue
            if access_counts[(name, "write")] != 1:
                continue
            return assertion_candidate.lineno - 1
        return -1

    def __init__(
        self,
        source_adapter: PythonAstSourceAdapterProtocol,
        traversal_adapter: PythonAstTraversalAdapterProtocol,
    ) -> None:
        """Responsibilities: _test assertion vocabulary_."""
        self._assertion_prefix = PYTHON_TEST_ASSERTION_PREFIX
        self._source_adapter = source_adapter
        self._traversal_adapter = traversal_adapter

    def duplicate_setup(self, test_statements: list[ast.stmt]) -> list[JsonObject]:
        """Responsibilities: _duplicate setup statements_."""
        previous: ast.stmt | None = None
        for statement in test_statements:
            if self._assertion_statement(statement):
                previous = None
                continue
            if previous is not None:
                issue = self._duplicate_setup_pair(previous, statement)
                if issue:
                    return issue
            previous = statement
        return []

    def inline_object_literals(self, assertion_statements: list[ast.stmt]) -> list[JsonObject]:
        """Responsibilities: _inline equality object literals_."""
        assignments = self._object_assignments(assertion_statements)
        access_counts = self._name_access_counts(assertion_statements)
        for assertion in assertion_statements:
            line = self._inline_assertion_line(assertion, assignments, access_counts)
            if line >= 0:
                return [{"line": line, "kind": "inline-assertion-object-literals"}]
        return []

    def assertion_lists(self, statements: list[ast.stmt]) -> list[JsonObject]:
        """Responsibilities: _assertion size findings_."""
        issues: list[JsonObject] = []
        for root in statements:
            for statement in self._traversal_adapter.walk(root):
                issues.extend(self._assertion_list_issue(statement))
        return issues

    def test_body_issues(self, body: list[ast.stmt]) -> list[JsonObject]:
        """Responsibilities: _test body diagnostics_."""
        issues = self.duplicate_setup(body)
        issues.extend(self.inline_object_literals(body))
        issues.extend(self.assertion_lists(body))
        return issues
