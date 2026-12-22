from __future__ import annotations

import ast

from implementation.ast.adapter_protocols import PythonAstAdapterSetContract, PythonTimeAdapterProtocol
from implementation.ast.callables.python_ast_coding_issues import (
    PythonAstCodingIssues,
)
from implementation.ast.callables.python_ast_tree_dependencies import (
    PythonAstTreeDependencies,
)
from implementation.ast.callables.types import (
    PythonAstCodingIssueInputs,
    PythonClassNodeOptions,
)
from implementation.ast.class_nodes.python_class_node import (
    PythonClassNode,
)
from implementation.ast.imports.python_ast_core_dependencies import (
    PythonAstCoreDependencies,
)
from implementation.ast.python_ast_tree_assembler_options_adapter import (
    PythonAstTreeAssemblerOptionsAdapter,
)
from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.imports.python_ast_node_selection import PythonAstNodeSelection
from implementation.ast.protocols import (
    PythonAstCoreDependenciesContract,
    PythonAstNodeIndexContract,
    PythonAstTreeStateContract,
    PythonSourceSegmentsContract,
)
from implementation.ast.python_ast_content import PythonAstContent
from implementation.ast.python_ast_tree_assembler import PythonAstTreeAssembler
from implementation.references.protocols import (
    PythonContainerAliasesContract,
    PythonScopedTypeAliasesContract,
)
from implementation.types import JsonObject


class PythonAstTree:
    """Responsibilities: _Python syntax tree_, _AST hierarchy_."""

    _source: str
    _tree: ast.Module
    _source_segments: PythonSourceSegmentsContract
    _container_aliases: PythonContainerAliasesContract
    _type_aliases: PythonScopedTypeAliasesContract
    _tree_state: PythonAstTreeStateContract
    _node_selection: PythonAstNodeSelection
    _ast_adapters: PythonAstAdapterSetContract
    _performance_counter: PythonTimeAdapterProtocol
    _timings: dict[str, float]

    def _class_node(
        self,
        node: ast.ClassDef,
        node_index: PythonAstNodeIndexContract,
        container_aliases: PythonContainerAliasesContract,
    ) -> JsonObject:
        """Responsibilities: _class node construction_."""
        builder = PythonClassNode(
            PythonClassNodeOptions(
                node,
                self._source,
                node_index,
                self._source_segments,
                container_aliases,
                self._type_aliases,
                self._tree.body,
                self._ast_adapters.source,
                self._ast_adapters.node_factory,
                self._ast_adapters.traversal,
            ),
        )
        return builder.result

    def __init__(
        self,
        source: str,
        syntax_tree: ast.Module,
        node_index: PythonAstNodeIndexContract,
        ast_adapters: PythonAstAdapterSetContract,
    ) -> None:
        """Responsibilities: _reusable source initialization_."""
        core_dependencies: PythonAstCoreDependenciesContract = PythonAstCoreDependencies(source, syntax_tree, node_index)
        tree_dependencies = PythonAstTreeDependencies(
            core_dependencies.syntax_tree(),
            core_dependencies.node_index(),
            ast_adapters.source,
        )
        type_aliases = tree_dependencies.type_aliases()
        callable_statements = tree_dependencies.callable_statements()
        self._performance_counter = ast_adapters.time
        assembler = PythonAstTreeAssembler(
            PythonAstTreeAssemblerOptionsAdapter(core_dependencies, tree_dependencies, ast_adapters),
        )
        core_state = assembler.core_state()
        state = assembler.state(core_state, tree_dependencies)
        core = state.core()
        callables = state.callables()
        callable_statements = callables.callable_statements()
        self._timings: dict[str, float] = {}
        source_dependencies = core.source_dependencies()
        self._source: str = source
        self._tree: ast.Module = source_dependencies.syntax_tree()
        self._node_selection = PythonAstNodeSelection(source_dependencies.node_index())
        self._source_segments: PythonSourceSegmentsContract = source_dependencies.source_segments()
        self._container_aliases: PythonContainerAliasesContract = core.container_aliases()
        self._type_aliases: PythonScopedTypeAliasesContract = type_aliases
        self._tree_state = state
        self._ast_adapters = ast_adapters

    def tree(self) -> ast.Module:
        """Responsibilities: _Python AST access_."""
        return self._tree

    def class_nodes(self) -> list[JsonObject]:
        """Responsibilities: _class node collection_."""
        node_index = self._tree_state.core().source_dependencies().node_index()
        nodes = self._node_selection.class_definitions(self._tree)
        container_aliases = self._container_aliases
        for statement in self._tree.body:
            container_aliases.observe(statement)
        return [self._class_node(node, node_index, container_aliases) for node in nodes]

    def coding_issues(self) -> list[JsonObject]:
        """Responsibilities: _collection Python coding issues_."""
        runner = PythonAstCodingIssues(
            PythonAstCodingIssueInputs(
                self._tree,
                self._source,
                self._tree_state.core().source_dependencies().node_index(),
                self._source_segments,
                self._container_aliases,
                self._tree_state.core().container_values(),
                self._tree_state.core().container_keys(),
                self._type_aliases,
                self._tree_state.imports().reference_aliases(),
                self._ast_adapters,
            ),
            self._performance_counter,
        )
        issues = runner.issues()
        for name, duration_ms in runner.timings_data().items():
            self._timings.update({f"coding-issues.{name}": duration_ms})
        return issues

    def timings_data(self) -> dict[str, float]:
        """Responsibilities: _AST stage timing access_."""
        return self._timings

    def ast(self) -> JsonObject:
        """Responsibilities: _combination normalization AST content_."""
        content_collector = PythonAstContent(self, self._performance_counter)
        content: JsonObject = content_collector.collect()
        return {
            "language": "python",
            "type_members": {},
            **content,
        }

    def analysis_state(self) -> PythonAstTreeStateContract:
        """Responsibilities: _AST analysis state groups_."""
        return self._tree_state
