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
        self._value = value
        normalized_object: JsonObject = {}
        for key, item in self.object().items():
            normalized_object[key] = self._normalize(item)
        return normalized_object

    def _normalize_scalar(self, scalar: JsonValue) -> JsonValue:
        """Responsibilities: _JSON scalar validation_."""
        match scalar:
            case None | float():
                return scalar
            case bool() as boolean_value:
                self._value = boolean_value
                return self.boolean()
            case str() as text_value:
                self._value = text_value
                return self.text()
            case int() as integer_value:
                self._value = integer_value
                return self.integer()
            case _:
                raise ValueError("Decoded value is outside the JSON scalar domain.")

    def _normalize(self, candidate: JsonValue) -> JsonValue:
        """Responsibilities: _JSON value validation_."""
        match candidate:
            case list() as array_value:
                return self._normalize_array(array_value)
            case dict() as object_value:
                return self._normalize_object(object_value)
            case _:
                return self._normalize_scalar(candidate)

    def __init__(self) -> None:
        """Responsibilities: _JSON view state initialization_."""
        self._value = None

    def loads_text(self, payload: str) -> JsonValue:
        """Responsibilities: _JSON text decoding_."""
        return json.loads(payload)

    def loads_bytes(self, payload: bytes) -> JsonValue:
        """Responsibilities: _JSON bytes decoding_."""
        return json.loads(payload)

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

    def integer(self) -> int:
        """Responsibilities: _JSON integer access_."""
        integer_error_message = "Expected a JSON integer."
        match self._value:
            case bool():
                raise ValueError(integer_error_message)
            case int() as integer_value:
                return integer_value
            case _:
                raise ValueError(integer_error_message)

    def boolean(self) -> bool:
        """Responsibilities: _JSON boolean access_."""
        match self._value:
            case bool() as boolean_value:
                return boolean_value
            case _:
                raise ValueError("Expected a JSON boolean.")
