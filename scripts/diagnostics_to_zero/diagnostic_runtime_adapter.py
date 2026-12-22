"""Adapt standard-library APIs used by diagnostic reporting."""

from __future__ import annotations

import hashlib
import json
import re
import sys

from scripts.diagnostics_to_zero.protocols import DiagnosticRuntimeAdapterProtocol
from scripts.diagnostics_to_zero.types import JsonValue


class DiagnosticRuntimeAdapter(DiagnosticRuntimeAdapterProtocol):
    """Responsibilities: _diagnostic data processing_, _diagnostic stream delivery_."""

    def normalize_message(self, message: str) -> str:
        """Responsibilities: _diagnostic message whitespace normalization_."""
        return re.sub(r"\s+", " ", message).strip()

    def digest(self, content: bytes) -> str:
        """Responsibilities: _diagnostic SHA-256 digest generation_."""
        return hashlib.sha256(content).hexdigest()

    def decode_json(self, content: str) -> JsonValue:
        """Responsibilities: _diagnostic JSON decoding_."""
        return json.loads(content)

    def write_stdout(self, content: str) -> None:
        """Responsibilities: _diagnostic standard output delivery_."""
        sys.stdout.write(content)

    def write_stderr(self, content: str) -> None:
        """Responsibilities: _diagnostic error output delivery_."""
        sys.stderr.write(content)
