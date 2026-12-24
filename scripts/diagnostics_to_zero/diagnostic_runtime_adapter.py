"""Adapt standard-library APIs used by diagnostic reporting."""

from __future__ import annotations

import hashlib
import json
import re
import sys

from scripts.diagnostics_to_zero.protocols import DiagnosticRuntimeAdapterProtocol
from scripts.diagnostics_to_zero.types import JsonObject, JsonValue


class DiagnosticRuntimeAdapter(DiagnosticRuntimeAdapterProtocol):
    """Responsibilities: _diagnostic data processing_, _diagnostic stream delivery_."""

    def _json_value(self, value: JsonValue) -> JsonValue:
        """Responsibilities: _JSON value domain validation_."""
        match value:
            case None | str() | bool() | int() | float():
                return value
            case list() as items:
                return [self._json_value(item) for item in items]
            case dict() as members:
                normalized: JsonObject = {}
                for key, item in members.items():
                    normalized[key] = self._json_value(item)
                return normalized
            case _:
                raise ValueError("Decoded value is outside the JSON domain.")

    def normalize_message(self, message: str) -> str:
        """Responsibilities: _diagnostic message whitespace normalization_."""
        return re.sub(r"\s+", " ", message).strip()

    def digest(self, content: bytes) -> str:
        """Responsibilities: _diagnostic SHA-256 digest generation_."""
        return hashlib.sha256(content).hexdigest()

    def decode_json(self, content: str) -> JsonValue:
        """Responsibilities: _diagnostic JSON decoding_."""
        return self._json_value(json.loads(content))

    def write_stdout(self, content: str) -> None:
        """Responsibilities: _diagnostic standard output delivery_."""
        sys.stdout.write(content)

    def write_stderr(self, content: str) -> None:
        """Responsibilities: _diagnostic error output delivery_."""
        sys.stderr.write(content)
