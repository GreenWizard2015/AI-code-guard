from __future__ import annotations

from implementation.references.alias_types import (
    ContainerAliasMap,
    ContainerAliasScopes,
    ContainerItemMap,
    StaticContainerAliasMap,
    StaticContainerAliasScopes,
)
from implementation.references.reference_alias_protocols import (
    PythonContainerAliasScopeContract,
)


class PythonContainerAliasState:
    """Responsibilities: _container alias state_, _static and dynamic lookup_."""

    def __init__(self, scope: PythonContainerAliasScopeContract) -> None:
        """Responsibilities: _container alias state initialization_."""
        self._scope: PythonContainerAliasScopeContract = scope
        self._aliases: ContainerAliasScopes = {}
        self._static_aliases: StaticContainerAliasScopes = {}
        self._module_aliases: ContainerAliasMap = {}
        self._module_static_aliases: StaticContainerAliasMap = {}

    def scope(self) -> PythonContainerAliasScopeContract:
        """Responsibilities: _container alias scope access_."""
        return self._scope

    def record_alias(
        self,
        container_alias_name: str,
        static_value: str,
        values: ContainerItemMap,
    ) -> None:
        """Responsibilities: _scoped container alias recording_."""
        current_scope = self._scope.current_scope()
        if current_scope == "module":
            self._module_static_aliases[container_alias_name] = static_value
            self._module_aliases[container_alias_name] = dict(values)
            return
        static_aliases = self._static_aliases.setdefault(current_scope, {})
        static_aliases[container_alias_name] = static_value
        aliases = self._aliases.setdefault(current_scope, {})
        aliases[container_alias_name] = dict(values)

    def clear(self) -> None:
        """Responsibilities: _container alias state reset_."""
        self._aliases.clear()
        self._static_aliases.clear()
        self._module_aliases.clear()
        self._module_static_aliases.clear()
        self._scope.reset_scope()

    def static_value(self, static_alias_name: str) -> str:
        """Responsibilities: _scoped static alias lookup_."""
        current_scope = self._scope.current_scope()
        current = self._static_aliases.get(current_scope, {})
        return current.get(static_alias_name, self._module_static_aliases.get(static_alias_name, ""))

    def values(self, value_alias_name: str) -> ContainerItemMap:
        """Responsibilities: _scoped alias value lookup_."""
        current_scope = self._scope.current_scope()
        aliases = self._aliases.get(current_scope, {})
        if current_scope != "module" and value_alias_name in aliases:
            return dict(aliases[value_alias_name])
        return dict(self._module_aliases.get(value_alias_name, {}))
