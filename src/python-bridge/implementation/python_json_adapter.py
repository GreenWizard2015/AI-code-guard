from __future__ import annotations

import json

from implementation.protocols import JsonValueViewContract, PythonJsonAdapterProtocol
from implementation.types import JsonObject, JsonValue, JsonValueList


class PythonJsonAdapter(PythonJsonAdapterProtocol, JsonValueViewContract):
    """Responsibilities: _JSON module adaptation_, _typed JSON value access_."""

    _value: JsonValue

    def _normalize_array(self, value: JsonValueList) -> JsonValueList:
        """Responsibilities: _JSON array normalization_."""
        self._value = value
        normalized_values: JsonValueList = []
        for item in self.array():
            normalized_values.append(self._normalize(item))
        return normalized_values

    def _normalize_object(self, value: JsonObject) -> JsonObject:
        """Responsibilities: _JSON object normalization_."""
        normalized_object: JsonObject = {}
        for key, item in value.items():
            normalized_object[key] = self._normalize(item)
        return normalized_object

    def _normalize(self, candidate: JsonValue) -> JsonValue:
        """Responsibilities: _JSON value validation_."""
        match candidate:
            case list() as values:
                return self._normalize_array(values)
            case dict() as values:
                return self._normalize_object(values)
            case _:
                return candidate

    def __init__(self) -> None:
        """Responsibilities: _JSON view state initialization_."""
        self._value = None

    def loads_text(self, payload: str) -> JsonValue:
        """Responsibilities: _JSON text decoding_."""
        return self._normalize(json.loads(payload))

    def loads_bytes(self, payload: bytes) -> JsonValue:
        """Responsibilities: _JSON bytes decoding_."""
        return self._normalize(json.loads(payload))

    def dumps(self, value: JsonValue, item_separator: str, key_separator: str) -> str:
        """Responsibilities: _compact JSON encoding_."""
        return json.dumps(value, separators=(item_separator, key_separator))

    def read(self, raw_value: JsonValue) -> None:
        """Responsibilities: _JSON value loading_."""
        self._value = self._normalize(raw_value)

    def object(self) -> JsonObject:
        """Responsibilities: _JSON object shape access_."""
        match self._value:
            case dict() as object_value:
                return object_value
            case _:
                raise ValueError("Expected a JSON object.")

    def array(self) -> JsonValueList:
        """Responsibilities: _JSON array shape access_."""
        match self._value:
            case list() as array_value:
                return array_value
            case _:
                raise ValueError("Expected a JSON array.")

    def text(self) -> str:
        """Responsibilities: _JSON string access_."""
        match self._value:
            case str() as text_value:
                return text_value
            case _:
                raise ValueError("Expected JSON text.")
