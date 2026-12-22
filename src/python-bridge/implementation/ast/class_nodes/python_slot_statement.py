from __future__ import annotations

import ast

from implementation.ast.adapter_protocols import PythonAstNodeFactoryAdapterProtocol

from implementation.rules.constants import PYTHON_SLOTS_ATTRIBUTE


class PythonSlotStatement:
    """Responsibilities: _slot statement classification_, _slot value extraction_."""

    _node_factory: PythonAstNodeFactoryAdapterProtocol

    def __init__(self, node: ast.stmt, node_factory: PythonAstNodeFactoryAdapterProtocol) -> None:
        """Responsibilities: _slot statement initialization_."""
        self._node: ast.stmt = node
        self._node_factory = node_factory

    def binding_name(self) -> str:
        """Responsibilities: _slot binding name extraction_."""
        match self._node:
            case ast.Assign(targets=[ast.Name(id=name)]):
                return name
            case ast.AnnAssign(target=ast.Name(id=name)):
                return name
            case _:
                return ""

    def binding_value(self) -> ast.expr:
        """Responsibilities: _slot binding expression extraction_."""
        match self._node:
            case ast.Assign(targets=[_]):
                return self._node.value
            case ast.AnnAssign(value=value) if value is not None:
                return value
            case _:
                return self._node_factory.none_constant()

    def slot_value(self) -> ast.expr:
        """Responsibilities: _slot declaration extraction_."""
        match self._node:
            case ast.Assign(targets=targets, value=value):
                for target in targets:
                    match target:
                        case ast.Name(id=name) if name == PYTHON_SLOTS_ATTRIBUTE:
                            return value
            case ast.AnnAssign(target=ast.Name(id=name)) if name == PYTHON_SLOTS_ATTRIBUTE:
                return self.binding_value()
        return self._node_factory.none_constant()

    def metadata(self) -> bool:
        """Responsibilities: _slot metadata classification_."""
        match self._node:
            case ast.Assign(targets=targets):
                for target in targets:
                    match target:
                        case ast.Name(id=name) if name == PYTHON_SLOTS_ATTRIBUTE:
                            return True
                return False
            case ast.AnnAssign(target=ast.Name(id=name)):
                return name == PYTHON_SLOTS_ATTRIBUTE
            case _:
                return False
