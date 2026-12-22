import ast
import gc
import unittest
import weakref
from unittest.mock import Mock

from implementation.ast.adapter_protocols import PythonTimeAdapterProtocol
from implementation.ast.callables.python_coding_issue_node import PythonCodingIssueNode
from python_perf_counter_adapter import PythonPerfCounterAdapter
from implementation.ast.callables.python_coding_issue_timing import PythonCodingIssueTiming
from implementation.ast.callables.types import PythonRuleNodeDispatch
from implementation.data_models import PythonRuleStageEntry
from implementation.rules.constants import PYTHON_NODE_RULE_ANALYSIS_STAGE
from implementation.rules.protocols import PythonCodingIssueComponentsContract
from implementation.types import JsonObject


class PythonCodingIssueTimingTest(unittest.TestCase):
    """Responsibilities: _rule duration accumulation_, _independent stage totals_."""

    def test_completed_analysis_callback_can_be_released(self) -> None:
        """Responsibilities: _analysis callback lifetime_."""
        callback = Mock(return_value=[])
        callback_reference = weakref.ref(callback)
        timing = PythonCodingIssueTiming(lambda _node: [], callback, {}, PythonPerfCounterAdapter())
        del callback

        timing.finish_collection()
        gc.collect()

        self.assertIsNone(callback_reference())

    def test_measure_uses_the_injected_performance_counter(self) -> None:
        """Responsibilities: _injected performance timing_."""
        counter_readings = Mock(side_effect=[4.0, 4.25])
        elapsed_milliseconds = Mock(side_effect=lambda started_at: (counter_readings() - started_at) * 1000)
        performance_counter = Mock(
            spec=PythonTimeAdapterProtocol,
            perf_counter=counter_readings,
            elapsed_seconds=Mock(side_effect=lambda started_at: counter_readings() - started_at),
            milliseconds=Mock(side_effect=lambda elapsed_seconds: elapsed_seconds * 1000),
            elapsed_milliseconds=elapsed_milliseconds,
        )
        timing = PythonCodingIssueTiming(
            lambda _node: [],
            lambda _node, _dispatch: [],
            {},
            performance_counter,
        )

        with timing.measure("rule.sample"):
            pass

        self.assertEqual(timing.durations(), {"rule.sample": 250.0})

    def test_proxy_duration_uses_the_injected_performance_counter(self) -> None:
        """Responsibilities: _injected proxy timing_, _single proxy analysis_."""
        counter_readings = Mock(side_effect=[0.0, 1.0, 1.25, 2.0])
        elapsed_milliseconds = Mock(side_effect=lambda started_at: (counter_readings() - started_at) * 1000)
        performance_counter = Mock(
            spec=PythonTimeAdapterProtocol,
            perf_counter=counter_readings,
            elapsed_seconds=Mock(side_effect=lambda started_at: counter_readings() - started_at),
            milliseconds=Mock(side_effect=lambda elapsed_seconds: elapsed_seconds * 1000),
            elapsed_milliseconds=elapsed_milliseconds,
        )
        proxy_analysis = Mock(return_value=[{"kind": "proxy"}])
        dispatch = PythonRuleNodeDispatch([], checks_precedence=False, checks_proxy=True)
        timing = PythonCodingIssueTiming(
            proxy_analysis,
            lambda _node, _dispatch: [],
            {ast.FunctionDef: dispatch},
            performance_counter,
        )
        parsed_source = ast.parse("def target():\n    pass\n")
        node = parsed_source.body[0]
        proxy_issues: list[JsonObject] = []

        timing.collect([node], proxy_issues, [])

        durations = timing.durations()
        proxy_duration = durations["proxy-analysis"]

        self.assertEqual(
            (proxy_issues, proxy_analysis.call_count, proxy_duration),
            ([{"kind": "proxy"}], 1, 250.0),
        )

    def test_first_duration_initializes_the_stage_total(self) -> None:
        """Responsibilities: _initial stage duration_."""
        timing = PythonCodingIssueTiming(
            lambda _node: [], lambda _node, _dispatch: [], {}, PythonPerfCounterAdapter()
        )
        timing.add_duration("rule.sample", 1.25)

        self.assertEqual(timing.durations(), {"rule.sample": 1.25})

    def test_repeated_durations_accumulate_for_the_same_stage(self) -> None:
        """Responsibilities: _repeated stage duration totals_."""
        timing = PythonCodingIssueTiming(
            lambda _node: [], lambda _node, _dispatch: [], {}, PythonPerfCounterAdapter()
        )
        timing.add_duration("rule.sample", 1.25)
        timing.add_duration("rule.sample", 2.75)

        self.assertEqual(timing.durations(), {"rule.sample": 4.0})

    def test_duration_totals_remain_separate_by_stage(self) -> None:
        """Responsibilities: _stage duration ownership_."""
        timing = PythonCodingIssueTiming(
            lambda _node: [], lambda _node, _dispatch: [], {}, PythonPerfCounterAdapter()
        )
        timing.add_duration("rule.sample", 1.25)
        timing.add_duration("rule.other", 4.0)

        self.assertEqual(
            timing.durations(),
            {"rule.sample": 1.25, "rule.other": 4.0},
        )

    def test_node_analysis_reuses_the_dispatch_record_for_matching_nodes(self) -> None:
        """Responsibilities: _single node dispatch lookup_."""
        dispatch = PythonRuleNodeDispatch(
            [PythonRuleStageEntry(lambda _node: [], "rule.name")],
            checks_precedence=False,
        )
        collect_node = Mock(return_value=[])
        timing = PythonCodingIssueTiming(
            lambda _node: [], collect_node, {ast.Name: dispatch}, PythonPerfCounterAdapter()
        )
        name = ast.Name(id="value", ctx=ast.Load())
        constant = ast.Constant(value=1)
        timing.collect([name, constant], [], [])
        collected_nodes = [call.args[0] for call in collect_node.call_args_list]
        collected_dispatches = [call.args[1] for call in collect_node.call_args_list]

        self.assertEqual(
            {
                "nodes": [ast.unparse(node) for node in collected_nodes],
                "same_dispatch": collected_dispatches[0] is dispatch,
            },
            {"nodes": ["value"], "same_dispatch": True},
        )

    def test_combined_pass_preserves_proxy_and_rule_issue_order(self) -> None:
        """Responsibilities: _combined issue output ordering_."""
        proxy_analysis = Mock(return_value=[{"kind": "proxy"}])
        node_analysis = Mock(return_value=[{"kind": "rule"}])
        rule_dispatch = PythonRuleNodeDispatch(
            [PythonRuleStageEntry(lambda _node: [], "rule.name")],
            checks_precedence=False,
        )
        proxy_dispatch = PythonRuleNodeDispatch([], checks_precedence=False, checks_proxy=True)
        timing = PythonCodingIssueTiming(
            proxy_analysis,
            node_analysis,
            {ast.Name: rule_dispatch, ast.Lambda: proxy_dispatch, ast.FunctionDef: proxy_dispatch},
            PythonPerfCounterAdapter(),
        )
        nodes = list(ast.walk(ast.parse("def target():\n    return lambda: target\n")))
        proxy_issues: list[JsonObject] = []
        rule_issues: list[JsonObject] = []
        timing.collect(nodes, proxy_issues, rule_issues)
        proxy_nodes = [ast.unparse(call.args[0]) for call in proxy_analysis.call_args_list]
        rule_nodes = [ast.unparse(call.args[0]) for call in node_analysis.call_args_list]

        self.assertEqual(
            (proxy_nodes, rule_nodes, len(proxy_issues), len(rule_issues), set(timing.durations())),
            (
                ["def target():\n    return lambda: target", "lambda: target"],
                ["target"],
                2,
                1,
                {"proxy-analysis", PYTHON_NODE_RULE_ANALYSIS_STAGE, "rule-dispatch-overhead"},
            ),
        )

    def test_empty_rule_results_skip_diagnostic_timing_but_keep_stage_duration(self) -> None:
        """Responsibilities: _empty stage duration preservation_."""
        performance_counter = PythonPerfCounterAdapter()
        timing = PythonCodingIssueTiming(
            lambda _node: [], lambda _node, _dispatch: [], {}, performance_counter
        )
        components = Mock(spec=PythonCodingIssueComponentsContract)
        coding_issue_node = PythonCodingIssueNode(components, timing, performance_counter)
        empty_stage = Mock(return_value=[])
        node = ast.Constant(value=1)
        result = coding_issue_node.timed_stage(node, empty_stage, "rule.sample")
        stage_calls = [call.args[0] for call in empty_stage.call_args_list]

        self.assertEqual((result, stage_calls, set(timing.durations())), ([], [node], {"rule.sample"}))
