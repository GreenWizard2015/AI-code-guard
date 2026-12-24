from __future__ import annotations

import ast
from collections.abc import Sequence
from typing import TYPE_CHECKING, Protocol

from implementation.ast.adapter_protocols import (
    PythonAstAdapterSetContract,
    PythonAstNodeFactoryAdapterProtocol,
    PythonAstSourceAdapterProtocol,
    PythonAstTraversalAdapterProtocol,
)
from implementation.ast.callable_protocols import (
    PythonCallableArgumentContextContract,
    PythonCallableArgumentsContract,
    PythonCallableConditionContextContract,
    PythonCallableMetricsContract,
    PythonCallableSourceSpanAnalysisContract,
    PythonCallableStatementsContract,
    PythonCodingIssueTimingContract,
    PythonFunctionNode,
    PythonFunctionNodeContextContract,
    PythonFunctionOwnerContract,
    PythonFunctionOwnerNode,
    PythonFunctionSelectorContract,
    PythonSubtestAliasesContract,
    PythonTestAssertionAliasesContract,
    PythonTestAssertionDataContract,
    PythonTestOrderDependencyContract,
)
from implementation.ast.class_nodes.protocols import (
    PythonClassFieldRecordContract,
    PythonClassNodeDetailsContract,
    PythonClassNodeFieldsContract,
    PythonInstanceFieldNamesContract,
    PythonInstanceFieldRecordsContract,
    PythonSlotFieldsContract,
    PythonUntypedClassFieldsContract,
)
from implementation.ast.content_protocols import (
    PythonAstContentCollectorContract,
    PythonAstContentTreeViewContract,
)
from implementation.ast.imports.python_ast_parent_map_types import PythonAstParentGraph

__all__ = [
    "PythonAstContentCollectorContract",
    "PythonAstContentTreeViewContract",
    "PythonAstNodeFactoryAdapterProtocol",
    "PythonAstSourceAdapterProtocol",
    "PythonAstTraversalAdapterProtocol",
    "PythonCallableArgumentContextContract",
    "PythonCallableArgumentsContract",
    "PythonCallableConditionContextContract",
    "PythonCallableMetricsContract",
    "PythonCallableSourceSpanAnalysisContract",
    "PythonCallableStatementsContract",
    "PythonClassFieldRecordContract",
    "PythonClassNodeDetailsContract",
    "PythonClassNodeFieldsContract",
    "PythonCodingIssueTimingContract",
    "PythonFunctionNode",
    "PythonFunctionNodeContextContract",
    "PythonFunctionOwnerContract",
    "PythonFunctionOwnerNode",
    "PythonFunctionSelectorContract",
    "PythonInstanceFieldNamesContract",
    "PythonInstanceFieldRecordsContract",
    "PythonSlotFieldsContract",
    "PythonSubtestAliasesContract",
    "PythonTestAssertionAliasesContract",
    "PythonTestAssertionDataContract",
    "PythonTestOrderDependencyContract",
    "PythonUntypedClassFieldsContract",
]

if TYPE_CHECKING:
    from implementation.references.protocols import (
        PythonContainerAliasesContract,
        PythonContainerKeysContract,
        PythonContainerValuesContract,
        PythonReferenceAliasesContract,
        PythonScopedTypeAliasesContract,
    )
    from implementation.types import (
        JsonObject,
        LiteralMetadata,
        PythonAstParentIndex,
    )
    from protocols import (
        PythonImportNodesContract,
        PythonImportRulesContract,
        PythonModuleInstanceCollectorContract,
        PythonReferenceCollectorContract,
    )


class PythonTypeDeclarationCollectorContract(Protocol):
    """Responsibilities: _type declaration collection contract_."""

    def type_alias_annotation(self, annotation: ast.AST) -> bool: ...

    def declarations(self, nodes: list[ast.AST]) -> list[JsonObject]: ...


class PythonLiteralMetadataContract(Protocol):
    """Responsibilities: _literal metadata collection_."""

    def collect(self) -> LiteralMetadata: ...


class PythonAstParserContract(Protocol):
    """Responsibilities: _parsed AST response contract_."""

    def __init__(
        self,
        source: str,
        syntax_tree: ast.Module,
        node_index: PythonAstNodeIndexContract,
        ast_adapters: PythonAstAdapterSetContract,
    ) -> None: ...

    def ast(self) -> JsonObject: ...

    def timings_data(self) -> dict[str, float]: ...


