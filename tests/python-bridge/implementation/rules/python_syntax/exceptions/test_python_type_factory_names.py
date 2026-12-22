from __future__ import annotations

import ast
import unittest

from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.references.aliases.python_reference_aliases import PythonReferenceAliases
from implementation.references.data_models import PythonReferenceAliasState
from implementation.rules.python_syntax.decorators.python_decorator_alias_state import (
    PythonDecoratorAliasState,
)
from implementation.rules.python_syntax.exceptions.python_tuple_type_names import (
    PythonTupleTypeNames,
)
from implementation.rules.python_syntax.exceptions.python_type_factory_names import (
    PythonTypeFactoryNames,
)
from python_collector_fixture_factory import PythonCollectorFixtureOptionsFactory
from python_reference_test_support import PythonReferenceTestSupport

from tests.python.constants import TYPE_FACTORY_ALIAS_SOURCE


class PythonTypeFactoryAliasesTest(unittest.TestCase):
    """Responsibilities: _type factory import aliases_, _assignment alias resolution_."""

    def test_type_factory_alias(self) -> None:
        """Responsibilities: _type factory aliases verification_."""
        source = (
            TYPE_FACTORY_ALIAS_SOURCE
            + """
from typing import NamedTuple
def publish(record_type):
    return record_type
def build_record():
    return NamedTuple("Record", [])
def build_published_record():
    return publish(NamedTuple("PublishedRecord", []))
register(NamedTuple("RegisteredRecord", []))
"""
        )
        tree = ast.parse(source)
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        node_index.nodes(tree)
        fixture_factory = PythonCollectorFixtureOptionsFactory()
        container_assembly = fixture_factory.container_assembly(node_index)
        references = PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter())
        factory_names = PythonTypeFactoryNames(container_assembly, references)
        factory_names.configure(tree)
        reference_support = PythonReferenceTestSupport()
        call_nodes = reference_support.call_nodes(tree)
        matching_calls = [factory_names.matches(node.func) for node in call_nodes]
        self.assertEqual(sum(matching_calls), 7)

    def test_reassigned_factory_alias_is_not_reported(self) -> None:
        """Responsibilities: _factory alias reassignment result_."""
        source = """
from typing import TypedDict
Factory = TypedDict
Factory = build_value
Result = Factory("Result", {"value": str})
"""
        tree = ast.parse(source)
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        node_index.nodes(tree)
        fixture_factory = PythonCollectorFixtureOptionsFactory()
        container_assembly = fixture_factory.container_assembly(node_index)
        references = PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter())
        factory_names = PythonTypeFactoryNames(container_assembly, references)
        factory_names.configure(tree)
        reference_support = PythonReferenceTestSupport()
        call_nodes = reference_support.call_nodes(tree)
        matching_calls = [factory_names.matches(node.func) for node in call_nodes]
        self.assertEqual(matching_calls, [False])

    def test_decorator_alias_groups_keep_owned_members(self) -> None:
        """Responsibilities: _decorator alias ownership_."""
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        fixture_factory = PythonCollectorFixtureOptionsFactory()
        container_assembly = fixture_factory.container_assembly(node_index)
        aliases = container_assembly.container_aliases()
        references = PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter())
        state = PythonDecoratorAliasState(aliases, references, node_index)
        state.observe_module(
            ast.parse("from builtins import staticmethod as static_alias\n"),
        )
        alias_groups = state.aliases()
        alias_groups["static"].clear()
        observed_groups = state.aliases()

        self.assertIn("static_alias", observed_groups["static"])

    def test_indexes_static_descriptor(self) -> None:
        """Responsibilities: _static descriptor indexing_."""
        tree = ast.parse(
            "class Service:\n    def run(): pass\n    run = staticmethod(run)\n",
        )
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        fixture_factory = PythonCollectorFixtureOptionsFactory()
        assembly = fixture_factory.container_assembly(node_index)
        aliases = assembly.container_aliases()
        references = PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter())
        state = PythonDecoratorAliasState(aliases, references, node_index)
        state.observe_module(tree)
        support = PythonReferenceTestSupport()
        functions = support.function_nodes(tree)
        method = next(function for function in functions if function.name == "run")
        actual_kind = state.assigned_descriptors().kind(method)

        self.assertEqual(actual_kind, "static")

    def test_indexes_class_descriptor(self) -> None:
        """Responsibilities: _class descriptor indexing_."""
        tree = ast.parse(
            "class Service:\n    def run(cls): pass\n    run: object = classmethod(run)\n",
        )
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        fixture_factory = PythonCollectorFixtureOptionsFactory()
        assembly = fixture_factory.container_assembly(node_index)
        aliases = assembly.container_aliases()
        references = PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter())
        state = PythonDecoratorAliasState(aliases, references, node_index)
        state.observe_module(tree)
        support = PythonReferenceTestSupport()
        functions = support.function_nodes(tree)
        method = next(function for function in functions if function.name == "run")
        actual_kind = state.assigned_descriptors().kind(method)

        self.assertEqual(actual_kind, "class")

    def test_reassigned_descriptor_loses_its_kind(self) -> None:
        """Responsibilities: _descriptor reassignment_."""
        tree = ast.parse(
            "class Service:\n    def run(): pass\n    run = staticmethod(run)\n    run = replacement\n",
        )
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        fixture_factory = PythonCollectorFixtureOptionsFactory()
        assembly = fixture_factory.container_assembly(node_index)
        aliases = assembly.container_aliases()
        references = PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter())
        state = PythonDecoratorAliasState(aliases, references, node_index)
        state.observe_module(tree)
        support = PythonReferenceTestSupport()
        functions = support.function_nodes(tree)
        method = next(function for function in functions if function.name == "run")
        actual_kind = state.assigned_descriptors().kind(method)

        self.assertEqual(actual_kind, "")

    def test_tuple_type_aliases(self) -> None:
        """Responsibilities: _tuple type alias classification_."""
        tree = ast.parse(
            "from typing import Tuple as Pair\n"
            "import typing as types\n"
            "TupleAlias = Pair\n"
            "def parse(first: TupleAlias[int, str], second: types.Tuple[int, str], "
            "third: tuple[int, str]) -> None: pass\n",
        )
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        fixture_factory = PythonCollectorFixtureOptionsFactory()
        container_assembly = fixture_factory.container_assembly(node_index)
        tuple_names = PythonTupleTypeNames(
            container_assembly,
            PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter()),
            PythonAstTraversalAdapter(),
        )
        tuple_names.configure(tree)

        support = PythonReferenceTestSupport()
        annotations = support.argument_annotations(tree)

        annotation_results = [tuple_names.annotation(annotation) for annotation in annotations]
        self.assertEqual(len(annotation_results), 3)
        self.assertTrue(all(annotation_results))
