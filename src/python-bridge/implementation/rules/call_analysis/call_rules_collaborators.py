from __future__ import annotations

from implementation.protocols import (
    PythonCallReflectionIndexContract,
    PythonTemporaryResultAccessContract,
)
from implementation.rules.call_analysis.options_protocols import CallRulesOptionsContract
from implementation.rules.call_analysis.testing.protocols import PythonTestTimeDependencyContract
from implementation.rules.call_analysis.types import (
    CallRulesCollaboratorsContract,
    PythonCallMethodAnalysisContract,
    PythonCallReflectionRulesContract,
)
from implementation.rules.protocols import PythonDowncastAnalysisContract


class CallRulesCollaborators(CallRulesCollaboratorsContract):
    """Responsibilities: _call analysis dependencies_, _call timing state_."""

    _options: CallRulesOptionsContract
    _temporary_result_access: PythonTemporaryResultAccessContract
    _protocol_downcast: PythonDowncastAnalysisContract
    _reflection_names: PythonCallReflectionIndexContract
    _test_time_dependency: PythonTestTimeDependencyContract
    _reflection_rules: PythonCallReflectionRulesContract
    _call_method_analysis: PythonCallMethodAnalysisContract
    _timings: dict[str, float]

    def __init__(
        self,
        options: CallRulesOptionsContract,
        temporary_result_access: PythonTemporaryResultAccessContract,
        protocol_downcast: PythonDowncastAnalysisContract,
        reflection_names: PythonCallReflectionIndexContract,
        test_time_dependency: PythonTestTimeDependencyContract,
        reflection_rules: PythonCallReflectionRulesContract,
        call_method_analysis: PythonCallMethodAnalysisContract,
        timings: dict[str, float],
    ) -> None:
        """Responsibilities: _dependency initialization_."""
        self._options = options
        self._temporary_result_access = temporary_result_access
        self._protocol_downcast = protocol_downcast
        self._reflection_names = reflection_names
        self._test_time_dependency = test_time_dependency
        self._reflection_rules = reflection_rules
        self._call_method_analysis = call_method_analysis
        self._timings = timings

    def options(self) -> CallRulesOptionsContract:
        """Responsibilities: _classification options access_."""
        return self._options

    def temporary_result_access(self) -> PythonTemporaryResultAccessContract:
        """Responsibilities: _temporary result analysis access_."""
        return self._temporary_result_access

    def protocol_downcast(self) -> PythonDowncastAnalysisContract:
        """Responsibilities: _Protocol downcast analysis access_."""
        return self._protocol_downcast

    def reflection_names(self) -> PythonCallReflectionIndexContract:
        """Responsibilities: _reflection name access_."""
        return self._reflection_names

    def test_time_dependency(self) -> PythonTestTimeDependencyContract:
        """Responsibilities: _test time analysis access_."""
        return self._test_time_dependency

    def reflection_rules(self) -> PythonCallReflectionRulesContract:
        """Responsibilities: _reflection rule access_."""
        return self._reflection_rules

    def call_method_analysis(self) -> PythonCallMethodAnalysisContract:
        """Responsibilities: _call method analysis access_."""
        return self._call_method_analysis

    def timings(self) -> dict[str, float]:
        """Responsibilities: _call rule timing state_."""
        return self._timings
