import io
import json
from pathlib import Path

from implementation.ast.constants import PYTHON_AST_PARALLEL_MINIMUM_SOURCE_CHARACTERS
from implementation.python_json_adapter import PythonJsonAdapter
from implementation.types import JsonObject, JsonValueList
from path_python_bridge_file_io import PathPythonBridgeFileIO
from protocols import PythonAstBridgeContract
from python_bridge_transport_assembly import PythonBridgeTransportAssembly
from python_bridge_worker import PythonBridgeWorker
from python_bridge_entrypoint_options import PythonBridgeEntrypointOptions
from python_bridge_input import PythonBridgeInput


class PythonBridgeEntrypointFixture:
    """Responsibilities: _worker request framing_, _bridge response decoding_."""

    def __init__(self) -> None:
        """Responsibilities: _JSON reader initialization_."""
        self._json_reader: PythonJsonAdapter = PythonJsonAdapter()

    def output_object(self, text: str) -> JsonObject:
        """Responsibilities: _bridge JSON response decoding_."""
        self._json_reader.read(json.loads(text))
        return self._json_reader.object()

    def first_symbol_name(self, result: JsonObject, collection: str) -> str:
        """Responsibilities: _symbol name lookup_."""
        self._json_reader.read(result["source"])
        source = self._json_reader.object()
        self._json_reader.read(source[collection])
        symbols = self._json_reader.array()
        self._json_reader.read(symbols[0])
        first_symbol = self._json_reader.object()
        self._json_reader.read(first_symbol["identity"])
        identity = self._json_reader.object()
        self._json_reader.read(identity["name"])
        return self._json_reader.text()

    def parse_issues(self, result: JsonObject) -> JsonValueList:
        """Responsibilities: _syntax diagnostic collection_."""
        self._json_reader.read(result["source"])
        source = self._json_reader.object()
        self._json_reader.read(source["parse_issues"])
        return self._json_reader.array()

    def ast_objects(self, response: JsonObject) -> JsonObject:
        """Responsibilities: _worker AST object decoding_."""
        self._json_reader.read(response["asts"])
        return self._json_reader.object()

    def ast_object(self, response: JsonObject, source_name: str) -> JsonObject:
        """Responsibilities: _worker source AST decoding_."""
        asts = self.ast_objects(response)
        self._json_reader.read(asts[source_name])
        return self._json_reader.object()

    def ast_result_objects(self, response: JsonObject) -> list[JsonObject]:
        """Responsibilities: _worker AST result decoding_."""
        asts = self.ast_objects(response)
        results: list[JsonObject] = []
        for result in asts.values():
            self._json_reader.read(result)
            results.append(self._json_reader.object())
        return results

    def first_source_parse_issue_line(self, source: JsonObject) -> int:
        """Responsibilities: _source error line extraction_."""
        self._json_reader.read(source["source"])
        source_data = self._json_reader.object()
        self._json_reader.read(source_data["parse_issues"])
        issues = self._json_reader.array()
        self._json_reader.read(issues[0])
        first_issue = self._json_reader.object()
        self._json_reader.read(first_issue["line"])
        return self._json_reader.integer()

    def first_parse_issue_line(self, result: JsonObject) -> int:
        """Responsibilities: _syntax diagnostic line lookup_."""
        issues = self.parse_issues(result)
        self._json_reader.read(issues[0])
        first_issue = self._json_reader.object()
        self._json_reader.read(first_issue["line"])
        return self._json_reader.integer()

    def worker_batch_error(self, worker: PythonBridgeWorker, request: JsonObject) -> str:
        """Responsibilities: _worker batch failure result_."""
        try:
            worker._batch_sources(request)
        except ValueError as error:
            return str(error)
        return ""

    def worker_entrypoint(
        self,
        sources: dict[str, str],
        bridge: PythonAstBridgeContract,
        batch_id: str,
    ) -> PythonBridgeEntrypointOptions:
        """Responsibilities: _worker request preparation_."""
        request = json.dumps({"batch_id": batch_id, "sources": sources}, separators=(",", ":")).encode()
        framed_request = str(len(request)).encode("ascii") + b"\n" + request + b"\n"
        input_stream = io.TextIOWrapper(io.BytesIO(framed_request), encoding="utf-8")
        output_buffer = io.BytesIO()
        output_stream = io.TextIOWrapper(output_buffer, encoding="utf-8")
        json_adapter = PythonJsonAdapter()
        entrypoint_options = PythonBridgeEntrypointOptions(
            bridge,
            input_stream,
            output_stream,
            PythonBridgeInput(PathPythonBridgeFileIO(Path())),
            json_adapter,
            json_adapter,
        )
        return entrypoint_options

    def parallel_worker_result(
        self,
        sources: dict[str, str],
        bridge: PythonAstBridgeContract,
        batch_id: str,
    ) -> JsonObject:
        """Responsibilities: _parallel worker request execution_."""
        request = json.dumps({"batch_id": batch_id, "sources": sources}, separators=(",", ":")).encode()
        framed_request = str(len(request)).encode("ascii") + b"\n" + request + b"\n"
        input_stream = io.TextIOWrapper(io.BytesIO(framed_request), encoding="utf-8")
        output_buffer = io.BytesIO()
        output_stream = io.TextIOWrapper(output_buffer, encoding="utf-8")
        json_adapter = PythonJsonAdapter()
        entrypoint = PythonBridgeTransportAssembly(
            PythonBridgeEntrypointOptions(
                bridge,
                input_stream,
                output_stream,
                PythonBridgeInput(PathPythonBridgeFileIO(Path())),
                json_adapter,
                json_adapter,
            )
        )
        entrypoint.run_worker()
        response_header, response_payload = output_buffer.getvalue().split(b"\n", maxsplit=1)
        response_length = int(response_header)
        self._json_reader.read(json.loads(response_payload[:response_length]))
        return self._json_reader.object()

    def parallel_sources(self, syntax_error_index: int = -1) -> dict[str, str]:
        """Responsibilities: _parallel source fixture generation_."""
        sources: dict[str, str] = {}
        for index in range(8):
            name = f"source_{index:02d}.py"
            if index == syntax_error_index:
                sources[name] = "def broken(:\n    pass\n"
            else:
                source_size = (PYTHON_AST_PARALLEL_MINIMUM_SOURCE_CHARACTERS // 8) + 1
                sources[name] = f"def function_{index}():\n    return {index}\n# {'x' * source_size}\n"
        return sources
