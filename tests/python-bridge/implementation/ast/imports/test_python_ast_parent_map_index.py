import ast
import unittest

from implementation.ast.callable_nodes.python_function_selector import PythonFunctionSelector
from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.ast.imports.python_ast_parent_map_index import PythonAstParentMapIndex


class PythonAstParentMapIndexTest(unittest.TestCase):
    """Responsibilities: _root-relative parent mapping_, _map cache identity_."""

    def test_reuses_root_parent_map_for_shared_consumers(self) -> None:
        """Responsibilities: _shared root parent-map cache_."""
        module = ast.parse("def run():\n    value = left + right\n")
        parent_maps = PythonAstParentMapIndex(PythonAstNodeIndex(PythonAstTraversalAdapter()))

        parent_map = parent_maps.parent_map(module)
        repeated_parent_map = parent_maps.parent_map(module)

        self.assertIs(repeated_parent_map, parent_map)

    def test_parent_map_includes_direct_root_children(self) -> None:
        """Responsibilities: _root-relative parent lookup_."""
        module = ast.parse("def run():\n    value = left + right\n")
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        function_selector = PythonFunctionSelector(module, node_index)
        functions = function_selector.nodes()
        function = functions[0]
        parent_maps = PythonAstParentMapIndex(node_index)

        parent_map = parent_maps.parent_map(module)
        self.assertIs(parent_map[function], module)

    def test_parent_map_excludes_parent_outside_requested_subtree(self) -> None:
        """Responsibilities: _subtree-relative parent lookup_."""
        module = ast.parse("def run():\n    value = left + right\n")
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        function_selector = PythonFunctionSelector(module, node_index)
        functions = function_selector.nodes()
        function = functions[0]
        parent_maps = PythonAstParentMapIndex(node_index)
        subtree_parent_map = parent_maps.parent_map(function)

        self.assertEqual(
            {
                "assignment_parent": subtree_parent_map[function.body[0]],
                "includes_module_parent": module in subtree_parent_map.values(),
            },
            {"assignment_parent": function, "includes_module_parent": False},
        )

    def test_parent_map_keeps_the_last_parent_for_shared_nodes(self) -> None:
        """Responsibilities: _shared parent selection_."""
        shared_name = ast.Name(id="value", ctx=ast.Load())
        first_expression = ast.Expr(value=shared_name)
        second_expression = ast.Expr(value=shared_name)
        module = ast.Module(body=[first_expression, second_expression], type_ignores=[])
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        node_index.nodes(module)
        parent_maps = PythonAstParentMapIndex(node_index)

        parent_map = parent_maps.parent_map(module)
        self.assertIs(parent_map[shared_name], second_expression)

    def test_all_parent_map_preserves_shared_parent_relationships(self) -> None:
        """Responsibilities: _shared parent graph preservation_."""
        shared_name = ast.Name(id="value", ctx=ast.Load())
        first_expression = ast.Expr(value=shared_name)
        second_expression = ast.Expr(value=shared_name)
        module = ast.Module(body=[first_expression, second_expression], type_ignores=[])
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        node_index.nodes(module)
        parent_maps = PythonAstParentMapIndex(node_index)

        all_parent_map = parent_maps.all_parent_map(module)

        self.assertEqual(all_parent_map[shared_name], [first_expression, second_expression])
