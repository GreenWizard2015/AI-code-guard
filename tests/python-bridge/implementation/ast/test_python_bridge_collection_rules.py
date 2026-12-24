import ast
import unittest

from implementation.ast.callable_nodes.python_function_selector import PythonFunctionSelector
from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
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
from python_ast_adapter_test_helper import PythonAstAdapterTestHelper
from python_collector_fixture_factory import PythonCollectorFixtureOptionsFactory
from python_parser_output import PythonParserOutput


class PythonBridgeCollectionRuleTest(unittest.TestCase):
    """Responsibilities: _collection alias behavior_, _collection rule diagnostics_."""

    """Responsibilities: _Python AST outputs verification_."""

    def test_multiple_result_shape_subscript(self) -> None:
        """Responsibilities: _subscript result shape verification_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        python_ast_tree = python_ast_test_helper.python_ast_tree
        source = 'value = result["structuredContent"]\n'
        parser = python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        issues = parser.coding_issues()
        kinds = {issue["kind"] for issue in issues}
        self.assertIn("multiple-result-shapes", kinds)

    def test_multiple_result_shape_mapping_get(self) -> None:
        """Responsibilities: _mapping response shape verification_."""
        source = (
            "def content_from_response(response: dict[str, str]) -> str:\n"
            '    structured_content = response.get("structuredContent")\n'
            "    if structured_content is not None:\n"
            "        return structured_content\n"
            '    return response.get("unwrap_tool_result", "")\n'
            "\n"
            "def ordinary_value(response: dict[str, str]) -> str:\n"
            '    return response.get("label", "")\n'
        )
        python_ast_test_helper = PythonAstAdapterTestHelper()
        python_ast_tree = python_ast_test_helper.python_ast_tree
        parser = python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))

        self.assertEqual(
            [issue["line"] for issue in parser.coding_issues() if issue["kind"] == "multiple-result-shapes"],
            [1, 4],
        )

    def test_container_point_lookup_returns_the_recorded_expression(self) -> None:
        """Responsibilities: _container point lookup result_."""
        state = PythonContainerAliasState(PythonContainerAliasScope(PythonAstNodeIndex(PythonAstTraversalAdapter())))
        keys = PythonContainerKeys(state)
        items = PythonContainerItems(state, keys, PythonAstTraversalAdapter())
        values = PythonContainerValues(state, keys, items, PythonAstTraversalAdapter())
        aliases = PythonContainerAliases(state, keys, values, items)
        assignment_target = ast.Name(id="registry", ctx=ast.Store())
        assigned_mapping = ast.Dict(
            keys=[ast.Constant(value="target"), ast.Constant(value="unused")],
            values=[
                ast.Name(id="resolved", ctx=ast.Load()),
                ast.Name(id="unused", ctx=ast.Load()),
            ],
        )
        aliases.observe(ast.Assign(targets=[assignment_target], value=assigned_mapping))
        expression = ast.Subscript(
            value=ast.Name(id="registry", ctx=ast.Load()),
            slice=ast.Constant(value="target"),
            ctx=ast.Load(),
        )
        result = values.container_value(expression)
        self.assertEqual(
            (result.found(), ast.unparse(result.expression_node())),
            (True, "resolved"),
        )

    def test_container_state_owns_recorded_alias_values(self) -> None:
        """Responsibilities: _container alias value ownership_."""
        state = PythonContainerAliasState(PythonContainerAliasScope(PythonAstNodeIndex(PythonAstTraversalAdapter())))
        item_map: dict[str, ast.AST] = {
            "target": ast.Name(id="resolved", ctx=ast.Load()),
        }
        state.record_alias("registry", "", item_map)
        item_map.clear()
        keys = PythonContainerKeys(state)
        items = PythonContainerItems(state, keys, PythonAstTraversalAdapter())
        lookup = items.item(ast.Name(id="registry", ctx=ast.Load()), "target")

        self.assertEqual((lookup.found(), ast.unparse(lookup.expression_node())), (True, "resolved"))

    def test_container_alias_observation_preserves_final_scope(self) -> None:
        """Responsibilities: _final container alias scope_."""
        source = """\
def first():
    registry = {"first": 1}
def last():
    return first.second.third.fourth
