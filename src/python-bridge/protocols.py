from __future__ import annotations

import ast
import os
from pathlib import Path
from typing import TYPE_CHECKING, BinaryIO, Protocol, TextIO

if TYPE_CHECKING:
    from implementation.ast.adapter_protocols import PythonTimeAdapterProtocol
    from implementation.ast.protocols import (
        PythonAstNodeFactoryAdapterProtocol,
        PythonAstNodeIndexContract,
        PythonAstSourceAdapterProtocol,
        PythonAstTraversalAdapterProtocol,
        PythonCodingIssueTimingContract,
        PythonSourceSegmentsContract,
    )
    from implementation.protocols import JsonValueViewContract, PythonJsonAdapterProtocol
    from implementation.references.protocols import (
        PythonContainerAliasesContract,
        PythonContainerKeysContract,
        PythonContainerValuesContract,
        PythonReferenceAliasesContract,
        PythonScopedTypeAliasesContract,
    )
    from implementation.types import CallablePythonRuleStage, JsonObject


class PythonAstParseOutcomeContract(Protocol):
    """Responsibilities: _source outcome contract_, _timing access_."""

    def source_code(self) -> str: ...

    def duration_ms(self) -> float: ...

    def failed(self) -> bool: ...

    def syntax_tree(self) -> ast.Module: ...

    def issue_line(self) -> int: ...

    def issue_message(self) -> str: ...


class PythonModuleInstanceCollectorContract(Protocol):
    """Responsibilities: _module instance collection contract_."""

    def collect(self) -> list[JsonObject]: ...


class PythonAstContentTreeContract(Protocol):
    """Responsibilities: _AST content collection boundary_."""

    def container_aliases(self) -> PythonContainerAliasesContract: ...

    def timings_data(self) -> dict[str, float]: ...


class PythonReferenceCollectorContract(Protocol):
    """Responsibilities: _Python reference collection_."""

    def collect_references(self) -> list[JsonObject]: ...

    def timings_data(self) -> dict[str, float]: ...


class PythonAstContentContract(Protocol):
    """Responsibilities: _Python AST content collection_."""

    def collect(self) -> JsonObject: ...


class PythonAstTimedResultContract(Protocol):
    """Responsibilities: _AST timing values_."""

    def ast_data(self) -> JsonObject: ...

    def syntax_duration(self) -> float: ...

    def normalization_duration(self) -> float: ...

    def stage_times(self) -> dict[str, float]: ...


class PythonAstBridgeContract(Protocol):
    """Responsibilities: _Python bridge operations_."""

    def source_ast(self, text: str) -> JsonObject: ...

    def source_ast_input(self, source_code: str) -> PythonAstParseOutcomeContract: ...

    def source_ast_timed(self, parse_result: PythonAstParseOutcomeContract) -> PythonAstTimedResultContract: ...


class PythonBridgeOutputContract(Protocol):
    """Responsibilities: _bridge response writing_."""

    def write(self, result: JsonObject) -> None: ...


class PythonImportNodesContract(Protocol):
    """Responsibilities: _Python import record collection_."""

    def import_records(self) -> list[JsonObject]: ...


class PythonBridgeInputContract(Protocol):
    """Responsibilities: _bridge input source resolution_."""

    def resolve(self, source: str) -> str: ...


class PythonBridgeEntrypointOptionsContract(Protocol):
    """Responsibilities: _entrypoint dependency access_, _bridge configuration boundary_."""

    def bridge(self) -> PythonAstBridgeContract: ...

    def input_stream(self) -> TextIO: ...

    def output_stream(self) -> TextIO: ...

    def input_source(self) -> PythonBridgeInputContract: ...

    def json_reader(self) -> JsonValueViewContract: ...

    def json_adapter(self) -> PythonJsonAdapterProtocol: ...


class PythonBridgeWorkerContract(Protocol):
    """Responsibilities: _worker request processing_."""

    def run(self, input_buffer: BinaryIO, output_buffer: BinaryIO) -> None: ...


class PythonBatchSourcesContract(Protocol):
    """Responsibilities: _worker batch identity_, _batch source mapping_."""

    @property
    def batch_id(self) -> str: ...

    @property
    def sources(self) -> dict[str, str]: ...


class PythonBridgeFileIOContract(Protocol):
    """Responsibilities: _stable path resolution_, _filesystem source access_."""

    def absolute_path(self, path: Path) -> Path: ...

    def file_present(self, path: Path) -> bool: ...

    def source_content(self, source: os.PathLike[str]) -> str: ...


class PythonSysPathAliasesContract(Protocol):
    """Responsibilities: _sys path alias contract_."""

    def path_mutating(self, name: str) -> bool: ...

    def path_mutator_name(self, name: str) -> bool: ...


