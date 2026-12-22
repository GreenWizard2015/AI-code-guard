from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeFactoryAdapterProtocol, PythonAstNodeIndexContract
from implementation.protocols import PythonProxyCallableAnalyzerContract
from implementation.protocols import (
	PythonProxyCallableModuleApiIndexContract,
	PythonProxyCallableScopeIndexContract,
)
from implementation.references.aliases.python_reference_aliases import PythonReferenceAliases
from implementation.references.data_models import PythonReferenceAliasState
from implementation.rules.call_analysis.proxy.python_proxy_callable_analyzer import (
    PythonProxyCallableAnalyzer,
)
from implementation.rules.call_analysis.proxy.types import (
    PythonProxyCallableAnalyzerOptions,
)
from implementation.rules.call_analysis.proxy.python_proxy_callable_module_api_index import (
    PythonProxyCallableModuleApiIndex,
)
from implementation.rules.call_analysis.proxy.python_proxy_callable_scope_index import (
    PythonProxyCallableScopeIndex,
)
from implementation.rules.call_analysis.proxy.python_proxy_callable_syntax import (
    PythonProxyCallableSyntax,
)
from implementation.rules.call_analysis.python_proxy_receiver_aliases import (
    PythonProxyReceiverAliases,
)
from implementation.rules.call_analysis.python_unnecessary_undefined_check import (
    PythonUnnecessaryUndefinedCheck,
)
from implementation.rules.coding_issues.states.python_field_mutation_collector import (
    PythonFieldMutationCollector,
)
from implementation.rules.coding_issues.states.undefined_check_state import (
    UndefinedCheckState,
)
from implementation.rules.coding_issues.states.types import UndefinedCheckStateOptions
from implementation.rules.data_models import PythonCodingIssueBoundaryBundle
from implementation.rules.protocols import (
    PythonCodingIssueBoundaryBundleContract,
    PythonCodingIssueComponentContextContract,
    PythonUndefinedCheckStateContract,
    PythonUnnecessaryUndefinedCheckContract,
)


class PythonCodingIssueBoundaryState:
    """Responsibilities: _field mutation collection_, _call boundary analysis_, _undefined checks_."""

    _context: PythonCodingIssueComponentContextContract

    def _index_proxy_module(
        self,
        tree: ast.AST,
        scope_index: PythonProxyCallableScopeIndexContract,
        module_api_index: PythonProxyCallableModuleApiIndexContract,
    ) -> None:
        """Responsibilities: _proxy module index preparation_."""
        match tree:
            case ast.Module():
                scope_index.index(tree)
                module_api_index.index(tree)
            case _:
                pass

    def _undefined_check_state(self, tree: ast.Module) -> PythonUndefinedCheckStateContract:
        """Responsibilities: _undefined-check state preparation_."""
        aliases = PythonReferenceAliases(PythonReferenceAliasState(), self._context.ast_adapters().source)
        node_index = self._context.source().node_index
        node_factory = self._context.ast_adapters().node_factory
        initial_options = UndefinedCheckStateOptions({}, {}, aliases, node_index, node_factory)
        initial_state = UndefinedCheckState(initial_options)
        bindings = initial_state.bindings_for(tree)
        fields = initial_state.fields_for(tree)
        options = UndefinedCheckStateOptions(bindings, fields, aliases, node_index, node_factory)
        return UndefinedCheckState(options)

    def __init__(self, context: PythonCodingIssueComponentContextContract) -> None:
        """Responsibilities: _boundary source context ownership_."""
        self._context: PythonCodingIssueComponentContextContract = context

    def proxy_analyzer(self) -> PythonProxyCallableAnalyzerContract:
        """Responsibilities: _proxy-call analyzer creation_."""
        tree = self._context.source().tree
        ast_adapters = self._context.ast_adapters()
        receiver_aliases = PythonProxyReceiverAliases(tree, ast_adapters.traversal)
        callable_syntax = PythonProxyCallableSyntax()
        scope_index = PythonProxyCallableScopeIndex(ast_adapters.traversal)
        module_api_index = PythonProxyCallableModuleApiIndex(ast_adapters.traversal)
        self._index_proxy_module(tree, scope_index, module_api_index)
        return PythonProxyCallableAnalyzer(
            PythonProxyCallableAnalyzerOptions(
                syntax=callable_syntax,
                receiver_aliases=receiver_aliases,
                node_factory=ast_adapters.node_factory,
                scope_index=scope_index,
                module_api_index=module_api_index,
            ),
        )

    def unnecessary_undefined_check(self) -> PythonUnnecessaryUndefinedCheckContract:
        """Responsibilities: _undefined-check analyzer creation_."""
        tree = self._context.source().tree
        match tree:
            case ast.Module():
                pass
            case _:
                raise TypeError("Undefined-check analysis requires a module tree")
        undefined_check_state = self._undefined_check_state(tree)
        return PythonUnnecessaryUndefinedCheck(
            tree,
            undefined_check_state,
            self._context.ast_adapters().node_factory,
        )

    def bundle(self) -> PythonCodingIssueBoundaryBundleContract:
        """Responsibilities: _boundary analyzer bundle assembly_."""
        field_mutations = PythonFieldMutationCollector()
        proxy_analyzer = self.proxy_analyzer()
        undefined_check = self.unnecessary_undefined_check()
        return PythonCodingIssueBoundaryBundle(
            field_mutations,
            proxy_analyzer,
            undefined_check,
        )
