import ast
import unittest

from implementation.ast.callable_nodes.python_function_selector import (
    PythonFunctionSelector,
)
from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.imports.source_segments import SourceSegments
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.references.aliases.python_reference_aliases import PythonReferenceAliases
from implementation.references.data_models import PythonReferenceAliasState
from implementation.rules.call_analysis.python_unnecessary_undefined_check import (
    PythonUnnecessaryUndefinedCheck,
)
from implementation.rules.coding_issues.states.types import (
    UndefinedCheckStateOptions,
)
from implementation.rules.coding_issues.states.undefined_check_state import (
    UndefinedCheckState,
)
from implementation.rules.control_flow.python_expression_boundary import (
    PythonExpressionBoundary,
)
from implementation.rules.structure_issues import StructureIssues
from python_ast_adapter_test_helper import PythonAstAdapterTestHelper
from python_reference_test_support import PythonReferenceTestSupport

from tests.python.constants import (
    UNDEFINED_INDEX_SOURCE,
)


class PythonComponentsMetricsTest(unittest.TestCase):
    """Responsibilities: _AST component cache behavior_, _source metric collection_."""

    """Responsibilities: _Python AST components verification_."""

    def test_reuses_python_ast_node_index(self) -> None:
        """Responsibilities: _cached indexes verification_."""
        tree = ast.parse("value = 1")
        python_ast_node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        expected_nodes = list(ast.walk(tree))
        first_nodes = python_ast_node_index.nodes(tree)
        second_nodes = python_ast_node_index.nodes(tree)
        self.assertEqual(
            {
                "same_reference": first_nodes is second_nodes,
                "nodes": first_nodes,
            },
            {
                "same_reference": True,
                "nodes": expected_nodes,
            },
        )

    def test_coding_issue_timers_preserve_diagnostics(self) -> None:
        """Responsibilities: _coding issue timer stages_, _diagnostic preservation_."""
        python_ast_adapter_test_helper = PythonAstAdapterTestHelper()
        tree = python_ast_adapter_test_helper.python_ast_tree(
            'created = type("Generated", (), {})\n',
            ast.parse('created = type("Generated", (), {})\n'),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )

        issues = [issue["kind"] for issue in tree.coding_issues()]
        timings = tree.timings_data()

        self.assertEqual(
            {
                "dynamic_type": "dynamic-type" in issues,
                "proxy_analysis_timing": "coding-issues.proxy-analysis" in timings,
                "dispatch_overhead_timing": "coding-issues.rule-dispatch-overhead" in timings,
                "alias_preparation_timing": "coding-issues.prepare.container-aliases" in timings,
                "global_issue_timing": "coding-issues.global-issues" in timings,
                "global_collection_timing": "coding-issues.global-issues.collections" in timings,
                "collaborator_timing": "coding-issues.rule.concrete-collaborator-created-per-operation" in timings,
                "options_setup_timing": "coding-issues.setup.options" in timings,
                "components_setup_timing": "coding-issues.setup.components" in timings,
                "collector_setup_timing": "coding-issues.setup.collector" in timings,
            },
            {
                "dynamic_type": True,
                "proxy_analysis_timing": True,
                "dispatch_overhead_timing": True,
                "alias_preparation_timing": True,
                "global_issue_timing": True,
                "global_collection_timing": True,
                "collaborator_timing": True,
                "options_setup_timing": True,
                "components_setup_timing": True,
                "collector_setup_timing": True,
            },
        )

    def test_global_issue_assemblies_preserve_issue_and_timing_order(self) -> None:
        """Responsibilities: _global issue assembly order_, _collection and state timing_."""
        source = (
            "shared = {}\n"
            "def add():\n"
            "    shared.update({'value': 1})\n"
            "def clear():\n"
            "    shared.clear()\n"
            "def retry():\n"
            "    while True:\n"
            "        try:\n"
            "            request()\n"
            "        except Exception:\n"
            "            continue\n"
        )
        python_ast_adapter_test_helper = PythonAstAdapterTestHelper()
        tree = python_ast_adapter_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )

        issues = tree.coding_issues()
        timings = tree.timings_data()
        expected_timing_order = [
            "coding-issues.rule.finite-variant-mapping-is-incomplete.prepare",
            "coding-issues.rule.finite-variant-mapping-is-incomplete.analysis",
            "coding-issues.rule.finite-variant-mapping-is-incomplete",
            "coding-issues.rule.concrete-collaborator-created-per-operation.prepare",
            "coding-issues.rule.concrete-collaborator-created-per-operation.analysis",
            "coding-issues.rule.concrete-collaborator-created-per-operation",
            "coding-issues.rule.hidden-global-state",
            "coding-issues.rule.runtime-patching.prepare",
            "coding-issues.rule.runtime-patching.analysis",
            "coding-issues.rule.runtime-patching",
            "coding-issues.rule.temporal-coupling",
            "coding-issues.rule.duplicate-error-translation",
            "coding-issues.rule.unasserted-async-completion",
            "coding-issues.rule.retry-without-ownership",
        ]
        issue_details = [
            (issue["kind"], issue["line"], issue["name"])
            for issue in issues
            if issue["kind"] in {"hidden-global-state", "retry-without-ownership"}
        ]
        timing_order = [name for name in timings if name in expected_timing_order]

        self.assertEqual(
            {
                "issues": issue_details,
                "timings": timing_order,
            },
            {
                "issues": [
                    ("hidden-global-state", 0, "shared"),
                    ("retry-without-ownership", 6, ""),
                ],
                "timings": expected_timing_order,
            },
        )

    def test_collects_each_dynamic_type_diagnostic_once(self) -> None:
        """Responsibilities: _dynamic type diagnostics collection_."""
        source = 'first = type("GeneratedFirst", (), {})\nsecond = type("GeneratedSecond", (), {})\n'
        python_ast_adapter_test_helper = PythonAstAdapterTestHelper()
        tree = python_ast_adapter_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = tree.coding_issues()

        self.assertEqual(
            [issue["kind"] for issue in issues],
            ["dynamic-type", "dynamic-type"],
        )

    def test_reuses_root_children_for_subtree_index(self) -> None:
        """Responsibilities: _cached subtree indexes verification_."""
        tree = ast.parse("def build():\n    value = 1\n    return value\n")
        function_selector = PythonFunctionSelector(tree, PythonAstNodeIndex(PythonAstTraversalAdapter()))
        functions = function_selector.nodes()
        function = functions[0]
        expected_nodes = list(ast.walk(tree))
        expected_function_nodes = list(ast.walk(function))
        python_ast_node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        root_nodes = python_ast_node_index.nodes(tree)
        function_nodes = python_ast_node_index.nodes(function)
        self.assertEqual(
            {
                "root": root_nodes,
                "function": function_nodes,
            },
            {
                "root": expected_nodes,
                "function": expected_function_nodes,
            },
        )

    def test_children(self) -> None:
        """Responsibilities: _direct child cache_."""
        tree = ast.parse("def build():\n    value = 1\n    return value\n")
        function_selector = PythonFunctionSelector(tree, PythonAstNodeIndex(PythonAstTraversalAdapter()))
        functions = function_selector.nodes()
        function = functions[0]
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        children = node_index.children(function)
        cached_children = node_index.children(function)
        self.assertEqual(
            {
                "children": children,
                "cached_children": cached_children,
                "same_reference": children is cached_children,
            },
            {
                "children": list(ast.iter_child_nodes(function)),
                "cached_children": list(ast.iter_child_nodes(function)),
                "same_reference": True,
            },
        )

    def test_detects_reversed_branch_comparisons(self) -> None:
        """Responsibilities: _reversed branch comparison detection_."""
        source = """if kind == "a":
    return "a"
else:
    if "b" == kind:
        return "b"
"""
        tree = ast.parse(source)
        python_ast_node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        structure_issues = StructureIssues(python_ast_node_index)
        issues = structure_issues.repeated_branches(tree)

        self.assertEqual(issues, [{"line": 0}])

    def test_collects_first_undefined_check_from_indexed_source(self) -> None:
        """Responsibilities: _indexed undefined-check diagnostic_."""
        tree = ast.parse(UNDEFINED_INDEX_SOURCE)
        function_selector = PythonFunctionSelector(tree, PythonAstNodeIndex(PythonAstTraversalAdapter()))
        functions = function_selector.nodes()
        function = functions[0]
        support = PythonReferenceTestSupport()
        comparisons = support.comparisons(function)
        comparison = comparisons[0]

        aliases = PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter())
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        node_factory = PythonAstTraversalAdapter()
        builder = UndefinedCheckState(UndefinedCheckStateOptions({}, {}, aliases, node_index, node_factory))
        state = UndefinedCheckState(
            UndefinedCheckStateOptions(
                builder.bindings_for(tree),
                builder.fields_for(tree),
                aliases,
                node_index,
                node_factory,
            ),
        )
        undefined_check = PythonUnnecessaryUndefinedCheck(tree, state, node_factory)

        self.assertEqual(
            undefined_check.collect_checks(comparison),
            [{"line": 5, "kind": "unnecessary-undefined-check"}],
        )

    def test_collects_second_undefined_check_from_indexed_source(self) -> None:
        """Responsibilities: _indexed undefined-check diagnostic_."""
        tree = ast.parse(UNDEFINED_INDEX_SOURCE)
        function_selector = PythonFunctionSelector(tree, PythonAstNodeIndex(PythonAstTraversalAdapter()))
        functions = function_selector.nodes()
        function = functions[1]
        support = PythonReferenceTestSupport()
        comparisons = support.comparisons(function)
        comparison = comparisons[0]

        aliases = PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter())
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        node_factory = PythonAstTraversalAdapter()
        builder = UndefinedCheckState(UndefinedCheckStateOptions({}, {}, aliases, node_index, node_factory))
        state = UndefinedCheckState(
            UndefinedCheckStateOptions(
                builder.bindings_for(tree),
                builder.fields_for(tree),
                aliases,
                node_index,
                node_factory,
            ),
        )
        undefined_check = PythonUnnecessaryUndefinedCheck(tree, state, node_factory)

        self.assertEqual(
            undefined_check.collect_checks(comparison),
            [{"line": 8, "kind": "unnecessary-undefined-check"}],
        )

    def test_reuses_source_line_split_for_source_segments(self) -> None:
        """Responsibilities: _source segments verification_."""
        unicode_value = chr(0x0451) + chr(0x0436)
        source = "def build():\n    value = (\n        '" + unicode_value + "'\n    )\n"
        parsed_source = ast.parse(source)
        function_selector = PythonFunctionSelector(parsed_source, PythonAstNodeIndex(PythonAstTraversalAdapter()))
        functions = function_selector.nodes()
        source_function = functions[0]
        node = source_function.body[0]
        segments = SourceSegments(source, PythonAstTraversalAdapter())

        self.assertEqual(
            {
                "segment": segments.segment(node),
            },
            {"segment": ast.get_source_segment(source, node)},
        )

    def test_extracts_unicode_crlf_source_segments(self) -> None:
        """Responsibilities: _Unicode CRLF segment extraction_."""
        source = "def read():\r\n    return 'ё' + 'x'\r\n"
        parsed_source = ast.parse(source)
        function_selector = PythonFunctionSelector(parsed_source, PythonAstNodeIndex(PythonAstTraversalAdapter()))
        functions = function_selector.nodes()
        function = functions[0]
        statement = function.body[0]
        segments = SourceSegments(source, PythonAstTraversalAdapter())
        expected = ast.get_source_segment(source, statement)

        first = segments.segment(statement)
        second = segments.segment(statement)

        self.assertEqual([first, second], [expected, expected])

    def test_preserves_form_feed_source_segments(self) -> None:
        """Responsibilities: _form-feed AST segment parity_."""
        source = "def read():\r\n    return 'ё' +\f 'x'\r\n"
        parsed_source = ast.parse(source)
        function_selector = PythonFunctionSelector(parsed_source, PythonAstNodeIndex(PythonAstTraversalAdapter()))
        functions = function_selector.nodes()
        function = functions[0]
        statement = function.body[0]
        segments = SourceSegments(source, PythonAstTraversalAdapter())

        self.assertEqual(
            segments.segment(statement),
            ast.get_source_segment(source, statement),
        )

    def test_maps_utf8_byte_columns_to_unicode_character_columns(self) -> None:
        """Responsibilities: _UTF-8 byte-column conversion_."""
        unicode_value = chr(0x0451) + chr(0x0436)
        source = "value = '" + unicode_value + "'"
        segments = SourceSegments(source + "\n", PythonAstTraversalAdapter())

        first = segments.character_column(source, 9)
        second = segments.character_column(source, 11)

        self.assertEqual(
            [first, second],
            [9, 10],
        )

    def test_classifies_boolean_boundaries_without_rebuilding_operands(self) -> None:
        """Responsibilities: _Boolean boundary operand reuse_."""
        source = "flag == 0 or " + " or ".join(f"ready_{index}" for index in range(7))
        expression = ast.parse(source, mode="eval").body
        boundary = PythonExpressionBoundary(SourceSegments(source, PythonAstTraversalAdapter()))

        result = boundary.ungrouped(expression)

        self.assertTrue(result)
