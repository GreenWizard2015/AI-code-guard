from __future__ import annotations

from implementation.ast.protocols import PythonAstParserContract
from implementation.ast.python_ast_document_schema_protocols import (
    PythonAstBridgeAdapterSetContract,
    PythonAstDocumentSchemaContract,
)
from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_parsed_source import PythonAstParsedSource
from implementation.ast.python_ast_syntax_error_source import PythonAstSyntaxErrorSource
from implementation.ast.python_ast_timed_result import PythonAstTimedResult
from implementation.types import JsonObject
from protocols import PythonAstParseOutcomeContract, PythonAstTimedResultContract


class PythonAstBridge:
    """Responsibilities: _Python source parsing_, _AST result timing_."""

    _parser_type: type[PythonAstParserContract]
    _ast_adapters: PythonAstBridgeAdapterSetContract
    _document_schema: PythonAstDocumentSchemaContract

    def _parsed_timed_result(
        self,
        parse_result: PythonAstParseOutcomeContract,
        parse_ms: float,
    ) -> PythonAstTimedResultContract:
        """Responsibilities: _parsed AST timing_."""
        syntax_tree = parse_result.syntax_tree()
        parser = self._parser_type(
            parse_result.source_code(),
            syntax_tree,
            PythonAstNodeIndex(self._ast_adapters.traversal),
            self._ast_adapters,
        )
        build_started = self._ast_adapters.time.perf_counter()
        result = self._document_schema.nested_ast(parser.ast())
        build_ms = self._ast_adapters.time.elapsed_milliseconds(build_started)
        return PythonAstTimedResult(
            ast_value=result,
            parse_ms=parse_ms,
            build_ms=build_ms,
            stages=parser.timings_data(),
        )

    def __init__(
        self,
        parser_type: type[PythonAstParserContract],
        ast_adapters: PythonAstBridgeAdapterSetContract,
        document_schema: PythonAstDocumentSchemaContract,
    ) -> None:
        """Responsibilities: _source parser dependency setup_."""
        self._parser_type = parser_type
        self._ast_adapters = ast_adapters
        self._document_schema = document_schema

    def source_ast_input(self, source_code: str) -> PythonAstParseOutcomeContract:
        """Responsibilities: _syntax tree input_, _duration measurement_."""
        parse_started = self._ast_adapters.time.perf_counter()
        try:
            syntax_tree = self._ast_adapters.source.module(source_code, type_comments=True)
        except SyntaxError as error:
            duration_ms = self._ast_adapters.time.elapsed_milliseconds(parse_started)
            return PythonAstSyntaxErrorSource(source_code, error, duration_ms)
        duration_ms = self._ast_adapters.time.elapsed_milliseconds(parse_started)
        return PythonAstParsedSource(source_code, syntax_tree, duration_ms)

    def source_ast_timed(self, parse_result: PythonAstParseOutcomeContract) -> PythonAstTimedResultContract:
        """Responsibilities: _AST parsing_, _AST construction_."""
        parse_ms = parse_result.duration_ms()
        if parse_result.failed():
            ast_value = self._document_schema.syntax_error_result(parse_result)
            return PythonAstTimedResult(ast_value=ast_value, parse_ms=parse_ms, build_ms=0.0, stages={})
        return self._parsed_timed_result(parse_result, parse_ms)

    def source_ast(self, text: str) -> JsonObject:
        """Responsibilities: _AST data conversion_."""
        parse_result = self.source_ast_input(text)
        result = self.source_ast_timed(parse_result)
        return result.ast_data()
