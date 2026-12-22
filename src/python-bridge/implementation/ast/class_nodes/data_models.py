from __future__ import annotations

import ast
from dataclasses import dataclass
from typing import TYPE_CHECKING

from implementation.ast.adapter_protocols import PythonAstNodeFactoryAdapterProtocol
from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.ast.class_nodes.protocols import PythonInstanceFieldNamesContract, PythonSlotFieldsContract

if TYPE_CHECKING:
    from implementation.ast.class_nodes.protocols import (
        PythonClassFieldRecordContract,
        PythonClassNodeFieldDependenciesContract,
        PythonInstanceFieldRecordsContract,
        PythonUntypedClassFieldsContract,
    )


@dataclass(frozen=True)
class PythonUntypedClassFieldsOptions:
    """Responsibilities: _untyped class field inputs_."""

    node: ast.ClassDef
    node_index: PythonAstNodeIndexContract
    instance_field_names: PythonInstanceFieldNamesContract
    slot_fields: PythonSlotFieldsContract
    node_factory: PythonAstNodeFactoryAdapterProtocol


@dataclass(frozen=True)
class PythonClassNodeFieldDependencies:
    """Responsibilities: _class field-analysis collaborator group_."""

    slot_fields: PythonSlotFieldsContract
    field_records: PythonClassFieldRecordContract
    instance_field_records: PythonInstanceFieldRecordsContract
    untyped_field_records: PythonUntypedClassFieldsContract
