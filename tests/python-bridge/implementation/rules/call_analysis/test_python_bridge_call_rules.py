import ast
import unittest

from data_models import CustomAstName
from implementation.ast.callable_nodes.python_function_selector import (
    PythonFunctionSelector,
)
from implementation.ast.callables.callable_statements import CallableStatements
from implementation.ast.callables.python_scoped_type_aliases import (
    PythonScopedTypeAliases,
)
from implementation.ast.callables.signature_analysis.callable_arguments import CallableArguments
from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.imports.source_segments import SourceSegments
from implementation.rules.call_analysis.proxy.python_proxy_callable_analyzer import (
    PythonProxyCallableAnalyzer,
)
from implementation.rules.call_analysis.proxy.python_proxy_callable_syntax import (
    PythonProxyCallableSyntax,
)
from implementation.rules.call_analysis.python_proxy_receiver_aliases import (
    PythonProxyReceiverAliases,
)
from implementation.rules.coding_issues.python_default_parameter_issues import (
    PythonDefaultParameterIssues,
)
from implementation.rules.control_flow.python_control_flow_issues import (
    PythonControlFlowIssues,
)
from implementation.rules.control_flow.python_terminal_branch_rules import (
    PythonTerminalBranchRules,
)
from implementation.rules.control_flow.types import PythonControlFlowOptions

from tests.python.constants import EDGE_SOURCE


