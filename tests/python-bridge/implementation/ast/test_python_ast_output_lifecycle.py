import ast
from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
import unittest

from python_ast_adapter_test_helper import PythonAstAdapterTestHelper

from python_parser_output import PythonParserOutput




class PythonAstOutputLifecycleTest(unittest.TestCase):
    """Responsibilities: _Python AST output contract_, _collector lifecycle_."""

    def test_ast_collection_can_be_repeated_with_the_same_result(self) -> None:
        """Responsibilities: _AST collection repeatability_."""
        source = "value = 1\n"
        python_ast_test_helper = PythonAstAdapterTestHelper()
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        first_result = tree.ast()
        second_result = tree.ast()

        self.assertEqual(first_result, second_result)

    def test_ast_output_contains_python_language_metadata(self) -> None:
        """Responsibilities: _Python AST metadata_."""
        source = "value = 1\n"
        python_ast_test_helper = PythonAstAdapterTestHelper()
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        parsed = tree.ast()
        output = PythonParserOutput(parsed)

        self.assertEqual(output.text("language"), "python")

    def test_parser_preserves_python_import_statement_kind(self) -> None:
        """Responsibilities: _Python import statement kinds_."""
        source = "import pkg\nfrom pkg import pkg\n"
        python_ast_test_helper = PythonAstAdapterTestHelper()
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        parsed = tree.ast()
        output = PythonParserOutput(parsed)
        imports = output.records("python_imports")

        self.assertEqual([item.text("kind") for item in imports], ["import", "from"])
