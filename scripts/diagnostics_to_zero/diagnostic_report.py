"""Decode a diagnostic report into finding records."""

from __future__ import annotations

from pathlib import Path

from scripts.diagnostics_to_zero.diagnostic_finding import DiagnosticFinding
from scripts.diagnostics_to_zero.protocols import (
    DiagnosticFindingContract,
    DiagnosticRuntimeAdapterProtocol,
)
from scripts.diagnostics_to_zero.types import JsonValue


class DiagnosticReport:
    """Responsibilities: _report JSON decoding_, _record shape validation_."""

    FINDINGS_LIST_ERROR: str = "must be a findings list of objects"

    def _decode_findings(self, content: str) -> list[DiagnosticFindingContract]:
        """Responsibilities: _report record decoding_, _record schema validation_."""
        try:
            decoded = self._runtime_adapter.decode_json(content)
        except ValueError as error:
            raise ValueError(f"Invalid JSON report {self._path}: {error}") from error
        match decoded:
            case dict() as report:
                payload = self._finding_list(report)
            case list() as findings:
                payload = findings
            case _:
                raise ValueError(f"{self._path} {self.FINDINGS_LIST_ERROR}")
        return [self._finding(item) for item in payload]

    def _finding_list(self, report: dict[str, JsonValue]) -> list[JsonValue]:
        """Responsibilities: _report findings collection selection_."""
        for name in ("violations", "findings", "diagnostics"):
            match report.get(name):
                case list() as findings:
                    return findings
        raise ValueError(f"{self._path} {self.FINDINGS_LIST_ERROR}")

    def _finding(self, value: JsonValue) -> DiagnosticFindingContract:
        """Responsibilities: _diagnostic record decoding_."""
        match value:
            case dict() as item:
                return DiagnosticFinding(
                    {name: str(field) for name, field in item.items() if field},
                    self._runtime_adapter,
                )
            case _:
                raise ValueError(f"{self._path} {self.FINDINGS_LIST_ERROR}")

    def __init__(self, path: Path, runtime_adapter: DiagnosticRuntimeAdapterProtocol) -> None:
        """Responsibilities: _diagnostic report path initialization_."""
        self._path: Path = path
        self._runtime_adapter: DiagnosticRuntimeAdapterProtocol = runtime_adapter

    def findings(self) -> list[DiagnosticFindingContract]:
        """Responsibilities: _report record collection_."""
        try:
            content = self._path.read_text(encoding="utf-8")
        except OSError as error:
            raise ValueError(f"Cannot open JSON report {self._path}: {error}") from error
        return self._decode_findings(content)

    def snapshot_id(self) -> str:
        """Responsibilities: _diagnostic report snapshot identification_."""
        try:
            content = self._path.read_bytes()
        except OSError as error:
            raise ValueError(f"Cannot hash JSON report {self._path}: {error}") from error
        digest_text = self._runtime_adapter.digest(content)
        return digest_text[:16]
