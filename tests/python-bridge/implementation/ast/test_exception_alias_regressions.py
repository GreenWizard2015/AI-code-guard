from __future__ import annotations

import ast
import unittest

from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from python_ast_adapter_test_helper import PythonAstAdapterTestHelper


class ExceptionAliasRegressionTest(unittest.TestCase):
    """Responsibilities: _exception alias behavior_, _duplicate translation detection_."""

    def test_collects_error_context_suppression_through_none_alias(self) -> None:
        """Responsibilities: _exception cause alias diagnostics_."""
        source = (
            "try:\n"
            "    int('invalid')\n"
            "except ValueError:\n"
            "    cause = None\n"
            "    alias = cause\n"
            "    raise RuntimeError('invalid input') from alias\n"
        )
        python_ast_test_helper = PythonAstAdapterTestHelper()
        collector = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        self.assertEqual(
            [issue["kind"] for issue in collector.coding_issues() if issue["kind"] == "error-context-loss"],
            ["error-context-loss"],
        )

    def test_ignores_none_alias_overwritten_with_an_exception(self) -> None:
        """Responsibilities: _exception cause reassignment_."""
        source = (
            "try:\n"
            "    int('invalid')\n"
            "except ValueError as error:\n"
            "    cause = None\n"
            "    cause = error\n"
            "    raise RuntimeError('invalid input') from cause\n"
        )
        python_ast_test_helper = PythonAstAdapterTestHelper()
        collector = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        self.assertEqual(
            [issue["kind"] for issue in collector.coding_issues() if issue["kind"] == "error-context-loss"],
            [],
        )

    def test_project_factory_named_tuple_is_not_typing_factory(self) -> None:
        """Responsibilities: _project callable origin_."""
        source = """
from domain.builders import NamedTuple as build
import domain.schema as schema
result = build("invoice", [])
result_type: schema.Tuple[int]
service.NamedTuple("invoice", [])
"""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = [issue["kind"] for issue in tree.coding_issues()]

        self.assertNotIn("python-type-factory", issues)
        self.assertNotIn("tuple-type", issues)

    def test_distinct_error_receivers_and_keywords_are_not_duplicates(self) -> None:
        """Responsibilities: _error translation identity_."""
        source = """
def handle():
    try:
        operation()
    except Exception as error:
        if use_billing:
            raise billing.DomainError(code=1) from error
        raise shipping.DomainError(code=2) from error
"""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = [issue["kind"] for issue in tree.coding_issues()]

        self.assertNotIn("duplicate-error-translation", issues)

    def test_identical_error_translations_remain_duplicates(self) -> None:
        """Responsibilities: _identical exception translation result_."""
        source = """
def handle():
    try:
        operation()
    except Exception as error:
        if use_primary:
            raise DomainError(code=1) from error
        raise DomainError(code=1) from error
"""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = [issue["kind"] for issue in tree.coding_issues()]

        self.assertIn("duplicate-error-translation", issues)

    def test_equivalent_error_translations_resolve_local_message_aliases(self) -> None:
        """Responsibilities: _equivalent translated error detection_."""
        source = """def load_record():
    try:
        read_record()
    except ValueError:
        if should_retry():
            retry_message = "record could not be loaded"
            raise RuntimeError(retry_message)
        fallback_message = "record could not be loaded"
        raise RuntimeError(fallback_message)
"""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = [issue["kind"] for issue in tree.coding_issues()]

        self.assertIn("duplicate-error-translation", issues)

    def test_reassigned_exception_alias_uses_current_binding(self) -> None:
        """Responsibilities: _exception alias reassignment_."""
        source = """
Caught = Exception
Caught = ValueError
try:
    operation()
except Caught:
    recover()
"""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = [issue["kind"] for issue in tree.coding_issues()]

        self.assertNotIn("broad-except", issues)

    def test_exception_aliases_are_isolated_between_functions(self) -> None:
        """Responsibilities: _lexical exception alias ownership_."""
        source = """
def broad_handler():
    Caught = Exception
    try:
        operation()
    except Caught:
        recover()

def narrow_handler():
    Caught = ValueError
    try:
        operation()
    except Caught:
        recover()
"""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = [issue["kind"] for issue in tree.coding_issues()]

        self.assertEqual(issues.count("broad-except"), 1)

    def test_exception_tuple_alias_replacement_drops_multiplicity(self) -> None:
        """Responsibilities: _exception tuple alias lifecycle_."""
        source = """
exceptions = (ValueError, TypeError)
try:
    operation()
except exceptions:
    recover()
exceptions = (ValueError,)
try:
    operation()
except exceptions:
    recover()
"""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = [issue["kind"] for issue in tree.coding_issues()]

        self.assertEqual(issues.count("python-multi-except"), 1)

    def test_tracks_exception_aliases_after_non_mutating_nodes(self) -> None:
        """Responsibilities: _exception alias dispatch filtering_."""
        source = (
            "if True:\n"
            "    marker = 1\n"
            "from builtins import Exception as BroadError\n"
            "def inspect():\n"
            "    alias = BroadError\n"
            "    try:\n"
            "        run()\n"
            "    except alias:\n"
            "        pass\n"
        )
        python_ast_test_helper = PythonAstAdapterTestHelper()
        collector = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        self.assertEqual(
            [issue["kind"] for issue in collector.coding_issues() if issue["kind"] == "broad-except"],
            ["broad-except"],
        )

    def test_collects_destructured_broad_exception_alias(self) -> None:
        """Responsibilities: _broad exception alias coverage_."""
        source = (
            "import builtins\n"
            "try:\n"
            "    raise ValueError\n"
            "except builtins.Exception:\n"
            "    pass\n"
            "exception_type, ignored = (builtins.Exception, None)\n"
            "try:\n"
            "    raise ValueError\n"
            "except exception_type:\n"
            "    pass\n"
        )
        python_ast_test_helper = PythonAstAdapterTestHelper()
        collector = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        broad_issues = [issue for issue in collector.coding_issues() if issue["kind"] == "broad-except"]
        self.assertEqual(len(broad_issues), 2)