class PythonAstReferenceContentContract(Protocol):
    """Responsibilities: _AST reference content collection_."""

    def collect(self) -> JsonObject: ...


class PythonAstMetadataContract(Protocol):
    """Responsibilities: _AST metadata analysis_."""

    def export_names(self) -> list[str]: ...

    def docstring_locations(self) -> list[JsonObject]: ...


class PythonModuleInstanceStatementContract(Protocol):
    """Responsibilities: _module statement aliases_."""

    def node(self) -> ast.AST: ...

    def main_guard(self) -> bool: ...

    def assignment_value(self) -> ast.expr: ...

    def assignment_target_values(
        self,
        reference_aliases: PythonReferenceAliasesContract,
    ) -> dict[str, ast.AST]: ...


class PythonModuleInstanceAliasStateContract(Protocol):
    """Responsibilities: _module instance alias state_."""

    def record(self, statement: PythonModuleInstanceStatementContract) -> None: ...

    def instance_records(self, value: ast.AST) -> list[JsonObject]: ...


class PythonScopedTypeAliasIndexContract(Protocol):
    """Responsibilities: _scoped type alias indexing_."""

    def source_tree(self) -> ast.AST: ...

    def source_node_index(self) -> PythonAstNodeIndexContract: ...

    def source_adapter(self) -> PythonAstSourceAdapterProtocol: ...

    def add_alias(self, name: str, target: str, scope: ast.AST, line: int) -> None: ...


class PythonStoredSymbolContextContract(Protocol):
    """Responsibilities: _symbol classification inputs_."""

    def tree(self) -> ast.AST: ...

    def node_index(self) -> PythonAstNodeIndexContract: ...

    def callable_arguments(self) -> PythonCallableArgumentsContract: ...

    def type_collector(self) -> PythonTypeDeclarationCollectorContract: ...


class PythonResponsibilityTargetsContract(Protocol):
    """Responsibilities: _responsibility target collection_."""

    def collect(self) -> list[JsonObject]: ...


class PythonAstCoreStateContract(Protocol):
    """Responsibilities: _AST core state_."""

    def source_dependencies(self) -> PythonAstCoreDependenciesContract: ...
    def container_aliases(self) -> PythonContainerAliasesContract: ...
    def container_values(self) -> PythonContainerValuesContract: ...
    def container_keys(self) -> PythonContainerKeysContract: ...


class PythonAstCallableDependenciesContract(Protocol):
    """Responsibilities: _callable dependency access_."""

    def function_nodes(self) -> PythonFunctionNodesContract: ...
    def symbols(self) -> PythonAstSymbolNodesContract: ...


class PythonAstCallableDependenciesOptionsContract(Protocol):
    """Responsibilities: _callable tree inputs_, _callable reference access_."""

    @property
    def tree(self) -> ast.Module: ...

    @property
    def node_index(self) -> PythonAstNodeIndexContract: ...

    @property
    def source_segments(self) -> PythonSourceSegmentsContract: ...

    @property
    def container_aliases(self) -> PythonContainerAliasesContract: ...

    @property
    def type_aliases(self) -> PythonScopedTypeAliasesContract: ...

    @property
    def source_adapter(self) -> PythonAstSourceAdapterProtocol: ...

    @property
    def traversal(self) -> PythonAstTraversalAdapterProtocol: ...


class PythonAstCallableStateContract(Protocol):
    """Responsibilities: _AST callable state_."""

    def function_nodes(self) -> PythonFunctionNodesContract: ...
    def symbols(self) -> PythonAstSymbolNodesContract: ...
    def callable_statements(self) -> PythonCallableStatementsContract: ...


class PythonAstImportStateContract(Protocol):
    """Responsibilities: _AST import state_."""

    def import_rules(self) -> PythonImportRulesContract: ...
    def structure_issues(self) -> PythonStructureIssuesContract: ...
    def reference_aliases(self) -> PythonReferenceAliasesContract: ...
    def references(self) -> PythonReferenceCollectorContract: ...


class PythonAstCoreDependenciesContract(Protocol):
    """Responsibilities: _core AST dependency access_."""

    def syntax_tree(self) -> ast.Module: ...
    def node_index(self) -> PythonAstNodeIndexContract: ...
    def import_nodes(self) -> PythonImportNodesContract: ...
    def source_segments(self) -> PythonSourceSegmentsContract: ...
    def structure_issues(self) -> PythonStructureIssuesContract: ...


