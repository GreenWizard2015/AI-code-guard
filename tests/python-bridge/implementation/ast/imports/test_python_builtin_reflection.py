from __future__ import annotations

import ast
import unittest

from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter

from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.references.aliases.python_container_alias_scope import PythonContainerAliasScope
from implementation.references.aliases.python_container_alias_state import (
    PythonContainerAliasState,
)
from implementation.references.aliases.python_container_aliases import (
    PythonContainerAliases,
)
from implementation.references.aliases.python_container_items import (
    PythonContainerItems,
)
from implementation.references.aliases.python_container_keys import PythonContainerKeys
from implementation.references.aliases.python_container_values import (
    PythonContainerValues,
)
from implementation.references.aliases.python_reference_aliases import PythonReferenceAliases
from implementation.references.data_models import PythonReferenceAliasState
from implementation.rules.call_analysis.reflection.python_builtin_reflection_names import (
    PythonBuiltinReflectionNames,
)
from python_collector_fixture_factory import PythonCollectorFixtureOptionsFactory


class PythonBuiltinReflectionTest(unittest.TestCase):
    """Responsibilities: _builtin reflection alias behavior_, _alias state lifecycle_."""

    def test_resolves_import_assignment_and_module_aliases(self) -> None:
        """Responsibilities: _builtin reflection resolution results_."""
        tree = ast.parse(
            "import builtins as runtime\n"
            "from builtins import getattr as lookup\n"
            "read_attribute = lookup\n"
            "inspect_attribute: object = runtime.getattr\n",
        )
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        state = PythonContainerAliasState(PythonContainerAliasScope(node_index))
        keys = PythonContainerKeys(state)
        items = PythonContainerItems(state, keys, PythonAstTraversalAdapter())
        container_aliases = PythonContainerAliases(state, keys, PythonContainerValues(state, keys, items, PythonAstTraversalAdapter()), items)
        reference_aliases = PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter())
        reflection_names = PythonBuiltinReflectionNames(container_aliases, reference_aliases)
        reflection_names.configure(tree, list(tree.body))
        expressions = [
            ast.Name(id="lookup", ctx=ast.Load()),
            ast.Name(id="read_attribute", ctx=ast.Load()),
            ast.Attribute(value=ast.Name(id="runtime", ctx=ast.Load()), attr="getattr", ctx=ast.Load()),
            ast.Name(id="inspect_attribute", ctx=ast.Load()),
        ]
        resolved_names = [reflection_names.resolve(expression, frozenset({"getattr"})) for expression in expressions]
        self.assertEqual(len(resolved_names), 4)
        self.assertTrue(all(name == "getattr" for name in resolved_names))

    def test_reconfiguration_drops_previous_aliases(self) -> None:
        """Responsibilities: _reflection alias reset result_."""
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        fixture_factory = PythonCollectorFixtureOptionsFactory()
        container_aliases = fixture_factory.container_assembly(node_index).container_aliases()
        reflection_names = PythonBuiltinReflectionNames(
            container_aliases,
            PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter()),
        )
        first_tree = ast.parse("from builtins import getattr as lookup")
        reflection_names.configure(first_tree, list(first_tree.body))
        before_reset = reflection_names.resolve(ast.Name(id="lookup", ctx=ast.Load()), frozenset({"getattr"}))
        reflection_names.configure(ast.parse("pass"), [])
        after_reset = reflection_names.resolve(ast.Name(id="lookup", ctx=ast.Load()), frozenset({"getattr"}))
        self.assertEqual((before_reset, after_reset), ("getattr", ""))
