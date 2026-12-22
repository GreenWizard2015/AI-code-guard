from __future__ import annotations

from typing import BinaryIO, TextIO

from implementation.protocols import JsonValueViewContract, PythonJsonAdapterProtocol
from protocols import (
    PythonAstBridgeContract,
    PythonBridgeEntrypointOptionsContract,
    PythonBridgeInputContract,
    PythonBridgeOutputContract,
    PythonBridgeWorkerContract,
)
from python_bridge_arguments import PythonBridgeArguments
from python_bridge_output import PythonBridgeOutput
from python_bridge_worker import PythonBridgeWorker


class PythonBridgeTransportAssembly:
    """Responsibilities: _Python bridge request transport_, _mode-specific response writing_."""

    _bridge: PythonAstBridgeContract
    _input_stream: TextIO
    _output_stream: TextIO
    _input_source: PythonBridgeInputContract
    _json_reader: JsonValueViewContract
    _json_adapter: PythonJsonAdapterProtocol
    _output: PythonBridgeOutputContract
    _worker: PythonBridgeWorkerContract

    def __init__(
        self,
        options: PythonBridgeEntrypointOptionsContract,
    ) -> None:
        """Responsibilities: _transport option ownership_."""
        self._bridge = options.bridge()
        self._input_stream = options.input_stream()
        self._output_stream = options.output_stream()
        self._input_source = options.input_source()
        self._json_reader = options.json_reader()
        self._json_adapter = options.json_adapter()
        self._output = PythonBridgeOutput(self._output_stream, self._json_adapter)
        self._worker = PythonBridgeWorker(self._bridge, self._json_reader, self._json_adapter)

    def run(self) -> None:
        """Responsibilities: _default source request processing_."""
        text: str = self._input_stream.read()
        source: str = self._input_source.resolve(text)
        result = self._bridge.source_ast(source)
        self._output.write(result)

    def run_text(self, text: str) -> None:
        """Responsibilities: _text source request processing_."""
        source = self._input_source.resolve(text)
        result = self._bridge.source_ast(source)
        self._output.write(result)

    def run_batch(self) -> None:
        """Responsibilities: _JSON line request processing_."""
        for line in self._input_stream:
            if not line.strip():
                continue
            self._json_reader.read(self._json_adapter.loads_text(line))
            decoded = self._json_reader.text()
            source = self._input_source.resolve(decoded)
            result = self._bridge.source_ast(source)
            self._output.write(result)

    def run_worker(self) -> None:
        """Responsibilities: _binary worker request service_."""
        input_buffer: BinaryIO = self._input_stream.buffer
        output_buffer: BinaryIO = self._output_stream.buffer
        self._worker.run(input_buffer, output_buffer)

    def run_cli(self, arguments: list[str]) -> None:
        """Responsibilities: _command-line request dispatch_."""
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
