"""Data types for diagnostic report processing."""

from typing import TypeAlias

JsonValueReference: TypeAlias = "JsonValue"
JsonArray: TypeAlias = list[JsonValueReference]
JsonObject: TypeAlias = dict[str, JsonValueReference]
JsonValue: TypeAlias = str | int | float | bool | JsonArray | JsonObject | None
