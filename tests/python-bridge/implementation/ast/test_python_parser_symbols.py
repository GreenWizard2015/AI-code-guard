from __future__ import annotations

import ast
import unittest

from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from python_ast_adapter_test_helper import PythonAstAdapterTestHelper
from python_parser_output import PythonParserOutput

from tests.python.constants import ENTRYPOINT_SOURCE


class PythonParserSymbolMetadataTest(unittest.TestCase):
    """Responsibilities: _parser symbol metadata_, _callable branch counts_."""

    def test_parser_emits_metadata(self) -> None:
        """Responsibilities: _parser symbol metadata_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        tree = python_ast_test_helper.python_ast_tree(
            ENTRYPOINT_SOURCE,
            ast.parse(ENTRYPOINT_SOURCE),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        parsed = tree.ast()
        output = PythonParserOutput(parsed)
        symbols = output.records("named_symbols")
        references = output.records("call_references")
        self.assertEqual(
            {
                "method": any(item.text("kind") == "method" for item in symbols),
                "reference": any(reference.text("name") == "main" for reference in references),
                "docstring": bool(output.array("docstring_spans")),
            },
            {"method": True, "reference": True, "docstring": True},
        )

    def test_reference_owner_context_restores_after_nested_class(self) -> None:
        """Responsibilities: _nested class ownership context_."""
        source = (
            "class Outer:\n"
            "    def execute(self):\n"
            "        self.before()\n"
            "        class Nested:\n"
            "            def run(self):\n"
            "                self.inside()\n"
            "        self.after()\n"
        )
        python_ast_test_helper = PythonAstAdapterTestHelper()
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        parsed = tree.ast()
        output = PythonParserOutput(parsed)
        references = output.records("call_references")
        observed = {
            reference.text("name"): reference.text("owner")
            for reference in references
            if reference.text("name") in {"before", "inside", "after"}
        }
        self.assertEqual(
            observed,
            {"before": "Outer", "inside": "Nested", "after": "Outer"},
        )

    def test_symbol_metadata_preserves_parent_classification(self) -> None:
        """Responsibilities: _symbol parent classification results_."""
        source = """MODULE_VALUE = 1
def module_function(argument: int):
    local_value = argument
    return local_value
class Service:
    field_value = 2
    def method(self, parameter: int):
        method_value = parameter
        return method_value
"""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        parsed = tree.ast()
        output = PythonParserOutput(parsed)
        symbols = {item.text("name"): item for item in output.records("named_symbols")}

        self.assertEqual(
            {
                "module_function": (
                    symbols["module_function"].text("kind"),
                    symbols["module_function"].flag("is_module_function"),
                ),
                "method": (
                    symbols["method"].text("kind"),
                    symbols["method"].flag("is_module_function"),
                ),
                "module_constant": (
                    symbols["MODULE_VALUE"].text("kind"),
                    symbols["MODULE_VALUE"].flag("is_module_constant"),
                ),
                "class_field": symbols["field_value"].text("kind"),
                "local_variable": symbols["local_value"].text("kind"),
            },
            {
                "module_function": ("function", True),
                "method": ("method", False),
                "module_constant": ("constant", True),
                "class_field": "field",
                "local_variable": "variable",
            },
        )

    def test_branch_count_reports_only_callables_over_the_limit(self) -> None:
        """Responsibilities: _callable branch count boundaries_."""
        branch_limit = 10
        within_limit = [
            "def within_limit(value: int) -> int:",
            *[f"    if value == {index}: value += 1" for index in range(branch_limit)],
            "    return value",
        ]
        over_limit = [
            "def over_limit(value: int) -> int:",
            *[f"    if value == {index}: value += 1" for index in range(branch_limit + 1)],
            "    return value",
        ]
        nested = [
            "def outer(value: int) -> int:",
            "    def nested(value: int) -> int:",
            *[f"        if value == {index}: value += 1" for index in range(branch_limit + 1)],
            "        return value",
            "    return nested(value)",
        ]
        python_ast_test_helper = PythonAstAdapterTestHelper()
        tree = python_ast_test_helper.python_ast_tree(
            "\n".join([*within_limit, *over_limit, *nested]),
            ast.parse("\n".join([*within_limit, *over_limit, *nested])),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = tree.coding_issues()
        issue_records = [PythonParserOutput(issue) for issue in issues]
        branch_issues = [issue for issue in issue_records if issue.text("kind") == "callable-branch-count"]

        self.assertEqual(
            sorted(issue.text("name") for issue in branch_issues),
            ["nested", "over_limit"],
        )
