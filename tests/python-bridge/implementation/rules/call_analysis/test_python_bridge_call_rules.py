import ast
import unittest

from data_models import CustomAstName
from python_perf_counter_adapter import PythonPerfCounterAdapter
from implementation.ast.data_models import PythonAstAdapterSet
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.rules.call_analysis.proxy.python_proxy_callable_analyzer import PythonProxyCallableAnalyzer
from implementation.rules.call_analysis.proxy.types import PythonProxyCallableAnalyzerOptions
from implementation.rules.call_analysis.proxy.python_proxy_callable_module_api_index import PythonProxyCallableModuleApiIndex
from implementation.rules.call_analysis.proxy.python_proxy_callable_scope_index import PythonProxyCallableScopeIndex
from implementation.rules.call_analysis.proxy.python_proxy_callable_syntax import PythonProxyCallableSyntax
from implementation.rules.call_analysis.python_proxy_receiver_aliases import PythonProxyReceiverAliases


class PythonBridgeCallRuleTest(unittest.TestCase):
    """Responsibilities: _proxy callable checks_, _receiver alias behavior_."""

    def test_keyword_proxy_forwarding(self) -> None:
        """Responsibilities: _keyword proxy forwarding verification_."""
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
        issues = [issue for node in ast.walk(tree) for issue in analyzer.analyze(node)]
        self.assertEqual([issue["kind"] for issue in issues], ["proxy-callable"])

    def test_proxy_target_accepts_ast_name_subclasses(self) -> None:
        """Responsibilities: _AST name subclass eligibility_."""
        function = CustomAstName(id="operation", ctx=ast.Load())
        invocation = ast.Call(func=function, args=[], keywords=[])
        tree = ast.Module(body=[], type_ignores=[])
        syntax = PythonProxyCallableSyntax()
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
                syntax=syntax,
                receiver_aliases=PythonProxyReceiverAliases(tree, ast_adapters.traversal),
                node_factory=ast_adapters.node_factory,
                scope_index=scope_index,
                module_api_index=module_api_index,
            ),
        )

        self.assertTrue(syntax.supported_target(invocation))
        self.assertEqual(analyzer.analyze(function), [])

    def test_proxy_receiver_reuses_parent_index(self) -> None:
        """Responsibilities: _proxy parent-index cache verification_."""
        tree = ast.parse("value = lambda item: self.handle(item)\n")
        aliases = PythonProxyReceiverAliases(tree, PythonAstTraversalAdapter())

        first = aliases.configure()
        second = aliases.configure()

        self.assertIs(first, second)

    def test_proxy_receiver_indexes_each_scope_once(self) -> None:
        """Responsibilities: _scope alias indexing_."""
        source = (
            "class Service:\n"
            "    def register(self):\n"
            "        first = lambda value: self.handle(value)\n"
            "        second = lambda value: self.handle(value)\n"
            "        third = lambda value: self.handle(value)\n"
        )
        tree = ast.parse(source)
        aliases = PythonProxyReceiverAliases(tree, PythonAstTraversalAdapter())
        results = [aliases.lambda_receiver(node) for node in ast.walk(tree)]

        matching_results = [result for result in results if result]
        self.assertEqual(len(matching_results), 3)
        self.assertTrue(all(matching_results))

    def test_keyword_only_proxy_forwarding(self) -> None:
        """Responsibilities: _keyword-only proxy forwarding verification_."""
        source = (
            "class Service:\n"
            "    def process_item(self, *, value: str) -> str:\n"
            "        return self._process_item(value=value)\n"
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
        issues = [issue for node in ast.walk(tree) for issue in analyzer.analyze(node)]
        self.assertEqual([issue["kind"] for issue in issues], ["proxy-callable"])

    def test_variadic_proxy_forwarding(self) -> None:
        """Responsibilities: _variadic proxy forwarding verification_."""
        source = (
            "class Service:\n"
            "    def process_items(self, *values: str) -> str:\n"
            "        return self._process_items(*values)\n"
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
        issues = [issue for node in ast.walk(tree) for issue in analyzer.analyze(node)]
        self.assertEqual([issue["kind"] for issue in issues], ["proxy-callable"])

    def test_rejects_proxy_callable_with_keyword_mapping_parameter(self) -> None:
        """Responsibilities: _keyword mapping forwarding rejection_."""
        source = "class Service:\n    def process(self, **options):\n        return self._process(**options)\n"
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
        issues = [issue for node in ast.walk(tree) for issue in analyzer.analyze(node)]

        self.assertEqual(issues, [])

    def test_rejects_keyword_expansion_as_forwarded_arguments(self) -> None:
        """Responsibilities: _expanded keyword forwarding rejection_."""
        source = "class Service:\n    def process(self, value):\n        return self._process(**value)\n"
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
        issues = [issue for node in ast.walk(tree) for issue in analyzer.analyze(node)]

        self.assertEqual(issues, [])

    def test_proxy_lambda_requires_matching_forwarded_arguments(self) -> None:
        """Responsibilities: _proxy lambda argument mapping_."""
        source = (
            "class Service:\n"
            "    def register(self):\n"
            "        valid = lambda value: self.dispatch(value)\n"
            "        invalid = lambda value: self.dispatch(other)\n"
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
        issues = [issue for node in ast.walk(tree) for issue in analyzer.analyze(node)]

        self.assertEqual([issue["kind"] for issue in issues], ["proxy-lambda"])

    def test_proxy_lambda_resolves_bound_method_alias(self) -> None:
        """Responsibilities: _bound callback alias verification_."""
        tree = ast.parse(
            "class Service:\n"
            "    def dispatch(self, value): return value\n"
            "    def callback(self):\n"
            "        dispatch = self.dispatch\n"
            "        return lambda value: dispatch(value)\n",
        )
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
        issues = [issue for node in ast.walk(tree) for issue in analyzer.analyze(node)]
        self.assertEqual([issue["kind"] for issue in issues], ["proxy-lambda"])
