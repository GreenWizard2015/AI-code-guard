import ast
import unittest

from implementation.ast.callable_nodes.python_function_selector import PythonFunctionSelector
from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.references.aliases.python_container_assembly import PythonContainerAssembly
from implementation.references.aliases.python_reference_aliases import PythonReferenceAliases
from implementation.references.data_models import PythonReferenceAliasState
from implementation.references.test_assertions.data_models import PythonTestAssertionAliasOptions
from implementation.references.test_assertions.python_test_assertion_aliases import PythonTestAssertionAliases
from python_ast_adapter_test_helper import PythonAstAdapterTestHelper
from python_collector_fixture_factory import PythonCollectorFixtureOptionsFactory

from tests.python.constants import (
    ANNOTATED_CLASS_ALIAS_SOURCE,
    LOCAL_CLASS_ALIAS_SOURCE,
    REPEATED_CALL_SOURCE,
)


class PythonCallRulesTest(unittest.TestCase):
    """Responsibilities: _alias rules_, _rule diagnostics_."""

    """Responsibilities: _Python alias rules_."""

    def test_annotated_class_init_alias(self) -> None:
        """Responsibilities: _annotated class initializer aliases_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        python_ast_tree = python_ast_test_helper.python_ast_tree
        parser = python_ast_tree(
            ANNOTATED_CLASS_ALIAS_SOURCE,
            ast.parse(ANNOTATED_CLASS_ALIAS_SOURCE),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = parser.coding_issues()

        self.assertEqual(sum(issue["kind"] == "python-direct-class-init" for issue in issues), 1)

    def test_local_class_init_alias(self) -> None:
        """Responsibilities: _local class initializer aliases_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        python_ast_tree = python_ast_test_helper.python_ast_tree
        parser = python_ast_tree(
            LOCAL_CLASS_ALIAS_SOURCE,
            ast.parse(LOCAL_CLASS_ALIAS_SOURCE),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = parser.coding_issues()

        self.assertEqual(sum(issue["kind"] == "python-direct-class-init" for issue in issues), 2)

    def test_nested_callable_container_resolution(self) -> None:
        """Responsibilities: _nested callable lookup diagnostics_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        python_ast_tree = python_ast_test_helper.python_ast_tree
        source = """class Base:
    def __init__(self, value: str) -> None:
        self.value = value

class Token:
    def update(self, value: str) -> None:
        writers = {"state": {"field": object.__setattr__}}
        writers["state"]["field"](self, "value", value)

class Child(Base):
    def __init__(self, value: str) -> None:
        initializers = {"base": {"init": Base.__init__}}
        initializers["base"]["init"](self, value)
"""
        tree = python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        issues = tree.coding_issues()

        self.assertEqual(
            {
                "object_setattr": sum(issue["kind"] == "python-object-setattr" for issue in issues),
                "direct_class_init": sum(issue["kind"] == "python-direct-class-init" for issue in issues),
            },
            {"object_setattr": 1, "direct_class_init": 1},
        )

    def test_reports_dynamic_assignment_through_super_setattr(self) -> None:
        """Responsibilities: _inherited reflective mutation detection_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        python_ast_tree = python_ast_test_helper.python_ast_tree
        source = """class UserRecord:
    def update_field(self, field_name: str, value: str) -> None:
        super().__setattr__(field_name, value)
"""
        tree = python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        issues = tree.coding_issues()

        self.assertIn("python-object-setattr", [issue["kind"] for issue in issues])

    def test_callable_probe_alias_controls_an_interface_branch(self) -> None:
        """Responsibilities: _callable capability analysis_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        python_ast_tree = python_ast_test_helper.python_ast_tree
        source = """from collections.abc import Callable
from typing import Protocol

class ClientContract(Protocol):
    run: Callable[[], None] | None

def invoke_if_supported(client: ClientContract) -> None:
    supports_run = callable(client.run)
    if supports_run:
        client.run()

def invoke_after_reset(client: ClientContract) -> None:
    supports_run = callable(client.run)
    supports_run = False
    if supports_run:
        client.run()

def invoke_after_destructuring(client: ClientContract) -> None:
    supports_run = callable(client.run)
    supports_run, unused = False, True
    if supports_run:
        client.run()

def observe_capability(client: ClientContract) -> None:
    supports_run = callable(client.run)
    print(supports_run)
"""
        tree = python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        issues = tree.coding_issues()

        self.assertEqual(
            sum(issue["kind"] == "callable-feature-detection" for issue in issues),
            1,
        )

    def test_repeated_analysis_preserves_call_issues(self) -> None:
        """Responsibilities: _issue stability_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        python_ast_tree = python_ast_test_helper.python_ast_tree
        parser = python_ast_tree(
            REPEATED_CALL_SOURCE,
            ast.parse(REPEATED_CALL_SOURCE),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        first = parser.coding_issues()
        second = parser.coding_issues()

        self.assertEqual(second, first)

    def test_container_state_access_is_stable(self) -> None:
        """Responsibilities: _container state stability_."""
        tree = ast.parse(
            """\
def exercise(self):
    methods = {"assert": self.assertEqual}
    methods["assert"](1, 1)
""",
        )
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        node_index.nodes(tree)
        fixture_factory = PythonCollectorFixtureOptionsFactory()
        container_assembly = fixture_factory.container_assembly(node_index)
        container_aliases = container_assembly.container_aliases()
        container_aliases.state().scope().configure_scope_tree(tree)
        state = container_aliases.state()
        assembly = PythonContainerAssembly(
            container_aliases,
            container_aliases.container_values(),
            container_aliases.container_keys(),
        )
        rebuilt_aliases = assembly.container_aliases()
        self.assertEqual(
            {
                "state_access_is_stable": state is rebuilt_aliases.state(),
                "scope_is_configured": state.scope().current_scope() == "module",
            },
            {"state_access_is_stable": True, "scope_is_configured": True},
        )

    def test_assertion_call_resolves_through_local_container_alias(self) -> None:
        """Responsibilities: _assertion alias result_."""
        tree = ast.parse(
            """\
def exercise(self):
    methods = {"assert": self.assertEqual}
    methods["assert"](1, 1)
""",
        )
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        node_index.nodes(tree)
        fixture_factory = PythonCollectorFixtureOptionsFactory()
        container_assembly = fixture_factory.container_assembly(node_index)
        container_aliases = container_assembly.container_aliases()
        container_aliases.state().scope().configure_scope_tree(tree)
        function_selector = PythonFunctionSelector(tree, node_index)
        function_nodes = function_selector.nodes()
        function_node = function_nodes[0]
        options = PythonTestAssertionAliasOptions(
            function_node,
            node_index,
            container_aliases,
            container_aliases.container_keys(),
            container_aliases.container_values(),
            PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter()),
        )
        aliases = PythonTestAssertionAliases(options)
        self.assertTrue(aliases.assertion_alias_present())
