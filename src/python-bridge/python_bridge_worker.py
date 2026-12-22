from __future__ import annotations

from collections.abc import Iterable
from concurrent.futures import ProcessPoolExecutor
from typing import BinaryIO

from implementation.ast.constants import (
    PYTHON_AST_PARALLEL_BATCH_MINIMUM,
    PYTHON_AST_PARALLEL_CHUNK_SIZE,
    PYTHON_AST_PARALLEL_MINIMUM_SOURCE_CHARACTERS,
)
from implementation.data_models import PythonBatchSources
from implementation.protocols import JsonValueViewContract, PythonJsonAdapterProtocol
from implementation.types import JsonObject, JsonValue
from protocols import (
    PythonAstBridgeContract,
    PythonAstParseOutcomeContract,
    PythonBatchSourcesContract,
)
from python_batch_result import PythonBatchResult


class PythonBridgeWorker:
    """Responsibilities: _worker request processing_, _batch AST responses_."""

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

    def _worker_write(self, output_buffer: BinaryIO, result: JsonObject) -> None:
        """Responsibilities: _encode worker result newline-delimited_."""
        payload = self._json_adapter.dumps(result, ",", ":").encode("utf-8")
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

    def _worker_batch(self, request: JsonObject) -> JsonObject:
        """Responsibilities: _worker batch response assembly_."""
        batch_sources = self._batch_sources(request)
        batch = PythonBatchResult(batch_sources.batch_id)
        sources = batch_sources.sources
        parse_results = self._parse_batch_sources(sources)
        for name, parse_result in zip(sources, parse_results, strict=True):
            result = self._bridge.source_ast_timed(parse_result)
            batch.add(name, result)
        return batch.result()

    def __init__(
        self,
        bridge: PythonAstBridgeContract,
        json_reader: JsonValueViewContract,
        json_adapter: PythonJsonAdapterProtocol,
    ) -> None:
        """Responsibilities: _worker parser lifecycle_."""
        self._bridge: PythonAstBridgeContract = bridge
        self._json_reader: JsonValueViewContract = json_reader
        self._json_adapter: PythonJsonAdapterProtocol = json_adapter
        self._ast_process_pool: ProcessPoolExecutor = ProcessPoolExecutor(max_workers=4)

    def request(self, input_buffer: BinaryIO) -> JsonObject:
        """Responsibilities: _worker frame decoding_."""
        header = input_buffer.readline()
        if not header:
            return {}
        if not header.strip():
            return {}
        payload_length = int(header)
        payload = input_buffer.read(payload_length)
        input_buffer.read(1)
        self._json_reader.read(self._json_adapter.loads_bytes(payload))
        return self._json_reader.object()

    def run(self, input_buffer: BinaryIO, output_buffer: BinaryIO) -> None:
        """Responsibilities: _repeated batch requests service_."""
        try:
            while True:
                request = self.request(input_buffer)
                if not request:
                    return
                if request.get("command") == "exit":
                    self._worker_write(output_buffer, {"status": "exited"})
                    return
                self._worker_write(output_buffer, self._worker_batch(request))
        finally:
            self._ast_process_pool.shutdown(wait=True, cancel_futures=True)
