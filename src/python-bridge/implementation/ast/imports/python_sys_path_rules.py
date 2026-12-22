from __future__ import annotations

import ast

from implementation.ast.imports.python_sys_path_aliases import PythonSysPathAliases
from implementation.ast.imports.python_sys_path_import_aliases import (
    PythonSysPathImportAliases,
)
from implementation.ast.imports.python_sys_path_references import (
    PythonSysPathReferences,
)
from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.ast.sys_path_protocols import (
    PythonSysPathImportAliasesContract,
    PythonSysPathReferencesContract,
    PythonSysPathStateContract,
)
from implementation.references.protocols import (
    PythonContainerAliasesContract,
    PythonReferenceAliasesContract,
)


class PythonSysPathRules:
    """Responsibilities: _sys.path alias configuration_, _path mutation diagnostics_."""

    def __init__(
        self,
        container_aliases: PythonContainerAliasesContract,
        node_index: PythonAstNodeIndexContract,
        reference_aliases: PythonReferenceAliasesContract,
    ) -> None:
        """Responsibilities: _sys.path diagnostics setup_."""
        import_aliases: PythonSysPathImportAliasesContract = PythonSysPathImportAliases(
            node_index,
        )
        aliases = PythonSysPathAliases(container_aliases, node_index, import_aliases, reference_aliases)
        references = PythonSysPathReferences(
            aliases,
            import_aliases,
            container_aliases.container_values(),
            node_index,
        )
        self._aliases: PythonSysPathStateContract = aliases
        self._references: PythonSysPathReferencesContract = references

    def configure(self, tree: ast.Module) -> None:
        """Responsibilities: _sys.path alias setup_."""
        self._aliases.configure(tree)
        self._references.configure(tree)

    def path_mutation(self, node: ast.AST) -> bool:
        """Responsibilities: _sys.path mutation classification_."""
        match node:
            case ast.Call():
                return self._references.path_call(node)
            case ast.Assign():
                if self._references.path_alias_assignment(node):
                    return False
                return any(self._aliases.path_target(target) for target in node.targets)
            case ast.Delete():
                return any(self._aliases.path_target(target) for target in node.targets)
            case ast.AnnAssign(target=target) | ast.AugAssign(target=target):
                return self._aliases.path_target(target)
            case _:
                return False
