from __future__ import annotations

from implementation.references.protocols import PythonReferenceStateContract
from implementation.types import JsonObject


class PythonReferenceState(PythonReferenceStateContract):
    """Responsibilities: _reference collection state_, _current owner state_."""

    _references: list[JsonObject]
    _current_owner: str

    def __init__(self) -> None:
        """Responsibilities: _reference state initialization_."""
        self._references = []
        self._current_owner = ""

    def append_reference(self, reference: JsonObject) -> None:
        """Responsibilities: _reference storage_."""
        self._references.append(reference)

    def clear_references(self) -> None:
        """Responsibilities: _reference record cleanup_."""
        self._references.clear()

    def references(self) -> list[JsonObject]:
        """Responsibilities: _reference result access_."""
        return self._references

    def current_owner(self) -> str:
        """Responsibilities: _current owner access_."""
        return self._current_owner

    def assign_owner(self, owner: str) -> None:
        """Responsibilities: _current owner assignment_."""
        self._current_owner = owner
