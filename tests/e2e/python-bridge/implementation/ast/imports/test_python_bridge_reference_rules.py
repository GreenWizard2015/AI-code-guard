import io
import json
import unittest
from pathlib import Path

from implementation.python_json_adapter import PythonJsonAdapter
from path_python_bridge_file_io import PathPythonBridgeFileIO
from python_ast_adapter_test_helper import PythonAstAdapterTestHelper
from python_bridge_entrypoint_options import PythonBridgeEntrypointOptions
from python_bridge_input import PythonBridgeInput
from python_bridge_transport_assembly import PythonBridgeTransportAssembly

from tests.python.constants import INSTANCE_SOURCE


class PythonBridgeReferenceTest(unittest.TestCase):
    """Responsibilities: _instance owner checks_, _method call references_."""

    def test_reference_tracking(self) -> None:
        """Responsibilities: _reference tracking verification_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        output = io.StringIO()
        json_adapter = PythonJsonAdapter()
        entrypoint = PythonBridgeTransportAssembly(
            PythonBridgeEntrypointOptions(
                python_ast_test_helper.python_ast_bridge(),
                io.StringIO(),
                output,
                PythonBridgeInput(PathPythonBridgeFileIO(Path())),
                json_adapter,
                json_adapter,
            ),
        )
        entrypoint.run_text(INSTANCE_SOURCE)
        parsed = json.loads(output.getvalue())
        references = parsed["references"]["call_references"]
        model_calls = [
            f"{reference['name']}:{reference['owner']}" for reference in references if reference["name"] == "save"
        ]

        self.assertEqual(model_calls, ["save:Model", "save:Model"])

    def test_reports_owner_for_a_single_method_call(self) -> None:
        """Responsibilities: _single method owner reporting_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        output = io.StringIO()
        json_adapter = PythonJsonAdapter()
        entrypoint = PythonBridgeTransportAssembly(
            PythonBridgeEntrypointOptions(
                python_ast_test_helper.python_ast_bridge(),
                io.StringIO(),
                output,
                PythonBridgeInput(PathPythonBridgeFileIO(Path())),
                json_adapter,
                json_adapter,
            ),
        )
        entrypoint.run_text("class Record:\n    def save(self):\n        return None\n\nRecord().save()\n")
        parsed = json.loads(output.getvalue())
        references = parsed["references"]["call_references"]
        save_calls = [reference for reference in references if reference["name"] == "save"]

        self.assertEqual(len(save_calls), 1)
        self.assertEqual(save_calls[0]["owner"], "Record")
