from implementation.ast.protocols import PythonStructureIssuesContract
from implementation.references.protocols import PythonReferenceAliasesContract
from protocols import PythonImportRulesContract, PythonReferenceCollectorContract


class PythonAstImportState:
    """Responsibilities: _import state_, _reference state_."""

    def __init__(
        self,
        import_rules: PythonImportRulesContract,
        structure_issues: PythonStructureIssuesContract,
        reference_aliases: PythonReferenceAliasesContract,
        references: PythonReferenceCollectorContract,
    ) -> None:
        """Responsibilities: _import state initialization_."""
        self._import_rules: PythonImportRulesContract = import_rules
        self._structure_issues: PythonStructureIssuesContract = structure_issues
        self._reference_aliases: PythonReferenceAliasesContract = reference_aliases
        self._references: PythonReferenceCollectorContract = references

    def import_rules(self) -> PythonImportRulesContract:
        """Responsibilities: _import rule access_."""
        return self._import_rules

    def structure_issues(self) -> PythonStructureIssuesContract:
        """Responsibilities: _structure issue access_."""
        return self._structure_issues

    def reference_aliases(self) -> PythonReferenceAliasesContract:
        """Responsibilities: _reference alias access_."""
        return self._reference_aliases

    def references(self) -> PythonReferenceCollectorContract:
        """Responsibilities: _reference collection access_."""
        return self._references