class PythonSysPathReferencesContract(Protocol):
    """Responsibilities: _sys path references contract_."""

    def path_alias_assignment(self, node: ast.AST) -> bool: ...

    def path_call(self, node: ast.Call) -> bool: ...


class PythonSysPathRulesContract(Protocol):
    """Responsibilities: _sys path rules contract_."""

    def configure(self, tree: ast.Module) -> None: ...

    def path_mutation(self, node: ast.AST) -> bool: ...


class PythonImportRulesContract(Protocol):
    """Responsibilities: _Python import diagnostics contract_."""

    def import_issues(self, tree: ast.Module) -> list[JsonObject]: ...


class PythonCodingIssueNodeContract(Protocol):
    """Responsibilities: _timed AST rule dispatch_."""

    def timed_stage(
        self,
        node: ast.AST,
        stage: CallablePythonRuleStage,
        stage_name: str,
    ) -> list[JsonObject]: ...

    def timed_precedence(self, node: ast.AST) -> list[JsonObject]: ...


class PythonAstAdapterSetContract(Protocol):
    """Responsibilities: _Python AST adapter bundle_."""

    @property
    def traversal(self) -> PythonAstTraversalAdapterProtocol: ...

    @property
    def source(self) -> PythonAstSourceAdapterProtocol: ...

    @property
    def node_factory(self) -> PythonAstNodeFactoryAdapterProtocol: ...

    @property
    def time(self) -> PythonTimeAdapterProtocol: ...


class PythonRuleStageEntryContract(Protocol):
    """Responsibilities: _rule stage operation_, _rule timing label_."""

    @property
    def stage(self) -> CallablePythonRuleStage: ...

    @property
    def name(self) -> str: ...


class PythonAstCodingIssueInputsContract(Protocol):
    """Responsibilities: _coding issue source_, _AST reference dependencies_."""

    @property
    def tree(self) -> ast.Module: ...

    @property
    def source(self) -> str: ...

    @property
    def node_index(self) -> PythonAstNodeIndexContract: ...

    @property
    def source_segments(self) -> PythonSourceSegmentsContract: ...

    @property
    def container_aliases(self) -> PythonContainerAliasesContract: ...

    @property
    def container_values(self) -> PythonContainerValuesContract: ...

    @property
    def container_keys(self) -> PythonContainerKeysContract: ...

    @property
    def type_aliases(self) -> PythonScopedTypeAliasesContract: ...

    @property
    def reference_aliases(self) -> PythonReferenceAliasesContract: ...

    @property
    def ast_adapters(self) -> PythonAstAdapterSetContract: ...


class PythonAstCodingIssueResultContract(Protocol):
    """Responsibilities: _coding issue diagnostics_, _analysis timing results_."""

    @property
    def issues(self) -> list[JsonObject]: ...

    @property
    def timings(self) -> dict[str, float]: ...


class PythonRuleNodeDispatchContract(Protocol):
    """Responsibilities: _node rule stages_, _node precedence eligibility_."""

    @property
    def stages(self) -> list[PythonRuleStageEntryContract]: ...

    @property
    def checks_precedence(self) -> bool: ...

    @property
    def checks_proxy(self) -> bool: ...


class PythonCodingIssueCollectorContract(Protocol):
    """Responsibilities: _Python issue collection contract_."""

    def timing(self) -> PythonCodingIssueTimingContract: ...

    def collect(self) -> list[JsonObject]: ...


class PythonCodingIssueContainerAliasesContract(Protocol):
    """Responsibilities: _rule container alias groups_."""

    @property
    def container_aliases(self) -> PythonContainerAliasesContract: ...

    @property
    def union_container_aliases(self) -> PythonContainerAliasesContract: ...

    @property
    def field_container_aliases(self) -> PythonContainerAliasesContract: ...

    @property
    def simple_container_aliases(self) -> PythonContainerAliasesContract: ...

    @property
    def subtest_container_aliases(self) -> PythonContainerAliasesContract: ...

    @property
    def factory_container_aliases(self) -> PythonContainerAliasesContract: ...

    @property
    def exception_container_aliases(self) -> PythonContainerAliasesContract: ...

    @property
    def dynamic_container_aliases(self) -> PythonContainerAliasesContract: ...

    @property
    def decorator_container_aliases(self) -> PythonContainerAliasesContract: ...


class PythonCodingIssueValueAliasesContract(Protocol):
    """Responsibilities: _rule value alias groups_."""

    @property
    def container_values(self) -> PythonContainerValuesContract: ...

    @property
    def container_keys(self) -> PythonContainerKeysContract: ...

    @property
    def type_aliases(self) -> PythonScopedTypeAliasesContract: ...

    @property
    def reference_aliases(self) -> PythonReferenceAliasesContract: ...
