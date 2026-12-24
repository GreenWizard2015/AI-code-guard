import ast
import unittest

from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from python_ast_adapter_test_helper import PythonAstAdapterTestHelper

from constants import BUILTINS_DICTIONARY_SOURCE


class PythonExceptionAliasRulesTest(unittest.TestCase):
    """Responsibilities: _exception-handler forms_, _broad exception aliases_."""

    def test_collects_broad_exception_singleton_tuple_alias(self) -> None:
        """Responsibilities: _broad singleton exception tuple_."""
        source = "errors = (Exception,)\ntry:\n    raise ValueError()\nexcept errors:\n    pass\n"
        helper = PythonAstAdapterTestHelper()
        collector = helper.python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        self.assertEqual(
            [issue["kind"] for issue in collector.coding_issues() if issue["kind"] == "broad-except"],
            ["broad-except"],
        )

    def test_collects_broad_exception_expanded_and_converted_aliases(self) -> None:
        """Responsibilities: _expanded broad exception aliases_."""
        source = (
            "errors = (Exception,)\n"
            "expanded = (*errors,)\n"
            "converted = tuple([Exception])\n"
            "try:\n"
            "    run()\n"
            "except expanded:\n"
            "    pass\n"
            "try:\n"
            "    run()\n"
            "except converted:\n"
            "    pass\n"
        )
        helper = PythonAstAdapterTestHelper()
        collector = helper.python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        broad_issues = [issue for issue in collector.coding_issues() if issue["kind"] == "broad-except"]
        self.assertEqual(len(broad_issues), 2)

    def test_self_referential_subscript_alias_does_not_recurse(self) -> None:
        """Responsibilities: _cyclic exception alias resolution_."""
        source = "def with_text(text_size, baseline):\n    text_size = (text_size[0], text_size[1] + baseline)\n"
        helper = PythonAstAdapterTestHelper()
        collector = helper.python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))

        issues = collector.coding_issues()
        issue_kinds = [issue["kind"] for issue in issues]
        self.assertNotIn("broad-except", issue_kinds)

    def test_collects_direct_converted_broad_exception(self) -> None:
        """Responsibilities: _exception alias_."""
        source = "try:\n    run()\nexcept tuple([Exception]):\n    pass\n"
        helper = PythonAstAdapterTestHelper()
        collector = helper.python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        self.assertIn("broad-except", [issue["kind"] for issue in collector.coding_issues()])

    def test_collects_dynamic_type_in_with_context(self) -> None:
        """Responsibilities: _context dynamic type_."""
        source = (
            "from contextlib import nullcontext\n"
            'with type("Session", (nullcontext,), {})("value") as session:\n'
            "    str(session)\n"
        )
        helper = PythonAstAdapterTestHelper()
        collector = helper.python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        self.assertIn("dynamic-type", [issue["kind"] for issue in collector.coding_issues()])

    def test_collects_dynamic_type_in_every_with_context(self) -> None:
        """Responsibilities: _all context dynamic types_."""
        source = (
            "from contextlib import nullcontext\n"
            'with nullcontext(), type("Session", (), {})("value"):\n'
            "    pass\n"
        )
        helper = PythonAstAdapterTestHelper()
        collector = helper.python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        self.assertEqual(
            [issue["kind"] for issue in collector.coding_issues() if issue["kind"] == "dynamic-type"],
            ["dynamic-type"],
        )

    def test_collects_dynamic_type_in_class_bases(self) -> None:
        """Responsibilities: _class base dynamic type_."""
        source = 'class Record(type("RecordBase", (), {})):\n'
        source += "    pass\n"
        helper = PythonAstAdapterTestHelper()
        collector = helper.python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        self.assertIn(
            "dynamic-type",
            [issue["kind"] for issue in collector.coding_issues()],
        )

    def test_collects_broad_except_star(self) -> None:
        """Responsibilities: _broad except-star_."""
        source = "try:\n    raise Exception()\nexcept* Exception:\n    pass\n"
        helper = PythonAstAdapterTestHelper()
        collector = helper.python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        self.assertEqual(
            [issue["kind"] for issue in collector.coding_issues() if issue["kind"] == "broad-except"],
            ["broad-except"],
        )

    def test_accepts_broad_exception_when_bound_error_is_used(self) -> None:
        """Responsibilities: _exception binding usage_."""
        source = (
            "try:\n"
            "    run()\n"
            "except Exception as error:\n"
            "    logger.error('operation failed: %s', error)\n"
            "try:\n"
            "    run()\n"
            "except Exception as cause:\n"
            "    raise RuntimeError('operation failed') from cause\n"
            "try:\n"
            "    run()\n"
            "except Exception as unused:\n"
            "    pass\n"
        )
        helper = PythonAstAdapterTestHelper()
        collector = helper.python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        issues = [issue for issue in collector.coding_issues() if issue["kind"] == "broad-except"]

        self.assertEqual([issue["line"] for issue in issues], [10])

    def test_collects_starred_exception_alias(self) -> None:
        """Responsibilities: _starred exception alias detection_."""
        source = (
            "exceptions = (ValueError, TypeError)\n"
            "try:\n"
            "    raise ValueError()\n"
            "except (*exceptions,):\n"
            "    pass\n"
        )
        helper = PythonAstAdapterTestHelper()
        collector = helper.python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        self.assertEqual(
            [issue["kind"] for issue in collector.coding_issues() if issue["kind"] == "python-multi-except"],
            ["python-multi-except"],
        )

    def test_collects_helper_exception_alias(self) -> None:
        """Responsibilities: _helper exception alias detection_."""
        source = (
            "def expected_errors() -> tuple[type[Exception], ...]:\n"
            "    return (TimeoutError, ValueError)\n"
            "\n"
            "try:\n"
            "    read_value()\n"
            "except expected_errors():\n"
            "    recover()\n"
        )
        helper = PythonAstAdapterTestHelper()
        collector = helper.python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        self.assertEqual(
            [issue["kind"] for issue in collector.coding_issues() if issue["kind"] == "python-multi-except"],
            ["python-multi-except"],
        )

    def test_list_exception_handlers(self) -> None:
        """Responsibilities: _exception handlers_."""
        source = (
            "try:\n"
            "    run()\n"
            "except tuple([ValueError, TypeError]):\n"
            "    pass\n"
            "errors = [ValueError, TypeError]\n"
            "try:\n"
            "    run()\n"
            "except (*errors,):\n"
            "    pass\n"
        )
        helper = PythonAstAdapterTestHelper()
        collector = helper.python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        self.assertEqual(
            [issue["kind"] for issue in collector.coding_issues() if issue["kind"] == "python-multi-except"],
            ["python-multi-except", "python-multi-except"],
        )

    def test_collects_sliced_exception_tuple_alias(self) -> None:
        """Responsibilities: _sliced exception sequence coverage_."""
        source = "errors = (ValueError, TypeError)\ntry:\n    run()\nexcept errors[:]:\n    pass\n"
        helper = PythonAstAdapterTestHelper()
        collector = helper.python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        self.assertIn(
            "python-multi-except",
            [issue["kind"] for issue in collector.coding_issues()],
        )

    def test_collects_exception_assignment_alias(self) -> None:
        """Responsibilities: _exception alias coverage_."""
        source = (
            "ExceptionAlias = Exception\n"
            "try:\n"
            "    value = 1\n"
            "except ExceptionAlias:\n"
            "    value = 2\n"
            "\n"
            "multi_exception, ignored = ((ValueError, TypeError), None)\n"
            "try:\n"
            "    value = 3\n"
            "except multi_exception:\n"
            "    value = 4\n"
            "\n"
            "import builtins as bi\n"
            "builtins_alias = bi\n"
            "try:\n"
            "    value = 3\n"
            "except builtins_alias.Exception:\n"
            "    value = 4\n"
        )
        helper = PythonAstAdapterTestHelper()
        collector = helper.python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        kinds = {issue["kind"] for issue in collector.coding_issues()}
        self.assertIn("broad-except", kinds)

    def test_collects_builtins_dictionary_aliases(self) -> None:
        """Responsibilities: _builtins dictionary alias coverage_."""
        helper = PythonAstAdapterTestHelper()
        collector = helper.python_ast_tree(
            BUILTINS_DICTIONARY_SOURCE,
            ast.parse(BUILTINS_DICTIONARY_SOURCE),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        kinds = [issue["kind"] for issue in collector.coding_issues()]
        self.assertEqual(
            {
                "broad": kinds.count("broad-except"),
                "instance": kinds.count("python-isinstance"),
                "static": kinds.count("python-static-method"),
            },
            {"broad": 1, "instance": 1, "static": 1},
        )
