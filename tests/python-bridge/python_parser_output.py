from __future__ import annotations

import json

from implementation.python_json_adapter import PythonJsonAdapter
from implementation.types import JsonObject, JsonValue, JsonValueList


class PythonParserOutput:
    """Responsibilities: _parser result access_, _typed JSON projections_."""

    def __init__(self, data: JsonObject) -> None:
        """Responsibilities: _parser record binding_."""
        self._data: JsonObject = data
        self._reader: PythonJsonAdapter = PythonJsonAdapter()

    def text(self, name: str) -> str:
        """Responsibilities: _text metadata access_."""
        self._reader.read(self._data[name])
        return self._reader.text()

    def flag(self, name: str) -> bool:
        """Responsibilities: _boolean metadata access_."""
        value = self._data[name]
        match value:
            case True:
                return True
            case False:
                return False
            case _:
                raise TypeError(f"Expected {name} to be a boolean")

    def line(self) -> int:
        """Responsibilities: _source line access_."""
        return self._integer(self._data["line"], "line")

    def start_line(self) -> int:
        """Responsibilities: _source span start line_."""
        return self._integer(self._data["start_line"], "start_line")

    def array(self, name: str) -> JsonValueList:
        """Responsibilities: _parser array access_."""
        value = self._data[name]
        match value:
            case [*_] as array_value:
                return array_value
            case _:
                raise TypeError(f"Expected {name} to be a JSON array")

    def _integer(self, value: JsonValue, name: str) -> int:
        """Responsibilities: _integer metadata validation_."""
        serialized_value = json.dumps(value)
        try:
            integer_value = int(serialized_value)
        except ValueError as error:
            raise TypeError(f"Expected {name} to be an integer") from error
        if str(integer_value) != serialized_value:
            raise TypeError(f"Expected {name} to be an integer")
        return integer_value

    def records(self, name: str) -> list[PythonParserOutput]:
        """Responsibilities: _parser record collection access_."""
        records: list[PythonParserOutput] = []
        for value in self.array(name):
            self._reader.read(value)
            records.append(PythonParserOutput(self._reader.object()))
        return records
