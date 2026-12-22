from __future__ import annotations

from typing import Protocol

from implementation.types import JsonObject


class PythonExceptionContextAnalysisContract(Protocol):
    """Responsibilities: _exception context analysis_."""

    def context_issues(self) -> list[JsonObject]: ...

    def bound_error_used(self) -> bool: ...


class PythonExceptionHandlerBehaviorContract(Protocol):
    """Responsibilities: _exception handler behavior classification_."""

    def empty_handler(self) -> bool: ...

    def idempotent_empty_handler(self) -> bool: ...
