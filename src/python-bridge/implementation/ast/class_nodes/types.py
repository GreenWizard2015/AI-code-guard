from __future__ import annotations

import ast
from typing import Protocol

from implementation.ast.adapter_protocols import PythonAstNodeFactoryAdapterProtocol
from implementation.ast.class_nodes.protocols import PythonInstanceFieldNamesContract, PythonSlotFieldsContract
from implementation.ast.protocols import PythonAstNodeIndexContract


class PythonUntypedClassFieldsOptionsContract(Protocol):
    """Responsibilities: _untyped class field dependencies_."""

    @property
    def node(self) -> ast.ClassDef: ...

    @property
    def node_index(self) -> PythonAstNodeIndexContract: ...

    @property
    def instance_field_names(self) -> PythonInstanceFieldNamesContract: ...

    @property
    def slot_fields(self) -> PythonSlotFieldsContract: ...

    @property
    def node_factory(self) -> PythonAstNodeFactoryAdapterProtocol: ...
