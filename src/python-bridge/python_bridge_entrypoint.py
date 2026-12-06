from __future__ import annotations

import json
import sys
from collections.abc import Iterable
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from typing import BinaryIO, TextIO

from implementation.ast.constants import (
    PYTHON_AST_PARALLEL_BATCH_MINIMUM,
    PYTHON_AST_PARALLEL_CHUNK_SIZE,
    PYTHON_AST_PARALLEL_MINIMUM_SOURCE_CHARACTERS,
)
from implementation.ast.python_ast_tree import PythonAstTree
from implementation.data_models import PythonBatchSources
from implementation.json_value_view import JsonValueView
from implementation.types import JsonObject, JsonValue
from path_python_bridge_file_io import PathPythonBridgeFileIO
from protocols import (
    PythonAstBridgeContract,
    PythonAstParseOutcomeContract,
    PythonBatchSourcesContract,
    PythonBridgeInputContract,
    PythonBridgeOutputContract,
)
from python_batch_result import PythonBatchResult
from python_bridge_arguments import PythonBridgeArguments
from python_bridge_input import PythonBridgeInput
from python_bridge_output import PythonBridgeOutput


class PythonBridgeEntrypoint:
    """Responsibilities: _bridge request processing_, _mode-specific response writing_."""

    _ast_process_pool: ProcessPoolExecutor
    _json_reader: JsonValueView

    def _batch_identifier(self, value: JsonValue) -> str:
        """Responsibilities: _worker batch identity validation_."""
        self._json_reader.read(value)
        try:
            return self._json_reader.text()
        except ValueError as error:
            raise ValueError("Worker batch request requires a string batch_id.") from error

    def _source_objects(self, value: JsonValue) -> JsonObject:
        """Responsibilities: _worker source object validation_."""
        self._json_reader.read(value)
        try:
            return self._json_reader.object()
        except ValueError as error:
            raise ValueError("Worker batch request requires a sources object.") from error

    def _source_text(self, source: JsonValue) -> str:
        """Responsibilities: _worker source text validation_."""
        self._json_reader.read(source)
        try:
            return self._json_reader.text()
        except ValueError as error:
            raise ValueError("Worker batch sources must contain string values.") from error

    def _batch_sources(self, request: JsonObject) -> PythonBatchSourcesContract:
        """Responsibilities: _worker batch input assembly_."""
        batch_id = self._batch_identifier(request.get("batch_id"))
        source_values = self._source_objects(request.get("sources"))
        sources: dict[str, str] = {}
        for name, source in source_values.items():
            sources[name] = self._source_text(source)
        return PythonBatchSources(batch_id, sources)

    def _worker_request(self, input_buffer: BinaryIO) -> JsonObject:
        """Responsibilities: _worker request decoding_."""
        header = input_buffer.readline()
        if not header:
            return {}
        if not header.strip():
            return {}
        payload_length = int(header)
        payload = input_buffer.read(payload_length)
        input_buffer.read(1)
        self._json_reader.read(json.loads(payload))
        return self._json_reader.object()

    def _worker_write(self, output_buffer: BinaryIO, result: JsonObject) -> None:
        """Responsibilities: _encode worker result newline-delimited_."""
        payload = json.dumps(result, separators=(",", ":")).encode("utf-8")
        output_buffer.write(str(len(payload)).encode("ascii"))
        output_buffer.write(b"\n")
        output_buffer.write(payload)
        output_buffer.write(b"\n")
        output_buffer.flush()

    def _parse_batch_sources(self, sources: dict[str, str]) -> Iterable[PythonAstParseOutcomeContract]:
        """Responsibilities: _worker batch policy_, _source iteration_."""
        source_texts = sources.values()
        parse_source = self._bridge.source_ast_input
        if not self._requires_parse_workers(sources):
            return map(parse_source, source_texts)
        return self._ast_process_pool.map(
            parse_source,
            source_texts,
            chunksize=PYTHON_AST_PARALLEL_CHUNK_SIZE,
        )

    def _requires_parse_workers(self, sources: dict[str, str]) -> bool:
        """Responsibilities: _parallel parser eligibility_."""
        if len(sources) < PYTHON_AST_PARALLEL_BATCH_MINIMUM:
            return False
        source_characters = sum(map(len, sources.values()))
        return source_characters >= PYTHON_AST_PARALLEL_MINIMUM_SOURCE_CHARACTERS

    def _worker_batch(self, request: JsonObject, output_buffer: BinaryIO) -> None:
        """Responsibilities: _worker batch response generation_."""
        batch_sources = self._batch_sources(request)
        batch = PythonBatchResult(batch_sources.batch_id)
        sources = batch_sources.sources
        parse_results = self._parse_batch_sources(sources)
        for name, parse_result in zip(sources, parse_results, strict=True):
            result = self._bridge.source_ast_timed(parse_result)
            batch.add(name, result)
        self._worker_write(output_buffer, batch.result())

    def __init__(
        self,
        bridge: PythonAstBridgeContract,
        input_stream: TextIO,
        output_stream: TextIO,
        input_source: PythonBridgeInputContract,
    ) -> None:
        """Responsibilities: _initialization input output streams_."""
        self._bridge: PythonAstBridgeContract = bridge
        self._input_stream: TextIO = input_stream
        self._output_stream: TextIO = output_stream
        self._output: PythonBridgeOutputContract = PythonBridgeOutput(output_stream)
        self._input_source: PythonBridgeInputContract = input_source
        self._ast_process_pool: ProcessPoolExecutor = ProcessPoolExecutor(max_workers=2)
        self._json_reader = JsonValueView()

    def run(self) -> None:
        """Responsibilities: _configuration bridge execution dispatch_."""
        text: str = self._input_stream.read()
        source: str = self._input_source.resolve(text)
        result = self._bridge.source_ast(source)
        self._output.write(result)

    def run_text(self, text: str) -> None:
        """Responsibilities: _source text parsing_."""
        source = self._input_source.resolve(text)
        result = self._bridge.source_ast(source)
        self._output.write(result)

    def run_batch(self) -> None:
        """Responsibilities: _batch request output reading_."""
        for line in self._input_stream:
            if not line.strip():
                continue
            self._json_reader.read(json.loads(line))
            decoded = self._json_reader.text()
            source = self._input_source.resolve(decoded)
            result = self._bridge.source_ast(source)
            self._output.write(result)

    def run_worker(self) -> None:
        """Responsibilities: _repeated batch requests service_."""
        input_buffer: BinaryIO = self._input_stream.buffer
        output_buffer: BinaryIO = self._output_stream.buffer
        try:
            while True:
                request = self._worker_request(input_buffer)
                if not request:
                    return
                if request.get("command") == "exit":
                    self._worker_write(output_buffer, {"status": "exited"})
                    return
                self._worker_batch(request, output_buffer)
        finally:
            self._ast_process_pool.shutdown(wait=True, cancel_futures=True)

    def run_cli(self, arguments: list[str]) -> None:
        """Responsibilities: _command-line argument parsing_."""
        bridge_arguments = PythonBridgeArguments(arguments)
        if bridge_arguments.batch_mode():
            self.run_batch()
            return
        if bridge_arguments.worker_mode():
            self.run_worker()
            return
        if bridge_arguments.text_mode():
            self.run_text(self._input_stream.read())
            return
        self.run()


if __name__ == "__main__":
    from implementation.ast.python_ast_bridge import PythonAstBridge

    bridge: PythonAstBridge = PythonAstBridge(PythonAstTree)
    entrypoint: PythonBridgeEntrypoint = PythonBridgeEntrypoint(
        bridge,
        sys.stdin,
        sys.stdout,
        PythonBridgeInput(PathPythonBridgeFileIO(Path.cwd())),
    )
    entrypoint.run_cli(sys.argv)
