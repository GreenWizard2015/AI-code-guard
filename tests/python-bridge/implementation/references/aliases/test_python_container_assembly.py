import ast
import unittest

from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.references.aliases.python_reference_aliases import PythonReferenceAliases
from implementation.references.data_models import PythonReferenceAliasState
from python_collector_fixture_factory import PythonCollectorFixtureOptionsFactory


class PythonContainerAssemblyCacheTest(unittest.TestCase):
    """Responsibilities: _container alias reuse_, _reference alias reuse_."""

    def test_container_aliases_reuse_scope_index_for_one_tree(self) -> None:
        """Responsibilities: _scope index reuse_."""
        tree = ast.parse("value = []\ndef read() -> None:\n    return None\n")
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        options_factory = PythonCollectorFixtureOptionsFactory()
        assembly = options_factory.container_assembly(node_index)
        aliases = assembly.container_aliases()
        aliases.observe_all([tree, *ast.walk(tree)], tree)
        values = aliases.container_values()
        name = ast.Name(id="value", ctx=ast.Load())
        first = values.container_values(name)
        second = values.container_values(name)

        self.assertEqual(first, second)

    def test_reference_aliases_reuse_collection_for_one_tree(self) -> None:
        """Responsibilities: _reference alias cache_."""
        tree = ast.parse("import package.module as alias\n")
        aliases = PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter())
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        nodes = node_index.nodes(tree)
        first = aliases.collect(tree, nodes)
        second = aliases.collect(tree, nodes)

        self.assertEqual(
            {"first": first, "second": second},
            {
                "first": [{"name": "alias", "target": "package.module"}],
                "second": [{"name": "alias", "target": "package.module"}],
            },
        )
