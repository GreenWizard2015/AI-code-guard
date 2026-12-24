import ast
import unittest

from implementation.ast.callable_nodes.python_function_selector import PythonFunctionSelector
from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.imports.python_ast_node_selection import PythonAstNodeSelection
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.rules.control_flow.python_type_check_issue_stage import PythonTypeCheckIssueStage


class PythonTypeCheckIssueStageTests(unittest.TestCase):
    """Responsibilities: _type probe tests_, _ordinary access tests_."""

    def test_finds_runtime_type_probes_in_function_body(self) -> None:
        """Responsibilities: _runtime type probe findings_."""
        tree = ast.parse(
            "def test_value(value):\n"
            "    isinstance(value, str)\n"
            "    type(value) is str\n"
            "    match value:\n"
            "        case str(): pass\n",
        )
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        function_selector = PythonFunctionSelector(tree, node_index)
        functions = function_selector.nodes()
        function = functions[0]
        stage = PythonTypeCheckIssueStage(node_index, PythonAstNodeSelection(node_index))
        issues = stage.type_check_issues(function.body)

        issue_kinds_by_line = {str(issue["line"]): issue["kind"] for issue in issues}
        self.assertEqual(
            issue_kinds_by_line,
            {"1": "test-type-check", "2": "test-type-check", "4": "test-type-check"},
        )

    def test_ignores_ordinary_named_access(self) -> None:
        """Responsibilities: _ordinary access classification_."""
        tree = ast.parse("def test_value(value):\n    value.name\n")
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        function_selector = PythonFunctionSelector(tree, node_index)
        functions = function_selector.nodes()
        function = functions[0]
        stage = PythonTypeCheckIssueStage(node_index, PythonAstNodeSelection(node_index))

        self.assertEqual(stage.type_check_issues(function.body), [])
