import ast
import unittest

from implementation.ast.data_models import PythonAstAdapterSet
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.references.aliases.python_reference_aliases import PythonReferenceAliases
from implementation.references.data_models import PythonReferenceAliasState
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


class PythonBridgeProxySymbolTest(unittest.TestCase):
    """Responsibilities: _proxy forwarding classification_, _ordinary call exclusion_."""

    def test_proxy_analysis_reports_forwarding_behavior(self) -> None:
        """Responsibilities: _proxy forwarding classification_."""
        source = (
            "class Service:\n"
            "    def process_item(self, value: str) -> str:\n"
            "        return self._process_item(value=value)\n"
        )
        tree = ast.parse(source)
        ast_adapters = PythonAstAdapterSet(
            PythonAstTraversalAdapter(),
            PythonAstSourceAdapter(),
            PythonAstTraversalAdapter(),
            PythonPerfCounterAdapter(),
        )
        aliases = PythonProxyReceiverAliases(tree, ast_adapters.traversal)
        scope_index = PythonProxyCallableScopeIndex(ast_adapters.traversal)
        scope_index.index(tree)
        module_api_index = PythonProxyCallableModuleApiIndex(ast_adapters.traversal)
        module_api_index.index(tree)
        analyzer = PythonProxyCallableAnalyzer(
            PythonProxyCallableAnalyzerOptions(
                syntax=PythonProxyCallableSyntax(),
                receiver_aliases=aliases,
                node_factory=ast_adapters.node_factory,
                scope_index=scope_index,
                module_api_index=module_api_index,
            ),
        )
        findings = [finding for node in ast.walk(tree) for finding in analyzer.analyze(node)]
        kinds = [finding["kind"] for finding in findings]

        self.assertEqual(kinds, ["proxy-callable"])

    def test_proxy_analysis_ignores_unrelated_helper_calls(self) -> None:
        """Responsibilities: _ordinary helper call exclusion_."""
        source = (
            "class Service:\n"
            "    def process_item(self, value: str) -> str:\n"
            "        return format_item(value=value)\n"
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
        analyzer = PythonProxyCallableAnalyzer(
            PythonProxyCallableAnalyzerOptions(
                syntax=PythonProxyCallableSyntax(),
                receiver_aliases=PythonProxyReceiverAliases(tree, ast_adapters.traversal),
                node_factory=ast_adapters.node_factory,
                scope_index=scope_index,
                module_api_index=module_api_index,
            ),
        )
        findings = [finding for node in ast.walk(tree) for finding in analyzer.analyze(node)]

        self.assertEqual(findings, [])
