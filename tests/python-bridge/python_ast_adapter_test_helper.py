from __future__ import annotations

import ast

from implementation.ast.data_models import PythonAstAdapterSet
from implementation.ast.protocols import PythonAstNodeIndexContract, PythonAstParserContract
from implementation.ast.python_ast_bridge import PythonAstBridge
from implementation.ast.python_ast_declaration_schema import PythonAstDeclarationSchema
from implementation.ast.python_ast_document_schema import PythonAstDocumentSchema
from implementation.ast.python_ast_document_schema_protocols import PythonAstBridgeAdapterSetContract
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.ast.python_ast_tree import PythonAstTree as PythonAstTreeImplementation
from python_perf_counter_adapter import PythonPerfCounterAdapter


class PythonAstAdapterTestHelper:
    """Responsibilities: _AST test adapter setup_, _bridge fixture creation_."""

    _ast_adapters: PythonAstBridgeAdapterSetContract

    def __init__(self) -> None:
        """Responsibilities: _AST test adapter dependencies_."""
        self._ast_adapters = PythonAstAdapterSet(
            PythonAstTraversalAdapter(),
            PythonAstSourceAdapter(),
            PythonAstTraversalAdapter(),
            PythonPerfCounterAdapter(),
        )

    def python_ast_tree(
        self,
        source: str,
        syntax_tree: ast.Module,
        node_index: PythonAstNodeIndexContract,
    ) -> PythonAstTreeImplementation:
        """Responsibilities: _AST tree fixture creation_."""
        return PythonAstTreeImplementation(source, syntax_tree, node_index, self._ast_adapters)

    def python_ast_bridge(
        self,
    ) -> PythonAstBridge:
        """Responsibilities: _AST bridge fixture creation_."""
        return self.python_ast_bridge_with_parser(PythonAstTreeImplementation)

    def python_ast_bridge_with_parser(
        self,
        parser_type: type[PythonAstParserContract],
    ) -> PythonAstBridge:
        """Responsibilities: _parser bridge fixture creation_."""
        document_schema = PythonAstDocumentSchema(PythonAstDeclarationSchema())
        return PythonAstBridge(parser_type, self._ast_adapters, document_schema)
