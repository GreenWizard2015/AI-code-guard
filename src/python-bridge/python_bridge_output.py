from __future__ import annotations

from typing import TextIO

from implementation.protocols import PythonJsonAdapterProtocol
from implementation.types import JsonObject


class PythonBridgeOutput:
    """Responsibilities: _bridge results serialization_, _bridge responses writing_."""

    def _write_line(self, text: str) -> None:
        """Responsibilities: _response line writing_."""
        self._output_stream.write(text)
        self._output_stream.write("\n")
        self._output_stream.flush()

    def __init__(self, output_stream: TextIO, json_adapter: PythonJsonAdapterProtocol) -> None:
        """Responsibilities: _initialization response output stream_."""
        self._output_stream: TextIO = output_stream
        self._json_adapter: PythonJsonAdapterProtocol = json_adapter

    def serialized(self, result: JsonObject) -> str:
        """Responsibilities: _bridge result serialization_."""
        text = self._json_adapter.dumps(result, ",", ":")
        if text:
            return text
        return "{}"

    def write(self, result: JsonObject) -> None:
        """Responsibilities: _output bridge result serialization_."""
        self._write_line(self.serialized(result))
