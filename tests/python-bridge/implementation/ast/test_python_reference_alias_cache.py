import ast
from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
import unittest

from python_ast_adapter_test_helper import PythonAstAdapterTestHelper

from implementation.python_json_adapter import PythonJsonAdapter


class PythonReferenceAliasCacheTest(unittest.TestCase):
    """Responsibilities: _cross-consumer alias reuse_, _per-source alias ownership_."""

    """Responsibilities: _Python reference alias cache_."""

    def test_shares_module_aliases_between_ast_consumers(self) -> None:
        """Responsibilities: _module alias consistency_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        tree = python_ast_test_helper.python_ast_tree(
            "import builtins as native\ncallback = native.getattr\n",
            ast.parse("import builtins as native\ncallback = native.getattr\n"),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        ast_data = tree.ast()
        tree_state = tree.analysis_state()
        source_tree = tree.tree()
        node_index = tree_state.core().source_dependencies().node_index()
        aliases = tree_state.imports().reference_aliases().collect(source_tree, node_index.nodes(source_tree))

        self.assertEqual(
            {"reported": ast_data["reference_aliases"], "aliases": aliases},
            {
                "reported": [
                    {"name": "native", "target": "builtins"},
                    {"name": "callback", "target": "native.getattr"},
                ],
                "aliases": [
                    {"name": "native", "target": "builtins"},
                    {"name": "callback", "target": "native.getattr"},
                ],
            },
        )

    def test_keeps_shared_aliases_owned_by_each_source(self) -> None:
        """Responsibilities: _source alias isolation_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        first = python_ast_test_helper.python_ast_tree(
            "from builtins import getattr as callback\n",
            ast.parse("from builtins import getattr as callback\n"),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        second = python_ast_test_helper.python_ast_tree(
            "from builtins import setattr as callback\n",
            ast.parse("from builtins import setattr as callback\n"),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        first_result = first.ast()
        second_result = second.ast()
        self.assertEqual(
            [first_result["reference_aliases"], second_result["reference_aliases"]],
            [[{"name": "callback", "target": "getattr"}], [{"name": "callback", "target": "setattr"}]],
        )

    def test_collects_annotated_type_alias_targets(self) -> None:
        """Responsibilities: _generic alias target resolution_."""
        source = (
            "from typing import TypeAlias as Alias\n"
            "from collections import UserList\n"
            "EntryList: Alias = UserList[str]\n"
        )
        python_ast_test_helper = PythonAstAdapterTestHelper()
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        ast_data = tree.ast()
        json_view = PythonJsonAdapter()
        json_view.read(ast_data["reference_aliases"])
        reference_aliases = json_view.array()
        self.assertIn(
            {"name": "EntryList", "target": "UserList[str]"},
            reference_aliases,
        )