"""
        tree = ast.parse(source)
        index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        fixture_factory = PythonCollectorFixtureOptionsFactory()
        assembly = fixture_factory.container_assembly(index)
        aliases = assembly.container_aliases()
        aliases.observe_all([tree, *ast.walk(tree)], tree)
        last_scope_values = aliases.state().values("registry")

        self.assertEqual(list(last_scope_values), [])

    def test_container_alias_observation_keeps_prior_function_scope(self) -> None:
        """Responsibilities: _prior container alias scope_."""
        tree = ast.parse(
            "def first():\n    registry = {'first': 1}\ndef last():\n    return first.second.third.fourth\n",
        )
        index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        fixture_factory = PythonCollectorFixtureOptionsFactory()
        assembly = fixture_factory.container_assembly(index)
        aliases = assembly.container_aliases()
        aliases.observe_all([tree, *ast.walk(tree)], tree)
        function_selector = PythonFunctionSelector(tree, index)
        functions = function_selector.nodes()
        first_function = functions[0]
        first_assignment = first_function.body[0]
        aliases.state().scope().select_scope_node(first_assignment)
        first_scope_values = aliases.state().values("registry")

        self.assertEqual(list(first_scope_values), ["first"])

    def test_container_aliases_follow_local_scope(self) -> None:
        """Responsibilities: _local container alias scope_."""
        tree = ast.parse("def run():\n    value = 1\n")
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        state = PythonContainerAliasState(PythonContainerAliasScope(node_index))
        state.scope().configure_scope_tree(tree)
        function_selector = PythonFunctionSelector(tree, node_index)
        functions = function_selector.nodes()
        function = functions[0]
        assignment = function.body[0]
        state.scope().select_scope_node(assignment)
        state.record_alias("registry", "", {"local": assignment})
        local_values = list(state.values("registry"))

        self.assertEqual(local_values, ["local"])

    def test_container_aliases_follow_module_scope(self) -> None:
        """Responsibilities: _module container alias scope_."""
        tree = ast.parse("def run():\n    value = 1\n")
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        state = PythonContainerAliasState(PythonContainerAliasScope(node_index))
        state.scope().configure_scope_tree(tree)
        state.scope().select_scope_node(tree)
        state.record_alias("registry", "", {"module": tree})
        module_values = list(state.values("registry"))

        self.assertEqual(module_values, ["module"])

    def test_builtin_property_alias(self) -> None:
        """Responsibilities: _builtin property alias verification_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        python_ast_tree = python_ast_test_helper.python_ast_tree
        source = (
            "from builtins import property as prop\n"
            "\n"
            "class Service:\n"
            "    @prop\n"
            "    def value(self) -> int:\n"
            "        return 1\n"
        )
        parser = python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        issues = parser.coding_issues()
        kinds = {issue["kind"] for issue in issues}
        self.assertIn("python-property", kinds)

    def test_protocol_property_declaration_is_not_a_getter_implementation(self) -> None:
        """Responsibilities: _property contract classification verification_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        python_ast_tree = python_ast_test_helper.python_ast_tree
        source = (
            "from typing import Protocol\n"
            "\n"
            "class ValueContract(Protocol):\n"
            "    @property\n"
            "    def value(self) -> int: ...\n"
        )
        parser = python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        property_issues = [issue for issue in parser.coding_issues() if issue["kind"] == "python-property"]
        self.assertEqual(property_issues, [])

    def test_collects_single_item_array_state_issue(self) -> None:
        """Responsibilities: _array state indexing verification_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        python_ast_tree = python_ast_test_helper.python_ast_tree
        source = "def find_service() -> list[Service]:\n    return []\nservice = find_service()[0]\n"
        parser = python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        issues = parser.coding_issues()
        self.assertIn("single-item-array-state", {issue["kind"] for issue in issues})

    def test_collects_zero_index_and_single_value_unpacking_without_name_assumptions(self) -> None:
        """Responsibilities: _single-item indexing_, _single-item unpacking_."""
        source = (
            "def find_service() -> list[Service]:\n"
            "    return []\n"
            "service = find_service()[0]\n"
            "context, = payload.arguments\n"
            "entry, = payload.entries\n"
        )
        python_ast_test_helper = PythonAstAdapterTestHelper()
        parser = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issue_lines: list[int] = []
        for issue in parser.coding_issues():
            if issue["kind"] != "single-item-array-state":
                continue
            issue_output = PythonParserOutput(issue)
            issue_lines.append(issue_output.line())
        issue_lines.sort()
        self.assertEqual(
            {
                "count": len(issue_lines),
                "service_index": issue_lines[0],
                "context_unpacking": issue_lines[1],
                "entry_unpacking": issue_lines[2],
            },
            {"count": 3, "service_index": 2, "context_unpacking": 3, "entry_unpacking": 4},
        )

    def test_dispatches_node_rules_and_operator_precedence(self) -> None:
        """Responsibilities: _AST rule dispatch_, _precedence dispatch_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        python_ast_tree = python_ast_test_helper.python_ast_tree
        source = (
            "def values() -> list[int]:\n"
            "    return []\n"
            "selected = values()[0]\n"
            "combined = left + right * other\n"
        )
        parser = python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        kinds = {issue["kind"] for issue in parser.coding_issues()}

        self.assertIn("single-item-array-state", kinds)
        self.assertIn("mixed-arithmetic-precedence", kinds)

    def test_collects_single_item_array_state_alias(self) -> None:
        """Responsibilities: _array alias state verification_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        python_ast_tree = python_ast_test_helper.python_ast_tree
        source = (
            "def find_service() -> list[Service]:\n"
            "    return []\n"
            "services = find_service()\n"
            "service = services[0]\n"
            "items_alias, ignored = (find_service, None)\n"
            "candidate = items_alias()[0]\n"
        )
        parser = python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        issues = parser.coding_issues()
        self.assertEqual(
            [issue["line"] for issue in issues if issue["kind"] == "single-item-array-state"],
            [3, 5],
        )

    def test_indexes_alias_history_without_changing_latest_callable(self) -> None:
        """Responsibilities: _array alias history indexing_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        python_ast_tree = python_ast_test_helper.python_ast_tree
        source = (
            "def find_service() -> list[Service]:\n"
            "    return []\n"
            "def find_other() -> list[Service]:\n"
            "    return []\n"
            "def read() -> None:\n"
            "    services = find_service()\n"
            "    first = services[0]\n"
            "    services = find_other()\n"
            "    second = services[0]\n"
        )
        parser = python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        issues = parser.coding_issues()
        self.assertEqual(
            [issue["line"] for issue in issues if issue["kind"] == "single-item-array-state"],
            [6, 8],
        )
