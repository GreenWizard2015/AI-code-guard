from __future__ import annotations

import ast

from implementation.references.decorator_protocols import PythonDecoratorNameContract
from implementation.references.protocols import PythonContainerValuesContract


class PythonDecoratorName(PythonDecoratorNameContract):
    """Responsibilities: _expression decorator names_, _imported decorator names_."""

    def __init__(self, container_values: PythonContainerValuesContract) -> None:
        """Responsibilities: _container value resolution setup_."""
        self._container_values: PythonContainerValuesContract = container_values

    def expression_name(self, value: ast.AST) -> str:
        """Responsibilities: _decorator expression name resolution_."""
        match value:
            case ast.Name():
                return value.id
            case ast.Attribute():
                return value.attr
            case ast.Subscript():
                resolved = self._container_values.container_value(value)
                if resolved.found():
                    return self.expression_name(resolved.expression_node())
            case ast.Call():
                match value.func:
                    case ast.Name():
                        return value.func.id
            case _:
                return ""
        return ""

    def imported_name(self, imported: ast.alias) -> str:
        """Responsibilities: _imported decorator name resolution_."""
        if imported.asname is not None:
            return imported.asname
        return imported.name
