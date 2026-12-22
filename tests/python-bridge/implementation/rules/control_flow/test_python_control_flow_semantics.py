import ast
import unittest

from implementation.rules.coding_issues.python_default_parameter_issues import PythonDefaultParameterIssues
from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.ast.imports.source_segments import SourceSegments
from implementation.rules.control_flow.python_control_flow_issues import PythonControlFlowIssues
from implementation.rules.control_flow.python_terminal_branch_rules import PythonTerminalBranchRules
from implementation.rules.control_flow.data_models import PythonControlFlowOptions


class PythonControlFlowSemanticsTest(unittest.TestCase):
    """Responsibilities: _conditional expression diagnostics_, _logical expression diagnostics_, _default parameter diagnostics_."""

    def test_reports_elif_without_whitespace_before_parenthesis(self) -> None:
        """Responsibilities: _elif token boundary detection_."""
        source = (
            "def choose(value):\n"
            "    if value:\n"
            "        return 1\n"
            "    elif(value > 0):\n"
            "        return 2\n"
            "    return 0\n"
        )
        traversal_tree = ast.parse(source)
        options_tree = ast.parse(source)
        options = PythonControlFlowOptions(
            options_tree,
            source.splitlines(),
            set(),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
            PythonTerminalBranchRules(),
            SourceSegments(source, PythonAstTraversalAdapter()),
        )
        control = PythonControlFlowIssues(options, PythonAstTraversalAdapter())
        issues = [issue for node in ast.walk(traversal_tree) for issue in control.elif_issues(node)]
        self.assertEqual([issue["kind"] for issue in issues], ["python-elif"])

    def test_rejects_boolean_identity_return_hacks(self) -> None:
        """Responsibilities: _boolean identity diagnostics_."""
        source = (
            "def check(value: bool) -> None:\n"
            "    if value is True:\n"
            "        return\n"
            "    if value is False:\n"
            "        return\n"
        )
        traversal_tree = ast.parse(source)
        options_tree = ast.parse(source)
        options = PythonControlFlowOptions(
            options_tree,
            source.splitlines(),
            set(),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
            PythonTerminalBranchRules(),
            SourceSegments(source, PythonAstTraversalAdapter()),
        )
        control = PythonControlFlowIssues(options, PythonAstTraversalAdapter())
        issues = [issue for node in ast.walk(traversal_tree) for issue in control.conditional_issues(node)]
        self.assertEqual(
            [issue["kind"] for issue in issues if issue["kind"] == "pointless-boolean-operation"],
            ["pointless-boolean-operation", "pointless-boolean-operation"],
        )

    def test_preserves_identity_check_for_mapping_values(self) -> None:
        """Responsibilities: _mapping identity preservation_."""
        source = (
            "def is_error(result: dict[str, object]) -> bool:\n"
            '    if result.get("isError") is True:\n'
            "        return True\n"
            "    return False\n"
        )
        traversal_tree = ast.parse(source)
        options_tree = ast.parse(source)
        options = PythonControlFlowOptions(
            options_tree,
            source.splitlines(),
            set(),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
            PythonTerminalBranchRules(),
            SourceSegments(source, PythonAstTraversalAdapter()),
        )
        control = PythonControlFlowIssues(options, PythonAstTraversalAdapter())
        issues = [issue for node in ast.walk(traversal_tree) for issue in control.conditional_issues(node)]
        self.assertEqual(
            [issue for issue in issues if issue["kind"] == "pointless-boolean-operation"],
            [],
        )

    def test_reports_long_single_line_logical_chain(self) -> None:
        """Responsibilities: _logical chain diagnostics_."""
        source = "def check(a, b, c, d):\n    return a and b and c and d\n"
        traversal_tree = ast.parse(source)
        options_tree = ast.parse(source)
        options = PythonControlFlowOptions(
            options_tree,
            source.splitlines(),
            set(),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
            PythonTerminalBranchRules(),
            SourceSegments(source, PythonAstTraversalAdapter()),
        )
        control = PythonControlFlowIssues(options, PythonAstTraversalAdapter())
        issues = [issue for node in ast.walk(traversal_tree) for issue in control.conditional_issues(node)]
        self.assertEqual([issue["kind"] for issue in issues], ["logical-chain-size"])

    def test_reports_ternary_expression(self) -> None:
        """Responsibilities: _ternary diagnostics_."""
        source = "def choose(flag, first, second):\n    return first if flag else second\n"
        traversal_tree = ast.parse(source)
        options_tree = ast.parse(source)
        options = PythonControlFlowOptions(
            options_tree,
            source.splitlines(),
            set(),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
            PythonTerminalBranchRules(),
            SourceSegments(source, PythonAstTraversalAdapter()),
        )
        control = PythonControlFlowIssues(options, PythonAstTraversalAdapter())
        issues = [issue for node in ast.walk(traversal_tree) for issue in control.conditional_issues(node)]
        self.assertEqual([issue["kind"] for issue in issues], ["ternary-expression"])

    def test_reports_unknown_calls_without_name_based_exceptions(self) -> None:
        """Responsibilities: _conditional call diagnostics_."""
        source = (
            "def _is_receiver(value):\n"
            "    return True\n"
            "def check(arguments):\n"
            "    return len(arguments) == 1 and not _is_receiver(arguments[0])\n"
            "def run(ready):\n"
            "    return ready and perform_action()\n"
            "def verify(ready):\n"
            "    return ready and ready.perform()\n"
            "def compute(ready):\n"
            "    return ready and _compute_value()\n"
        )
        traversal_tree = ast.parse(source)
        options_tree = ast.parse(source)
        options = PythonControlFlowOptions(
            options_tree,
            source.splitlines(),
            set(),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
            PythonTerminalBranchRules(),
            SourceSegments(source, PythonAstTraversalAdapter()),
        )
        control = PythonControlFlowIssues(options, PythonAstTraversalAdapter())
        issues = [issue for node in ast.walk(traversal_tree) for issue in control.conditional_issues(node)]
        self.assertEqual(
            [issue["kind"] for issue in issues if issue["kind"] == "conditional-execution"],
            ["conditional-execution"] * 4,
        )

    def test_reports_walrus_assignment_expressions(self) -> None:
        """Responsibilities: _assignment-expression diagnostics_."""
        source = "(value := 1)"
        options_tree = ast.parse(source, mode="eval")
        options = PythonControlFlowOptions(
            options_tree,
            source.splitlines(),
            set(),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
            PythonTerminalBranchRules(),
            SourceSegments(source, PythonAstTraversalAdapter()),
        )
        control = PythonControlFlowIssues(options, PythonAstTraversalAdapter())
        walrus = options_tree.body
        issues = control.walrus_issues(walrus)

        self.assertEqual([issue["kind"] for issue in issues], ["python-assignment-expression"])

    def test_distinguishes_empty_and_mutable_default_values(self) -> None:
        """Responsibilities: _default parameter diagnostics_."""
        tree = ast.parse("def empty(value=[], options={}): pass\ndef mutable(value=[1]): pass")
        default_parameters = PythonDefaultParameterIssues(tree, PythonAstNodeIndex(PythonAstTraversalAdapter()))
        empty_function = tree.body[0]
        mutable_function = tree.body[1]
        actual = {
            "empty_default_issues": len(default_parameters.complex_default_issues(empty_function)),
            "mutable_default_issues": len(default_parameters.complex_default_issues(mutable_function)),
        }

        self.assertEqual(actual, {"empty_default_issues": 0, "mutable_default_issues": 1})
