from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract


class PythonCallAssignment:
    """Responsibilities: _direct assignment targets_, _call type annotations_."""

    _call: ast.Call
    _node_index: PythonAstNodeIndexContract

    def __init__(self, call: ast.Call, node_index: PythonAstNodeIndexContract) -> None:
        """Responsibilities: _call assignment lookup initialization_."""
        self._call: ast.Call = call
        self._node_index: PythonAstNodeIndexContract = node_index

    def target_name(self) -> str:
        """Responsibilities: _call target name_."""
        parents = self._node_index.parents(self._call)
        if not parents:
            return ""
        match parents[0]:
            case ast.AnnAssign(value=call, target=ast.Name(id=name)) if call is self._call:
                return name
            case ast.Assign(value=call, targets=[ast.Name(id=name)]) if call is self._call:
                return name
            case _:
                return ""

    def annotation_name(self) -> str:
        """Responsibilities: _call annotation name_."""
        parents = self._node_index.parents(self._call)
        if not parents:
            return ""
        match parents[0]:
            case ast.AnnAssign(value=call, annotation=ast.Name(id=name)) if call is self._call:
                return name
            case ast.AnnAssign(value=call, annotation=ast.Attribute(attr=name)) if call is self._call:
                return name
            case _:
                return ""
