from __future__ import annotations

from pathlib import Path

from protocols import PythonBridgeFileIOContract


class PythonBridgeInput:
    """Responsibilities: _bridge source paths resolution_, _source text access_."""

    _code_prefix: str = "code:"
    _file_prefix: str = "File:"

    def __init__(self, file_io: PythonBridgeFileIOContract) -> None:
        """Responsibilities: _bridge file IO ownership_."""
        self._file_io: PythonBridgeFileIOContract = file_io

    def file_path(self, file_reference: str) -> Path:
        """Responsibilities: _file source path parsing_."""
        path_text = file_reference[len(self._file_prefix) :].strip()
        if not path_text:
            raise ValueError("File source must contain a path")
        return Path(path_text)

    def resolve(self, source: str) -> str:
        """Responsibilities: _resolution bridge input source_."""
        if source.startswith(self._code_prefix):
            return source[len(self._code_prefix) :]
        if source.startswith(self._file_prefix):
            path = self.file_path(source)
            if not self._file_io.file_present(path):
                raise FileNotFoundError(path)
            return self._file_io.source_content(path)
        return source
