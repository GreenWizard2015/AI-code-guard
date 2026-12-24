import io
import json
import unittest

from implementation.ast.constants import PYTHON_AST_PARALLEL_MINIMUM_SOURCE_CHARACTERS
from implementation.python_json_adapter import PythonJsonAdapter
from python_ast_adapter_test_helper import PythonAstAdapterTestHelper
from python_bridge_worker import PythonBridgeWorker


class PythonBridgeWorkerTest(unittest.TestCase):
    """Responsibilities: _worker request framing_, _batch AST processing_."""

    def test_parallel_parse_selection_balances_file_count_and_source_size(self) -> None:
        """Responsibilities: _parallel parser eligibility_."""
        adapter_helper = PythonAstAdapterTestHelper()
        json_adapter = PythonJsonAdapter()
        worker = PythonBridgeWorker(adapter_helper.python_ast_bridge(), json_adapter, json_adapter)
        small_sources = {f"small_{index}.py": "value = 1\n" for index in range(8)}
        chars_per_large_source = PYTHON_AST_PARALLEL_MINIMUM_SOURCE_CHARACTERS // 8
        large_source_characters = chars_per_large_source + 1
        many_large_sources = {f"large_{index}.py": "x" * large_source_characters for index in range(8)}
        too_few_files = {"one.py": "x" * PYTHON_AST_PARALLEL_MINIMUM_SOURCE_CHARACTERS}
        actual = {
            "small_sources": worker._requires_parse_workers(small_sources),
            "large_sources": worker._requires_parse_workers(many_large_sources),
            "too_few_files": worker._requires_parse_workers(too_few_files),
        }

        self.assertEqual(actual, {"small_sources": False, "large_sources": True, "too_few_files": False})

    def test_run_writes_exit_response(self) -> None:
        """Responsibilities: _worker exit response_."""
        request_payload = json.dumps({"command": "exit"}).encode("utf-8")
        request_frame = str(len(request_payload)).encode("ascii") + b"\n" + request_payload + b"\n"
        output = io.BytesIO()
        adapter_helper = PythonAstAdapterTestHelper()
        json_adapter = PythonJsonAdapter()
        worker = PythonBridgeWorker(adapter_helper.python_ast_bridge(), json_adapter, json_adapter)

        worker.run(io.BytesIO(request_frame), output)

        output.seek(0)
        response_length = int(output.readline())
        actual = json.loads(output.read(response_length))
        self.assertEqual(actual, {"status": "exited"})

    def test_run_returns_batch_ast_with_its_identifier(self) -> None:
        """Responsibilities: _batch AST response_."""
        batch_id = "worker-test-batch"
        request_payload = json.dumps(
            {"batch_id": batch_id, "sources": {"service.py": "class Service:\n    pass\n"}},
        ).encode("utf-8")
        request_frame = str(len(request_payload)).encode("ascii") + b"\n" + request_payload + b"\n"
        output = io.BytesIO()
        adapter_helper = PythonAstAdapterTestHelper()
        json_adapter = PythonJsonAdapter()
        worker = PythonBridgeWorker(adapter_helper.python_ast_bridge(), json_adapter, json_adapter)

        worker.run(io.BytesIO(request_frame), output)

        output.seek(0)
        response_length = int(output.readline())
        response = json.loads(output.read(response_length))
        source_ast = response["asts"]["service.py"]
        first_class_name = source_ast["source"]["classes"][0]["identity"]["name"]
        self.assertEqual(
            {"batch_id": response["batch_id"], "source_names": list(response["asts"]), "class": first_class_name},
            {"batch_id": batch_id, "source_names": ["service.py"], "class": "Service"},
        )
