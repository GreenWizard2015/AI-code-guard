from __future__ import annotations

import ast

from implementation.ast.callables.coding_issue_aliases import (
    PythonCodingIssueAliases,
    PythonCodingIssueContainerAliases,
    PythonCodingIssueValueAliases,
)
from implementation.ast.callables.python_scoped_type_aliases import PythonScopedTypeAliases
from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.references.aliases.python_container_assembly import PythonContainerAssembly
from implementation.references.aliases.python_reference_aliases import PythonReferenceAliases
from implementation.references.data_models import PythonReferenceAliasState
from implementation.references.protocols import PythonContainerAliasesContract


class PythonCollectorAliasFactory:
    """Responsibilities: _coding issue aliases_, _reference alias assembly_."""

    def aliases(
        self,
        container_aliases: list[PythonContainerAliasesContract],
        value_assembly: PythonContainerAssembly,
        tree: ast.AST,
        index: PythonAstNodeIndex,
    ) -> PythonCodingIssueAliases:
        """Responsibilities: _coding issue alias assembly_."""
        type_aliases = PythonScopedTypeAliases(tree, index, PythonAstSourceAdapter())
        reference_aliases = PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter())
        value_aliases = PythonCodingIssueValueAliases(
            value_assembly.container_values(),
            value_assembly.container_keys(),
            type_aliases,
            reference_aliases,
        )
        return PythonCodingIssueAliases(
            PythonCodingIssueContainerAliases(*container_aliases),
            value_aliases,
        )
