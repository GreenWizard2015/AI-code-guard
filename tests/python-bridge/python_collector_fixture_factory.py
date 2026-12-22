from __future__ import annotations

import ast

from implementation.ast.callables.coding_issue_options import (
    PythonCodingIssueCollectorOptions,
    PythonCodingIssueRules,
    PythonCodingIssueSource,
)
from implementation.references.aliases.python_container_assembly import PythonContainerAssembly
from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.ast.imports.source_segments import SourceSegments
from implementation.rules.control_flow.python_terminal_branch_rules import PythonTerminalBranchRules
from python_collector_alias_factory import PythonCollectorAliasFactory
from python_collector_container_factory import PythonCollectorContainerFactory


class PythonCollectorFixtureOptionsFactory:
    """Responsibilities: _collector source preparation_, _analysis dependency assembly_."""

    def container_assembly(self, index: PythonAstNodeIndex) -> PythonContainerAssembly:
        """Responsibilities: _container analysis test assembly_."""
        factory = PythonCollectorContainerFactory()
        assembly = factory.container_assembly(index)
        return assembly

    def create(self, tree: ast.AST, source: str) -> PythonCodingIssueCollectorOptions:
        """Responsibilities: _coding collector fixture creation_."""
        index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        container_factory = PythonCollectorContainerFactory()
        assemblies = container_factory.assemblies(index)
        container_aliases = container_factory.container_aliases(assemblies)
        value_assembly = assemblies[0]
        alias_factory = PythonCollectorAliasFactory()
        aliases = alias_factory.aliases(container_aliases, value_assembly, tree, index)
        source_segments = SourceSegments(source, index.ast_module_adapter())
        coding_source = PythonCodingIssueSource(tree, source, source_segments, index)
        return PythonCodingIssueCollectorOptions(
            coding_source,
            aliases,
            PythonCodingIssueRules(PythonTerminalBranchRules()),
        )
