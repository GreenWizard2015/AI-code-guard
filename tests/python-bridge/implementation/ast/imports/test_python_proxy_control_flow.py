import ast
import unittest

from implementation.ast.data_models import PythonAstAdapterSet
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.rules.call_analysis.proxy.python_proxy_callable_analyzer import (
    PythonProxyCallableAnalyzer,
)
from implementation.rules.call_analysis.proxy.types import PythonProxyCallableAnalyzerOptions
from implementation.rules.call_analysis.proxy.python_proxy_callable_scope_index import (
    PythonProxyCallableScopeIndex,
)
from implementation.rules.call_analysis.proxy.python_proxy_callable_module_api_index import (
    PythonProxyCallableModuleApiIndex,
)
from implementation.rules.call_analysis.proxy.python_proxy_callable_syntax import (
    PythonProxyCallableSyntax,
)
from implementation.rules.call_analysis.python_proxy_receiver_aliases import (
    PythonProxyReceiverAliases,
)
from python_perf_counter_adapter import PythonPerfCounterAdapter

from tests.python.constants import EDGE_SOURCE


class PythonProxyControlFlowTest(unittest.TestCase):
    """Responsibilities: _proxy control-flow classification_, _ordinary call exclusion_."""

    def test_proxy_calls_are_detected_in_edge_source(self) -> None:
        """Responsibilities: _proxy call detection_."""
        tree = ast.parse(EDGE_SOURCE)
        ast_adapters = PythonAstAdapterSet(
            PythonAstTraversalAdapter(),
            PythonAstSourceAdapter(),
            PythonAstTraversalAdapter(),
            PythonPerfCounterAdapter(),
        )
        scope_index = PythonProxyCallableScopeIndex(ast_adapters.traversal)
        scope_index.index(tree)
        module_api_index = PythonProxyCallableModuleApiIndex(ast_adapters.traversal)
        module_api_index.index(tree)
        proxy_analyzer = PythonProxyCallableAnalyzer(
            PythonProxyCallableAnalyzerOptions(
                syntax=PythonProxyCallableSyntax(),
                receiver_aliases=PythonProxyReceiverAliases(tree, ast_adapters.traversal),
                node_factory=ast_adapters.node_factory,
                scope_index=scope_index,
                module_api_index=module_api_index,
            ),
        )
        proxy_count = sum(len(proxy_analyzer.analyze(node)) for node in ast.walk(tree))

        self.assertEqual(proxy_count, 2)

    def test_ordinary_helper_call_is_not_classified_as_proxy(self) -> None:
        """Responsibilities: _helper call exclusion_."""
        source = (
            "class Service:\n"
            "    def process_item(self, value: str) -> str:\n"
            "        if value:\n"
            "            return format_item(value=value)\n"
            "        return value\n"
        )
        tree = ast.parse(source)
        ast_adapters = PythonAstAdapterSet(
            PythonAstTraversalAdapter(),
            PythonAstSourceAdapter(),
            PythonAstTraversalAdapter(),
            PythonPerfCounterAdapter(),
        )
        scope_index = PythonProxyCallableScopeIndex(ast_adapters.traversal)
        scope_index.index(tree)
        module_api_index = PythonProxyCallableModuleApiIndex(ast_adapters.traversal)
        module_api_index.index(tree)
        proxy_analyzer = PythonProxyCallableAnalyzer(
            PythonProxyCallableAnalyzerOptions(
                syntax=PythonProxyCallableSyntax(),
                receiver_aliases=PythonProxyReceiverAliases(tree, ast_adapters.traversal),
                node_factory=ast_adapters.node_factory,
                scope_index=scope_index,
                module_api_index=module_api_index,
            ),
        )
        findings = [finding for node in ast.walk(tree) for finding in proxy_analyzer.analyze(node)]

        self.assertEqual(findings, [])
