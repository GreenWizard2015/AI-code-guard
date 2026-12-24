import ast
import unittest

from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.references.aliases.python_reference_aliases import PythonReferenceAliases
from implementation.references.data_models import PythonReferenceAliasState


class PythonBridgeReferenceAliasTest(unittest.TestCase):
    """Responsibilities: _indexed alias resolution_, _module alias reuse_."""

    def test_reference_alias_resolution_keeps_first_alias_and_reuses_index(self) -> None:
        """Responsibilities: _indexed alias resolution verification_."""
        alias_state = PythonReferenceAliasState()
        aliases = PythonReferenceAliases(alias_state, PythonAstSourceAdapter())
        tree = ast.parse("import package.one as first\nimport package.two as second\n")
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        indexed_imports = node_index.children(tree)
        aliases.collect(tree, node_index.nodes(tree))
        alias_state.aliases.append({"name": "first", "target": "ignored"})

        self.assertEqual(
            {
                "indexed_imports": indexed_imports,
                "first": aliases.resolved_name("first", frozenset()),
                "second": aliases.resolved_name("second", frozenset()),
            },
            {
                "indexed_imports": tree.body,
                "first": "package.one",
                "second": "package.two",
            },
        )

    def test_resolves_a_single_module_alias_without_replacing_it(self) -> None:
        """Responsibilities: _single module alias resolution_."""
        alias_state = PythonReferenceAliasState()
        aliases = PythonReferenceAliases(alias_state, PythonAstSourceAdapter())
        tree = ast.parse("import package.module as local_module\n")
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        aliases.collect(tree, node_index.nodes(tree))

        self.assertEqual(aliases.resolved_name("local_module", frozenset()), "package.module")
