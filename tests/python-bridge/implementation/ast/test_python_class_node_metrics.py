import ast
import unittest

from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from python_ast_adapter_test_helper import PythonAstAdapterTestHelper


class PythonClassNodeMetricsTest(unittest.TestCase):
    """Responsibilities: _decorated class metrics_, _nested documentation metrics_."""

    def test_class_line_metric_excludes_documentation_without_body(self) -> None:
        """Responsibilities: _class line metrics_, _docstring line metrics_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        python_ast_tree = python_ast_test_helper.python_ast_tree
        source = '''\
@decorate
class Cache:
    """Class documentation.
    More documentation.
    """
    def load(self):
        """Method documentation.
        More documentation.
        """
        pass
    value = 1
'''

        module = ast.parse(source)
        class_tree = python_ast_tree(source, module, PythonAstNodeIndex(PythonAstTraversalAdapter()))
        class_nodes = class_tree.class_nodes()
        class_metrics = class_nodes[0]

        documented_source = 'class Empty:\n    """Documentation only."""\n'
        documented_module = ast.parse(documented_source)
        documented_tree = python_ast_tree(
            documented_source,
            documented_module,
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        documented_nodes = documented_tree.class_nodes()
        documented_metrics = documented_nodes[0]

        self.assertEqual(
            (class_metrics["lines"], documented_metrics["lines"]),
            (5, 0),
        )

    def test_class_line_metric_counts_executable_body_lines(self) -> None:
        """Responsibilities: _executable class line metrics_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        python_ast_tree = python_ast_test_helper.python_ast_tree
        source = '''\
class Cache:
    """Class documentation.
    Multiple lines are excluded.
    """
    first = 1
    second = 2
'''
        module = ast.parse(source)
        class_tree = python_ast_tree(source, module, PythonAstNodeIndex(PythonAstTraversalAdapter()))
        class_nodes = class_tree.class_nodes()
        class_metrics = class_nodes[0]

        self.assertEqual(class_metrics["lines"], 2)