class PythonBridgeCallRuleTest(unittest.TestCase):
    """Responsibilities: _invocation metadata_, _proxy boundaries_."""

    """Responsibilities: _Python AST outputs verification_."""

    def _python_ast_node_index(self) -> PythonAstNodeIndex:
        """Responsibilities: _AST index creation_."""
        return PythonAstNodeIndex()

    def test_callable_metadata(self) -> None:
        """Responsibilities: _callable metadata verification_."""
        parsed = ast.parse(
            "@classmethod\n"
            "def _build(self, value: Payload, /, limit: int = 1, *items: str, **options: object):\n"
            "    return value\n",
        )
        node_index = self._python_ast_node_index()
        function_selector = PythonFunctionSelector(parsed, node_index)
        functions = function_selector.nodes()
        function = functions[0]
        type_aliases = PythonScopedTypeAliases(parsed, node_index)
        type_aliases.collect()
        arguments = CallableArguments(node_index, type_aliases)
        statements = CallableStatements(node_index)
        metadata = arguments.for_callable(function).metadata(12)
        function_statement = function.body[0]
        statement_shape = statements.statement_node(function_statement)
        self.assertEqual(
            {
                "argument_count": metadata["argument_count"],
                "decorators": metadata["decorators"],
                "visibility": metadata["visibility"],
                "statement": statement_shape["kind"],
            },
            {
                "argument_count": 5,
                "decorators": ["classmethod"],
                "visibility": "private",
                "statement": "return",
            },
        )

    def test_keyword_proxy_forwarding(self) -> None:
        """Responsibilities: _keyword proxy forwarding verification_."""
        source = (
            "class Service:\n"
            "    def process_item(self, value: str) -> str:\n"
            "        return self._process_item(value=value)\n"
        )
        tree = ast.parse(source)
        analyzer = PythonProxyCallableAnalyzer(PythonProxyCallableSyntax(), PythonProxyReceiverAliases(tree))
        issues = [issue for node in ast.walk(tree) for issue in analyzer.analyze(node)]
        self.assertEqual([issue["kind"] for issue in issues], ["proxy-callable"])

    def test_proxy_target_accepts_ast_name_subclasses(self) -> None:
        """Responsibilities: _AST name subclass eligibility_."""
        function = CustomAstName(id="operation", ctx=ast.Load())
        invocation = ast.Call(func=function, args=[], keywords=[])
        tree = ast.Module(body=[], type_ignores=[])
        syntax = PythonProxyCallableSyntax()
        analyzer = PythonProxyCallableAnalyzer(syntax, PythonProxyReceiverAliases(tree))

        self.assertTrue(syntax.supported_target(invocation))
        self.assertEqual(analyzer.analyze(function), [])

    def test_proxy_receiver_reuses_parent_index(self) -> None:
        """Responsibilities: _proxy parent-index cache verification_."""
        tree = ast.parse("value = lambda item: self.handle(item)\n")
        aliases = PythonProxyReceiverAliases(tree)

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
        aliases = PythonProxyReceiverAliases(tree)
        results = [aliases.lambda_receiver(node) for node in ast.walk(tree)]

        self.assertEqual([result for result in results if result], [True, True, True])

    def test_keyword_only_proxy_forwarding(self) -> None:
        """Responsibilities: _keyword-only proxy forwarding verification_."""
        source = (
            "class Service:\n"
            "    def process_item(self, *, value: str) -> str:\n"
            "        return self._process_item(value=value)\n"
        )
        tree = ast.parse(source)
        analyzer = PythonProxyCallableAnalyzer(PythonProxyCallableSyntax(), PythonProxyReceiverAliases(tree))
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
        analyzer = PythonProxyCallableAnalyzer(PythonProxyCallableSyntax(), PythonProxyReceiverAliases(tree))
        issues = [issue for node in ast.walk(tree) for issue in analyzer.analyze(node)]
        self.assertEqual([issue["kind"] for issue in issues], ["proxy-callable"])

    def test_rejects_proxy_callable_with_keyword_mapping_parameter(self) -> None:
        """Responsibilities: _keyword mapping forwarding rejection_."""
        source = "class Service:\n    def process(self, **options):\n        return self._process(**options)\n"
        tree = ast.parse(source)
        analyzer = PythonProxyCallableAnalyzer(PythonProxyCallableSyntax(), PythonProxyReceiverAliases(tree))
        issues = [issue for node in ast.walk(tree) for issue in analyzer.analyze(node)]

        self.assertEqual(issues, [])

    def test_rejects_keyword_expansion_as_forwarded_arguments(self) -> None:
        """Responsibilities: _expanded keyword forwarding rejection_."""
        source = "class Service:\n    def process(self, value):\n        return self._process(**value)\n"
        tree = ast.parse(source)
        analyzer = PythonProxyCallableAnalyzer(PythonProxyCallableSyntax(), PythonProxyReceiverAliases(tree))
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
        analyzer = PythonProxyCallableAnalyzer(PythonProxyCallableSyntax(), PythonProxyReceiverAliases(tree))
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
        analyzer = PythonProxyCallableAnalyzer(PythonProxyCallableSyntax(), PythonProxyReceiverAliases(tree))
        issues = [issue for node in ast.walk(tree) for issue in analyzer.analyze(node)]
        self.assertEqual([issue["kind"] for issue in issues], ["proxy-lambda"])

    def test_assignment_control_flow(self) -> None:
        """Responsibilities: _assignment diagnostics verification_."""
        control = PythonControlFlowIssues(
            PythonControlFlowOptions(
                ast.parse(EDGE_SOURCE),
                EDGE_SOURCE.splitlines(),
                set(),
                self._python_ast_node_index(),
                PythonTerminalBranchRules(),
                SourceSegments(EDGE_SOURCE),
            ),
        )
        edge_tree = ast.parse(EDGE_SOURCE)
        default_parameters = PythonDefaultParameterIssues(edge_tree, self._python_ast_node_index())
        default_parameter_tree = ast.parse("def f(value=[], options={}): pass")
        default_parameter_function = default_parameter_tree.body[0]
        walrus_expression = ast.parse("(value := 1)", mode="eval").body
        walrus_issues = control.walrus_issues(walrus_expression)
        mutable_default_tree = ast.parse("def g(value=[1]): pass")
        mutable_default_function = mutable_default_tree.body[0]
        empty_default_count = len(default_parameters.complex_default_issues(default_parameter_function))
        mutable_default_count = len(default_parameters.complex_default_issues(mutable_default_function))
        self.assertEqual(
            [
                bool(walrus_issues),
                empty_default_count,
                mutable_default_count,
            ],
            [True, 0, 1],
        )
