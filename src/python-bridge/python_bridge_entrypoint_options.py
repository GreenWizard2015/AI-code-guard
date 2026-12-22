from __future__ import annotations

from typing import TextIO

from implementation.protocols import JsonValueViewContract
from implementation.protocols import PythonJsonAdapterProtocol
from protocols import (
    PythonAstBridgeContract,
    PythonBridgeEntrypointOptionsContract,
    PythonBridgeInputContract,
)


class PythonBridgeEntrypointOptions(PythonBridgeEntrypointOptionsContract):
    """Responsibilities: _entrypoint dependency ownership_, _explicit option access_."""

    def __init__(
        self,
        bridge: PythonAstBridgeContract,
        input_stream: TextIO,
        output_stream: TextIO,
        input_source: PythonBridgeInputContract,
        json_reader: JsonValueViewContract,
        json_adapter: PythonJsonAdapterProtocol,
    ) -> None:
        """Responsibilities: _entrypoint option initialization_."""
        self._bridge: PythonAstBridgeContract = bridge
        self._input_stream: TextIO = input_stream
        self._output_stream: TextIO = output_stream
        self._input_source: PythonBridgeInputContract = input_source
        self._json_reader: JsonValueViewContract = json_reader
        self._json_adapter: PythonJsonAdapterProtocol = json_adapter

    def bridge(self) -> PythonAstBridgeContract:
        """Responsibilities: _AST bridge access_."""
        return self._bridge

    def input_stream(self) -> TextIO:
        """Responsibilities: _input stream access_."""
        return self._input_stream

    def output_stream(self) -> TextIO:
        """Responsibilities: _output stream access_."""
        return self._output_stream

    def input_source(self) -> PythonBridgeInputContract:
        """Responsibilities: _input source access_."""
        return self._input_source

    def json_reader(self) -> JsonValueViewContract:
        """Responsibilities: _JSON reader access_."""
        return self._json_reader

    def json_adapter(self) -> PythonJsonAdapterProtocol:
        """Responsibilities: _JSON module adapter access_."""
        return self._json_adapter