class PythonAstTreeDependenciesContract(Protocol):
    """Responsibilities: _tree dependency access_."""

    def callable_statements(self) -> PythonCallableStatementsContract: ...
    def source_span_analysis(self) -> PythonCallableSourceSpanAnalysisContract: ...
    def type_aliases(self) -> PythonScopedTypeAliasesContract: ...

    def source_adapter(self) -> PythonAstSourceAdapterProtocol: ...
    def module_constants(self) -> PythonModuleConstantSpansContract: ...


class PythonAstImportPathStateContract(Protocol):
    """Responsibilities: _import path state contract_."""

    def configure(self, tree: ast.Module) -> None: ...
    def path_mutation(self, node: ast.AST) -> bool: ...


class PythonAstReferenceStateContract(Protocol):
    """Responsibilities: _reference state contract_."""

    def aliases(self) -> PythonReferenceAliasesContract: ...
    def collector(self) -> PythonReferenceCollectorContract: ...


class PythonAstTreeStateContract(Protocol):
    """Responsibilities: _AST analysis state groups_."""

    def core(self) -> PythonAstCoreStateContract: ...
    def callables(self) -> PythonAstCallableStateContract: ...
    def imports(self) -> PythonAstImportStateContract: ...

    def tree_dependencies(self) -> PythonAstTreeDependenciesContract: ...


class PythonAstNodeIndexContract(Protocol):
    """Responsibilities: _AST node parent indexing_."""

    def nodes(self, root: ast.AST) -> list[ast.AST]: ...
    def alias_event_nodes(self, root: ast.AST, nodes: Sequence[ast.AST]) -> list[ast.AST]: ...

    def children(self, node: ast.AST) -> list[ast.AST]: ...
    def parents(self, node: ast.AST) -> list[ast.AST]: ...
    def scopes(self, root: ast.AST) -> dict[ast.AST, str]: ...

    def ast_module_adapter(self) -> PythonAstTraversalAdapterProtocol: ...


class PythonAstParentMapIndexContract(Protocol):
    """Responsibilities: _parent map caching_, _parent graph indexing_."""

    def parent_map(self, root: ast.AST) -> PythonAstParentIndex: ...

    def all_parent_map(self, scope_root: ast.AST) -> PythonAstParentGraph: ...


class PythonAstSymbolNodesContract(Protocol):
    """Responsibilities: _Python symbol collection contract_."""

    def named_symbols(self) -> list[JsonObject]: ...
    def type_declarations(self) -> list[JsonObject]: ...
    def module_instances(self) -> list[JsonObject]: ...


class PythonAstSymbolNodesOptionsContract(Protocol):
    """Responsibilities: _symbol analysis inputs_."""

    @property
    def tree(self) -> ast.Module: ...

    @property
    def node_index(self) -> PythonAstNodeIndexContract: ...

    @property
    def callable_arguments(self) -> PythonCallableArgumentsContract: ...

    @property
    def type_collector(self) -> PythonTypeDeclarationCollectorContract: ...

    @property
    def instance_collector(self) -> PythonModuleInstanceCollectorContract: ...


class PythonFunctionNodesContract(Protocol):
    """Responsibilities: _function node collection_."""

    def nodes(self) -> list[JsonObject]: ...
    def source_functions(self) -> list[JsonObject]: ...
    def callable_count(self) -> JsonObject: ...


class PythonSourceSegmentsContract(Protocol):
    """Responsibilities: _source segment operations contract_."""

    def line(self, line_number: int) -> str: ...
    def character_column(self, line: str, byte_column: int) -> int: ...
    def segment(self, node: ast.stmt) -> str: ...
    def significant_characters(self, text: str) -> int: ...


class PythonModuleConstantSpansContract(Protocol):
    """Responsibilities: _module declaration span collection_."""

    def collect_spans(self) -> list[JsonObject]: ...
    def collect_types(self) -> list[JsonObject]: ...
    def collect_protocols(self) -> list[JsonObject]: ...


class PythonStructureIssuesContract(Protocol):
    """Responsibilities: _AST structure diagnostics_."""

    def deep_attribute_accesses(self, tree: ast.Module) -> list[JsonObject]: ...
    def repeated_branches(self, tree: ast.Module) -> list[JsonObject]: ...
