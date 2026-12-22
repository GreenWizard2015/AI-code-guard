import ast
import unittest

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


class PythonModuleApiCallRuleTest(unittest.TestCase):
    """Responsibilities: _module API call detection_, _import binding resolution_."""

    def test_module_api_call_in_nested_function_is_reported_once(self) -> None:
        """Responsibilities: _nested API diagnostic uniqueness_."""
        tree = ast.parse(
            "import ast\n"
            "def outer():\n"
            "    def visit(candidate):\n"
            "        for child in ast.iter_child_nodes(candidate):\n"
            "            visit(child)\n"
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

        issues = [
            issue
            for node in ast.walk(tree)
            for issue in analyzer.analyze(node)
            if issue["kind"] == "module-api-adapter-protocol"
        ]

        self.assertEqual(
            issues,
            [{"line": 3, "kind": "module-api-adapter-protocol", "name": "ast"}],
        )

    def test_module_api_issue_includes_imported_module_name_and_ignores_constants(self) -> None:
        """Responsibilities: _module API import classification_."""
        tree = ast.parse(
            "from node.vm import runInContext, Context, UPPER_CAMEL_CASE\n"
            "def run():\n"
            "    runInContext('', Context())\n"
            "    UPPER_CAMEL_CASE()\n"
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

        issues = [
            issue
            for node in ast.walk(tree)
            for issue in analyzer.analyze(node)
            if issue["kind"] == "module-api-adapter-protocol"
        ]

        self.assertEqual(issues, [{"line": 2, "kind": "module-api-adapter-protocol", "name": "node.vm"}])

    def test_module_api_call_ignores_shadowed_import_bindings(self) -> None:
        """Responsibilities: _imported API shadow resolution_."""
        tree = ast.parse(
            "from json import loads\n"
            "def injected_decoder(loads, source):\n"
            "    return loads(source)\n"
            "def local_decoder(source):\n"
            "    loads = lambda value: value\n"
            "    return loads(source)\n"
            "def imported_decoder(source):\n"
            "    return loads(source)\n"
            "def imported_after_comprehension(values, source):\n"
            "    local_values = [value for loads in values]\n"
            "    return loads(source)\n"
            "def imported_in_comprehension_iter(values):\n"
            "    return [value for value in loads(values)]\n"
            "def comprehension_target_shadows_import(values):\n"
            "    return [loads(value) for loads in values]\n"
            "def local_named_expression_after_comprehension(values, source):\n"
            "    local_values = [(loads := value) for value in values]\n"
            "    return loads(source)\n"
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

        issues = [
            issue
            for node in ast.walk(tree)
            for issue in analyzer.analyze(node)
            if issue["kind"] == "module-api-adapter-protocol"
        ]

        self.assertEqual(
            {
                "first_imported_call": issues[0]["line"],
                "second_imported_call": issues[1]["line"],
                "third_imported_call": issues[2]["line"],
            },
            {
                "first_imported_call": 7,
                "second_imported_call": 10,
                "third_imported_call": 12,
            },
        )

    def test_module_api_shadow_index_visits_nested_later_statements(self) -> None:
        """Responsibilities: _nested binding shadow detection_."""
        tree = ast.parse(
            "from json import loads\n"
            "def decode(source):\n"
            "    if source:\n"
            "        loads = lambda value: value\n"
            "    return loads(source)\n"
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
        module_api_issues = [
            issue
            for node in ast.walk(tree)
            for issue in analyzer.analyze(node)
            if issue["kind"] == "module-api-adapter-protocol"
        ]

        self.assertEqual(module_api_issues, [])

    def test_module_api_global_declaration_ignores_enclosing_local_binding(self) -> None:
        """Responsibilities: _global API binding resolution_."""
        tree = ast.parse(
            "from json import loads\n"
            "def outer():\n"
            "    loads = lambda value: value\n"
            "    def decode(source):\n"
            "        global loads\n"
            "        return loads(source)\n"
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
        module_api_issues = [
            issue
            for node in ast.walk(tree)
            for issue in analyzer.analyze(node)
            if issue["kind"] == "module-api-adapter-protocol"
        ]

        self.assertEqual(
            module_api_issues,
            [{"line": 5, "kind": "module-api-adapter-protocol", "name": "json"}],
        )
