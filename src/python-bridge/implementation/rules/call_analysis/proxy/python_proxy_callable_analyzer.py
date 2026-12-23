from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeFactoryAdapterProtocol
from implementation.protocols import (
    PythonProxyCallableDefinitionContract,
    PythonProxyCallableModuleApiIndexContract,
    PythonProxyCallableScopeIndexContract,
    PythonProxyCallableSyntaxContract,
)
from implementation.references.protocols import PythonProxyReceiverAliasesContract
from implementation.rules.call_analysis.proxy.python_proxy_forwarding_context import (
    PythonProxyForwardingContext,
)
from implementation.rules.call_analysis.proxy.protocols import (
    PythonProxyCallableAnalyzerOptionsContract,
)
from implementation.types import JsonObject


class PythonProxyCallableAnalyzer:
    """Responsibilities: _proxy callable detection_, _argument forwarding analysis_."""

    _node_factory: PythonAstNodeFactoryAdapterProtocol
    _module_api_index: PythonProxyCallableModuleApiIndexContract
    _receiver_aliases: PythonProxyReceiverAliasesContract
    _scope_index: PythonProxyCallableScopeIndexContract
    _syntax: PythonProxyCallableSyntaxContract

    def _statement_invocation(self, statement: ast.stmt) -> ast.AST:
        """Responsibilities: _statement invocation lookup_."""
        match statement:
            case ast.Expr(value=invocation):
                pass
            case ast.Return(value=invocation) if invocation is not None:
                pass
            case _:
                return self._node_factory.empty_node()
        match invocation:
            case ast.Await(value=awaited_invocation):
                return awaited_invocation
            case _:
                return invocation

    def _statement_forwards(self, statement: ast.stmt, arguments: ast.arguments) -> bool:
        """Responsibilities: _single statement forwarding_."""
        match self._statement_invocation(statement):
            case ast.Call() as invocation:
                forwarding = PythonProxyForwardingContext(
                    invocation,
                    arguments,
                    self._receiver_aliases,
                    self._syntax,
                )
                return forwarding.matches()
            case _:
                return False

    def _body_forwards(self, body: list[ast.stmt], arguments: ast.arguments) -> bool:
        """Responsibilities: _callable body forwarding_."""
        statements = body
        if statements:
            match statements[0]:
                case ast.Expr(value=ast.Constant(value=str())):
                    statements = statements[1:]
                case _:
                    pass
        if len(statements) != 1:
            return False
        return self._statement_forwards(statements[0], arguments)

    def _analyze_callable(self, definition: PythonProxyCallableDefinitionContract) -> list[JsonObject]:
        """Responsibilities: _named callable forwarding analysis_."""
        issues = self._module_api_index.module_api_issues(definition, self._scope_index)
        if self._module_api_index.adapter_implementation():
            return issues
        if definition.name.startswith("_"):
            return issues
        if not self._body_forwards(definition.body, definition.args):
            return issues
        return [*issues, {"line": definition.lineno - 1, "kind": "proxy-callable"}]

    def __init__(self, options: PythonProxyCallableAnalyzerOptionsContract) -> None:
        """Responsibilities: _proxy analyzer initialization_."""
        self._syntax = options.syntax
        self._receiver_aliases = options.receiver_aliases
        self._node_factory = options.node_factory
        self._scope_index = options.scope_index
        self._module_api_index = options.module_api_index

    def analyze(self, candidate: ast.AST) -> list[JsonObject]:
        """Responsibilities: _proxy callable analysis dispatch_."""
        match candidate:
            case ast.Lambda() as lambda_candidate:
                return self.analyze_lambda(lambda_candidate)
            case ast.FunctionDef() as definition:
                if self._syntax.property_decorated(definition):
                    return []
                return self._analyze_callable(definition)
            case ast.AsyncFunctionDef() as definition:
                if self._syntax.property_decorated(definition):
                    return []
                return self._analyze_callable(definition)
            case _:
                return []

    def analyze_lambda(self, lambda_candidate: ast.Lambda) -> list[JsonObject]:
        """Responsibilities: _proxy lambda analysis_."""
        if self._module_api_index.adapter_implementation():
            return []
        if not self._receiver_aliases.lambda_receiver(lambda_candidate):
            return []
        match lambda_candidate.body:
            case ast.Call() as invocation:
                pass
            case _:
                return []
        forwarding = PythonProxyForwardingContext(
            invocation,
            lambda_candidate.args,
            self._receiver_aliases,
            self._syntax,
        )
        if not forwarding.matches():
            return []
        return [{"line": lambda_candidate.lineno - 1, "kind": "proxy-lambda"}]
