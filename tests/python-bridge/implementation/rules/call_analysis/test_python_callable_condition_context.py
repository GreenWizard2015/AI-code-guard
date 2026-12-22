import ast
import unittest

from python_perf_counter_adapter import PythonPerfCounterAdapter
from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.data_models import PythonAstAdapterSet
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.rules.call_analysis.aliases.python_callable_condition_context import (
    PythonCallableConditionContext,
)
from implementation.rules.call_analysis.python_name_binding_index import (
    PythonNameBindingIndex,
)
from implementation.rules.coding_issues.python_coding_issue_component_context import (
    PythonCodingIssueComponentContext,
)
from implementation.rules.python_syntax.python_primary_call_assembly import (
    PythonPrimaryCallAssembly,
)
from python_collector_fixture_factory import PythonCollectorFixtureOptionsFactory
from python_reference_test_support import PythonReferenceTestSupport

class PythonCallableConditionContextTest(unittest.TestCase):
    """Responsibilities: _live condition aliases_, _enclosing test classification_."""

    def test_live_alias_in_condition_is_classified_from_ast(self) -> None:
        """Responsibilities: _live alias analysis result_."""
        tree = ast.parse(
            "def run(value):\n    enabled = callable(value)\n    if enabled:\n        perform()\n",
        )
        index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        nodes = index.nodes(tree)
        scopes = index.scopes(tree)
        parents = {id(child): parent for parent in nodes for child in ast.iter_child_nodes(parent)}
        support = PythonReferenceTestSupport()
        calls = support.call_nodes(tree)
        context = PythonCallableConditionContext(nodes, scopes, parents, PythonAstTraversalAdapter())

        call = next(node for node in calls if ast.unparse(node).startswith("callable("))
        result = context.contains_callable_condition(call)
        self.assertEqual(
            result,
            True,
        )

    def test_reassigned_alias_does_not_classify_condition_call(self) -> None:
        """Responsibilities: _reassigned alias analysis result_."""
        tree = ast.parse(
            "def run(value):\n"
            "    enabled = callable(value)\n"
            "    enabled = False\n"
            "    if enabled:\n"
            "        perform()\n",
        )
        index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        nodes = index.nodes(tree)
        scopes = index.scopes(tree)
        parents = {id(child): parent for parent in nodes for child in ast.iter_child_nodes(parent)}
        support = PythonReferenceTestSupport()
        calls = support.call_nodes(tree)
        context = PythonCallableConditionContext(nodes, scopes, parents, PythonAstTraversalAdapter())

        call = next(node for node in calls if ast.unparse(node).startswith("callable("))
        result = context.contains_callable_condition(call)
        self.assertEqual(
            result,
            False,
        )

    def test_test_function_classification_uses_enclosing_function(self) -> None:
        """Responsibilities: _test function analysis result_."""
        tree = ast.parse(
            "def test_feature():\n    verify()\ndef helper():\n    verify()\n",
        )
        index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        nodes = index.nodes(tree)
        scopes = index.scopes(tree)
        parents = {id(child): parent for parent in nodes for child in ast.iter_child_nodes(parent)}
        context = PythonCallableConditionContext(nodes, scopes, parents, PythonAstTraversalAdapter())
        support = PythonReferenceTestSupport()
        expression_statements = support.expression_statements(tree)
        test_statement, helper_statement = expression_statements
        calls = [test_statement.value, helper_statement.value]

        self.assertEqual(
            [context.test_function(call) for call in calls],
            [True, False],
        )

    def test_condition_context_reuses_cached_ast_children(self) -> None:
        """Responsibilities: _cached AST child reuse_."""
        source_text = "def test_run():\n    if ready():\n        perform()\n"
        tree = ast.parse(source_text)
        options_factory = PythonCollectorFixtureOptionsFactory()
        options = options_factory.create(tree, ast.unparse(tree))
        ast_adapters = PythonAstAdapterSet(
            PythonAstTraversalAdapter(),
            PythonAstSourceAdapter(),
            PythonAstTraversalAdapter(),
            PythonPerfCounterAdapter(),
        )
        component_context = PythonCodingIssueComponentContext(options, ast_adapters, PythonPerfCounterAdapter())
        node_index = component_context.source().node_index
        first_nodes = node_index.nodes(tree)
        second_nodes = node_index.nodes(tree)

        self.assertIs(first_nodes, second_nodes)

    def test_assembled_condition_context_classifies_test_calls(self) -> None:
        """Responsibilities: _test callable classification_."""
        tree = ast.parse("def test_run():\n    if ready():\n        perform()\n")
        options_factory = PythonCollectorFixtureOptionsFactory()
        options = options_factory.create(tree, ast.unparse(tree))
        ast_adapters = PythonAstAdapterSet(
            PythonAstTraversalAdapter(),
            PythonAstSourceAdapter(),
            PythonAstTraversalAdapter(),
            PythonPerfCounterAdapter(),
        )
        component_context = PythonCodingIssueComponentContext(options, ast_adapters, PythonPerfCounterAdapter())
        node_index = component_context.source().node_index
        binding_index = PythonNameBindingIndex(tree, node_index)
        assembly = PythonPrimaryCallAssembly(component_context, binding_index)
        condition_context = assembly.condition_context()
        reference_support = PythonReferenceTestSupport()
        calls = reference_support.call_nodes(tree)

        self.assertEqual(
            [condition_context.test_function(call) for call in calls],
            [True, True],
        )
