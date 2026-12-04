from __future__ import annotations

import ast
from dataclasses import dataclass


@dataclass(frozen=True)
class PythonReferenceLocation:
    """Responsibilities: _reference source location_."""

    node: ast.AST


@dataclass(frozen=True)
class PythonPropertyOwnerQuery:
    """Responsibilities: _property owner request_."""

    owner: str
    property_name: str
    location: PythonReferenceLocation


@dataclass(frozen=True)
class PythonPropertyAssignment:
    """Responsibilities: _property assignment request_."""

    owner: str
    property_name: str
    value: str
    location: PythonReferenceLocation


@dataclass(frozen=True)
class PythonPropertyTypeRecord:
    """Responsibilities: _property type request_."""

    name: str
    owner: str
    location: PythonReferenceLocation


@dataclass(frozen=True)
class PythonCollectionElementRecord:
    """Responsibilities: _collection element request_."""

    name: str
    element_type: str
    location: PythonReferenceLocation
