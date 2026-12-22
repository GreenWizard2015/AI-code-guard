from implementation.ast.adapter_protocols import PythonTimeAdapterProtocol
from implementation.ast.protocols import PythonAstCoreStateContract
from implementation.ast.protocols import PythonAstImportStateContract
from implementation.ast.protocols import PythonAstNodeFactoryAdapterProtocol
from implementation.ast.protocols import PythonStructureIssuesContract
from implementation.ast.imports.python_sys_path_rules import PythonSysPathRules
from implementation.ast.states.python_ast_import_state import PythonAstImportState
from implementation.ast.type_declarations.annotation_names import AnnotationNames
from implementation.references.calls.call_returns import CallReturns
from implementation.references.data_models import PythonReferenceCollectorOptions
from implementation.references.python_reference_collector import PythonReferenceCollector
from implementation.references.python_reference_state import PythonReferenceState
from implementation.rules.import_rules import ImportRules
from implementation.rules.python_syntax.python_dynamic_import_names import PythonDynamicImportNames
from implementation.rules.python_syntax.python_dynamic_import_references import PythonDynamicImportReferences
from implementation.rules.python_syntax.protocols import PythonDynamicImportNamesContract
from implementation.rules.python_syntax.types import PythonDynamicImportNamesOptions
from implementation.references.protocols import PythonReferenceAliasesContract
from protocols import PythonImportRulesContract, PythonReferenceCollectorContract, PythonSysPathRulesContract


class PythonAstImportStateAssembly:
    """Responsibilities: _import rules assembly_, _reference collector assembly_, _analysis state assembly_."""

    _core: PythonAstCoreStateContract
    _reference_aliases: PythonReferenceAliasesContract
    _structure_issues: PythonStructureIssuesContract
    _performance_counter: PythonTimeAdapterProtocol
    _node_factory: PythonAstNodeFactoryAdapterProtocol

    def _dynamic_import_names(self, core: PythonAstCoreStateContract) -> PythonDynamicImportNamesContract:
        """Responsibilities: _dynamic import name collection_."""
        container_aliases = core.container_aliases()
        module_aliases: dict[str, str] = {}
        builtin_module_aliases: set[str] = set()
        function_aliases: dict[str, str] = {}
        references = PythonDynamicImportReferences(
            module_aliases,
            builtin_module_aliases,
            function_aliases,
            core.container_values(),
        )
        return PythonDynamicImportNames(
            PythonDynamicImportNamesOptions(
                container_aliases=container_aliases,
                references=references,
                module_aliases=module_aliases,
                builtin_module_aliases=builtin_module_aliases,
                function_aliases=function_aliases,
                assignment_aliases=self._reference_aliases,
            ),
        )

    def _sys_path_rules(self, core: PythonAstCoreStateContract) -> PythonSysPathRulesContract:
        """Responsibilities: _sys.path rules_."""
        return PythonSysPathRules(
            core.container_aliases(),
            core.source_dependencies().node_index(),
            self._reference_aliases,
        )

    def __init__(
        self,
        core: PythonAstCoreStateContract,
        reference_aliases: PythonReferenceAliasesContract,
        performance_counter: PythonTimeAdapterProtocol,
        node_factory: PythonAstNodeFactoryAdapterProtocol,
    ) -> None:
        """Responsibilities: _import analysis assembly dependencies_."""
        self._core = core
        self._reference_aliases = reference_aliases
        self._structure_issues = core.source_dependencies().structure_issues()
        self._performance_counter = performance_counter
        self._node_factory = node_factory

    def state(self) -> PythonAstImportStateContract:
        """Responsibilities: _import analysis state construction_."""
        return PythonAstImportState(
            self.import_rules(),
            self._structure_issues,
            self._reference_aliases,
            self.reference_collector(),
        )

    def import_rules(self) -> PythonImportRulesContract:
        """Responsibilities: _Python import rule assembly_."""
        node_index = self._core.source_dependencies().node_index()
        core = self._core
        dynamic_import_names = self._dynamic_import_names(core)
        sys_path_rules = self._sys_path_rules(core)
        return ImportRules(dynamic_import_names, sys_path_rules, node_index)

    def reference_collector(self) -> PythonReferenceCollectorContract:
        """Responsibilities: _Python reference collector assembly_."""
        core = self._core
        dependencies = core.source_dependencies()
        node_index = dependencies.node_index()
        annotation_names = AnnotationNames(node_index)
        call_returns = CallReturns(annotation_names, node_index)
        reference_options = PythonReferenceCollectorOptions(
            tree=dependencies.syntax_tree(),
            call_returns=call_returns,
            node_index=node_index,
            call_return_state=call_returns.return_state(),
            state=PythonReferenceState(),
        )
        return PythonReferenceCollector(reference_options, self._performance_counter, self._node_factory)
