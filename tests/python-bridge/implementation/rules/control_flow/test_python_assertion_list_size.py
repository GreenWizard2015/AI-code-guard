import ast
import unittest

from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.rules.control_flow.python_test_issue_stages import PythonTestIssueStages


class PythonAssertionListSizeTests(unittest.TestCase):
    """Responsibilities: _assertion-list boundaries_, _Python AST fixtures_."""

    def test_allows_lists_with_two_items_in_unittest_assertions(self) -> None:
        """Responsibilities: _small unittest assertion inputs_."""
        tree = ast.parse(
            "def test_value(self):\n"
            '    self.assertEqual(value, ["first", "second"])\n',
        )
        function = tree.body[0]
        stage = PythonTestIssueStages(PythonAstSourceAdapter(), PythonAstTraversalAdapter())

        self.assertEqual(stage.assertion_lists(function.body), [])

    def test_reports_lists_with_more_than_two_items_in_unittest_assertions(self) -> None:
        """Responsibilities: _large unittest assertion inputs_."""
        tree = ast.parse(
            "def test_value(self):\n"
            '    self.assertEqual(value, ["first", "second", "third"])\n',
        )
        function = tree.body[0]
        stage = PythonTestIssueStages(PythonAstSourceAdapter(), PythonAstTraversalAdapter())

        self.assertEqual(stage.assertion_lists(function.body), [{"line": 1, "kind": "assertion-list-size"}])

    def test_allows_large_lists_outside_assertions(self) -> None:
        """Responsibilities: _non-assertion sequences_."""
        tree = ast.parse(
            "def test_value(self):\n"
            '    values = ["first", "second", "third"]\n'
            "    self.assertEqual(len(values), 3)\n",
        )
        function = tree.body[0]
        stage = PythonTestIssueStages(PythonAstSourceAdapter(), PythonAstTraversalAdapter())

        self.assertEqual(stage.assertion_lists(function.body), [])

    def test_assertion_pattern_analysis(self) -> None:
        """Responsibilities: _assertion pattern analysis_."""
        tree = ast.parse(
            "def test_value(self):\n"
            '    assert values == ["first", "second", "third"]\n',
        )
        function = tree.body[0]
        stage = PythonTestIssueStages(PythonAstSourceAdapter(), PythonAstTraversalAdapter())

        self.assertEqual(stage.assertion_lists(function.body), [{"line": 1, "kind": "assertion-list-size"}])

    def test_finds_large_lists_in_nested_assertions(self) -> None:
        """Responsibilities: _nested assertion traversal_."""
        tree = ast.parse(
            "def test_value(self):\n"
            "    if enabled:\n"
            '        self.assertEqual(values, ["first", "second", "third"])\n',
        )
        function = tree.body[0]
        stage = PythonTestIssueStages(PythonAstSourceAdapter(), PythonAstTraversalAdapter())

        self.assertEqual(stage.assertion_lists(function.body), [{"line": 2, "kind": "assertion-list-size"}])
