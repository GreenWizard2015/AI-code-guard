from __future__ import annotations

from implementation.references.constants import UNKNOWN_OWNER_TYPES
from implementation.references.protocols import (
    PythonCollectionElementRecordContract,
    PythonPropertyAssignmentContract,
    PythonPropertyOwnerQueryContract,
    PythonPropertyTypeRecordContract,
    PythonScopedOwnerStateContract,
)


class PythonReferenceProperties:
    """Responsibilities: _property ownership_, _collection element ownership_."""

    _property_types: dict[str, str]
    _property_state: PythonScopedOwnerStateContract
    _collection_state: PythonScopedOwnerStateContract

    def __init__(
        self,
        property_types: dict[str, str],
        property_state: PythonScopedOwnerStateContract,
        collection_state: PythonScopedOwnerStateContract,
    ) -> None:
        """Responsibilities: _property state initialization_."""
        self._property_types = property_types
        self._property_state = property_state
        self._collection_state = collection_state

    def owner(self, request: PythonPropertyOwnerQueryContract) -> str:
        """Responsibilities: _positioned property owner lookup_."""
        key = f"{request.owner}.{request.property_name}"
        location = request.location.node
        result = self._property_state.owner_resolution(["module"], key, location)
        owner_type = result.owner_name()
        if not owner_type:
            owner_type = self._property_types.get(key, "")
        if owner_type in UNKNOWN_OWNER_TYPES:
            return ""
        return owner_type

    def record(self, request: PythonPropertyAssignmentContract) -> None:
        """Responsibilities: _positioned property owner recording_."""
        owner = request.owner
        property_name = request.property_name
        if not owner or not property_name:
            return
        owner_type = request.value
        if owner_type in UNKNOWN_OWNER_TYPES:
            owner_type = ""
        property_name = f"{owner}.{property_name}"
        if not property_name or not owner_type:
            return
        self._property_types.update({property_name: owner_type})
        location = request.location.node
        self._property_state.record_at_scope("module", property_name, owner_type, location)

    def record_type(self, request: PythonPropertyTypeRecordContract) -> None:
        """Responsibilities: _annotated property owner recording_."""
        owner_type = request.owner
        if owner_type in UNKNOWN_OWNER_TYPES:
            owner_type = ""
        property_name = request.name
        if not property_name or not owner_type:
            return
        self._property_types.update({property_name: owner_type})
        location = request.location.node
        self._property_state.record_at_scope("module", property_name, owner_type, location)

    def record_elements(self, request: PythonCollectionElementRecordContract) -> None:
        """Responsibilities: _annotated collection element recording_."""
        element_type = request.element_type
        name = request.name
        if not name or not element_type or element_type in UNKNOWN_OWNER_TYPES:
            return
        location = request.location.node
        self._collection_state.record_at_scope("module", name, element_type, location)
