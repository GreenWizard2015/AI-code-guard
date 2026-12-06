import io
import json
import os
import pickle
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from implementation.ast.constants import (
    PYTHON_AST_PARALLEL_MINIMUM_SOURCE_CHARACTERS,
)
from implementation.ast.python_ast_bridge import PythonAstBridge
from implementation.ast.python_ast_tree import PythonAstTree
from implementation.json_value_view import JsonValueView
from implementation.types import JsonObject, JsonValueList
from path_python_bridge_file_io import PathPythonBridgeFileIO
from protocols import PythonAstBridgeContract
from python_ast_tree_process_probe import PythonAstTreeProcessProbe
from python_bridge_entrypoint import PythonBridgeEntrypoint
from python_bridge_input import PythonBridgeInput


class PythonBridgeEntrypointTest(unittest.TestCase):
    """Responsibilities: _bridge input routing_, _AST response verification_."""

    _json_reader: JsonValueView

    def setUp(self) -> None:
        """Responsibilities: _per-test JSON reader state_."""
        self._json_reader = JsonValueView()

    def _output_object(self, text: str) -> JsonObject:
        """Responsibilities: _bridge JSON response decoding_."""
        self._json_reader.read(json.loads(text))
        return self._json_reader.object()

    def _first_symbol_name(self, result: JsonObject, collection: str) -> str:
        """Responsibilities: _symbol name lookup_."""
        self._json_reader.read(result["source"])
        source = self._json_reader.object()
        self._json_reader.read(source[collection])
        symbols = self._json_reader.array()
        self._json_reader.read(symbols[0])
        first_symbol = self._json_reader.object()
        self._json_reader.read(first_symbol["identity"])
        identity = self._json_reader.object()
        self._json_reader.read(identity["name"])
        return self._json_reader.text()

    def _parse_issues(self, result: JsonObject) -> JsonValueList:
        """Responsibilities: _syntax diagnostic collection_."""
        self._json_reader.read(result["source"])
        source = self._json_reader.object()
        self._json_reader.read(source["parse_issues"])
        return self._json_reader.array()

    def _worker_batch_error(self, entrypoint: PythonBridgeEntrypoint, request: JsonObject) -> str:
        """Responsibilities: _worker batch failure result_."""
        try:
            entrypoint._batch_sources(request)
        except ValueError as error:
            return str(error)
        return ""

    def _first_parse_issue_line(self, result: JsonObject) -> int:
        """Responsibilities: _syntax diagnostic line lookup_."""
        issues = self._parse_issues(result)
        self._json_reader.read(issues[0])
        first_issue = self._json_reader.object()
        self._json_reader.read(first_issue["line"])
        return self._json_reader.integer()

    def test_runs_text_mode(self) -> None:
        """Responsibilities: _text mode output_."""
        bridge = PythonAstBridge(PythonAstTree)
        output = io.StringIO()
        input_source = PythonBridgeInput(PathPythonBridgeFileIO(Path()))
        entrypoint = PythonBridgeEntrypoint(bridge, io.StringIO(), output, input_source)
        entrypoint.run_text("class Item:\n    pass\n")
        result = self._output_object(output.getvalue())
        self.assertEqual(self._first_symbol_name(result, "classes"), "Item")

    def test_resolves_code_source_prefix(self) -> None:
        """Responsibilities: _code source routing_."""
        source = PythonBridgeInput(PathPythonBridgeFileIO(Path()))
        self.assertEqual(source.resolve("code:class Item:\n    pass\n"), "class Item:\n    pass\n")

    def test_resolves_file_source_prefix(self) -> None:
        """Responsibilities: _file source routing_."""
        with TemporaryDirectory() as temporary_directory:
            path = Path(temporary_directory) / "item.py"
            path.write_text("class Item:\n    pass\n", encoding="utf-8")
            source = PythonBridgeInput(PathPythonBridgeFileIO(Path(temporary_directory)))
            resolved = source.resolve(f"File:{path}")
        self.assertEqual(resolved, "class Item:\n    pass\n")

    def test_reads_resolved_file_path(self) -> None:
        """Responsibilities: _source file content_."""
        with TemporaryDirectory() as temporary_directory:
            path = Path(temporary_directory) / "item.py"
            path.write_text("class Item:\n    pass\n", encoding="utf-8")
            source = PythonBridgeInput(PathPythonBridgeFileIO(Path(temporary_directory)))
            content = source.resolve(f"File:{path}")
        self.assertEqual(content, "class Item:\n    pass\n")

    def test_runs_file_source_mode(self) -> None:
        """Responsibilities: _file mode output_."""
        bridge = PythonAstBridge(PythonAstTree)
        output = io.StringIO()
        with TemporaryDirectory() as temporary_directory:
            path = Path(temporary_directory) / "item.py"
            path.write_text("class Item:\n    pass\n", encoding="utf-8")
            source = PythonBridgeInput(PathPythonBridgeFileIO(Path(temporary_directory)))
            entrypoint = PythonBridgeEntrypoint(bridge, io.StringIO(f"File:{path}"), output, source)
            entrypoint.run_cli(["entrypoint"])
            result = self._output_object(output.getvalue())
            first_symbol_name = self._first_symbol_name(result, "classes")
        self.assertEqual(first_symbol_name, "Item")

    def test_stream_reports_syntax(self) -> None:
        """Responsibilities: _stream syntax reporting_."""
        bridge = PythonAstBridge(PythonAstTree)
        output = io.StringIO()
        entrypoint = PythonBridgeEntrypoint(
            bridge,
            io.StringIO("def broken(:\n    pass\n"),
            output,
            PythonBridgeInput(PathPythonBridgeFileIO(Path())),
        )
        entrypoint.run_cli(["entrypoint"])
        result = self._output_object(output.getvalue())
        self.assertEqual(self._first_parse_issue_line(result), 0)

    def test_runs_batch_mode(self) -> None:
        """Responsibilities: _batch response collection verification_."""
        bridge = PythonAstBridge(PythonAstTree)
        output = io.StringIO()
        sources = ["code:class First:\n    pass\n", "code:def second():\n    pass\n"]
        request = "\n".join(json.dumps(source) for source in sources) + "\n"
        entrypoint = PythonBridgeEntrypoint(
            bridge,
            io.StringIO(request),
            output,
            PythonBridgeInput(PathPythonBridgeFileIO(Path())),
        )
        entrypoint.run_cli(["entrypoint", "--batch"])
        results: list[JsonObject] = [self._output_object(line) for line in output.getvalue().splitlines()]
        self.assertEqual(
            {
                "result_count": len(results),
                "parse_issues": [self._parse_issues(item) for item in results],
                "class": self._first_symbol_name(results[0], "classes"),
                "function": self._first_symbol_name(results[1], "functions"),
            },
            {
                "result_count": 2,
                "parse_issues": [[], []],
                "class": "First",
                "function": "second",
            },
        )

    def test_rejects_worker_batch_values_with_invalid_json_shapes(self) -> None:
        """Responsibilities: _worker batch input validation_."""
        entrypoint = PythonBridgeEntrypoint(
            PythonAstBridge(PythonAstTree),
            io.StringIO(),
            io.StringIO(),
            PythonBridgeInput(PathPythonBridgeFileIO(Path())),
        )
        actual_errors = {
            "batch_id": self._worker_batch_error(entrypoint, {"batch_id": 1, "sources": {}}),
            "sources": self._worker_batch_error(entrypoint, {"batch_id": "batch", "sources": []}),
            "source_value": self._worker_batch_error(
                entrypoint,
                {"batch_id": "batch", "sources": {"file.py": 1}},
            ),
        }
        self.assertEqual(
            actual_errors,
            {
                "batch_id": "Worker batch request requires a string batch_id.",
                "sources": "Worker batch request requires a sources object.",
                "source_value": "Worker batch sources must contain string values.",
            },
        )

    def _parallel_worker_result(
        self,
        sources: dict[str, str],
        bridge: PythonAstBridgeContract,
    ) -> JsonObject:
        """Responsibilities: _parallel worker request execution_."""
        request = json.dumps({"batch_id": "parallel-batch", "sources": sources}, separators=(",", ":")).encode()
        framed_request = str(len(request)).encode("ascii") + b"\n" + request + b"\n"
        input_buffer = io.BytesIO(framed_request)
        output_buffer = io.BytesIO()
        input_stream = io.TextIOWrapper(input_buffer, encoding="utf-8")
        output_stream = io.TextIOWrapper(output_buffer, encoding="utf-8")
        entrypoint = PythonBridgeEntrypoint(
            bridge,
            input_stream,
            output_stream,
            PythonBridgeInput(PathPythonBridgeFileIO(Path())),
        )

        entrypoint.run_worker()
        response_header, response_payload = output_buffer.getvalue().split(b"\n", maxsplit=1)
        response_length = int(response_header)
        decoded = json.loads(response_payload[:response_length])
        self._json_reader.read(decoded)
        return self._json_reader.object()

    def test_parallel_parse_selection_balances_file_count_and_source_size(self) -> None:
        """Responsibilities: _parallel parser eligibility_."""
        entrypoint = PythonBridgeEntrypoint(
            PythonAstBridge(PythonAstTree),
            io.StringIO(""),
            io.StringIO(),
            PythonBridgeInput(PathPythonBridgeFileIO(Path())),
        )
        small_sources = {f"small_{index}.py": "value = 1\n" for index in range(8)}
        chars_per_large_source = PYTHON_AST_PARALLEL_MINIMUM_SOURCE_CHARACTERS // 8
        large_source_characters = chars_per_large_source + 1
        many_large_sources = {f"large_{index}.py": "x" * large_source_characters for index in range(8)}
        too_few_files = {"one.py": "x" * PYTHON_AST_PARALLEL_MINIMUM_SOURCE_CHARACTERS}
        actual = {
            "small_sources": entrypoint._requires_parse_workers(small_sources),
            "large_sources": entrypoint._requires_parse_workers(many_large_sources),
            "too_few_files": entrypoint._requires_parse_workers(too_few_files),
        }

        self.assertEqual(actual, {"small_sources": False, "large_sources": True, "too_few_files": False})

    def test_worker_batch_processes_large_source_sets_in_parallel_without_reordering(self) -> None:
        """Responsibilities: _parallel worker result equivalence_, _source order preservation_."""
        bridge = PythonAstBridge(PythonAstTree)
        sources = {f"source_{index:02d}.py": f"def function_{index}():\n    return {index}\n" for index in range(8)}
        response = self._parallel_worker_result(sources, bridge)
        expected = {name: bridge.source_ast(source) for name, source in sources.items()}
        self._json_reader.read(response["asts"])
        response_asts = self._json_reader.object()
        self.assertEqual(
            {"batch_id": response["batch_id"], "source_names": list(response_asts), "asts": response_asts},
            {"batch_id": "parallel-batch", "source_names": list(sources), "asts": expected},
        )

    def _parallel_sources(self, syntax_error_index: int = -1) -> dict[str, str]:
        """Responsibilities: _parallel Python source fixtures_."""
        sources: dict[str, str] = {}
        for index in range(8):
            name = f"source_{index:02d}.py"
            if index == syntax_error_index:
                sources[name] = "def broken(:\n    pass\n"
            else:
                sources[name] = f"def function_{index}():\n    return {index}\n"
        return sources

    def test_parallel_workers_run_lint_callbacks_in_bridge_process(self) -> None:
        """Responsibilities: _parser worker boundary_, _main-process rule ownership_."""
        sources = self._parallel_sources()
        bridge = PythonAstBridge(PythonAstTreeProcessProbe)
        response = self._parallel_worker_result(sources, bridge)
        self._json_reader.read(response["asts"])
        response_asts = self._json_reader.object()
        result_objects: list[JsonObject] = []
        for result in response_asts.values():
            self._json_reader.read(result)
            result_objects.append(self._json_reader.object())
        process_ids = [result_object.get("analysis_process_id") for result_object in result_objects]
        main_process_id = os.getpid()
        self.assertEqual(process_ids, [main_process_id] * len(sources))

    def test_parallel_worker_returns_completed_analysis_evidence(self) -> None:
        """Responsibilities: _completed coding issue result_, _analysis evidence_."""
        sources = self._parallel_sources()
        bridge = PythonAstBridge(PythonAstTreeProcessProbe)
        response = self._parallel_worker_result(sources, bridge)
        self._json_reader.read(response["asts"])
        response_asts = self._json_reader.object()
        result_objects: list[JsonObject] = []
        for result in response_asts.values():
            self._json_reader.read(result)
            result_objects.append(self._json_reader.object())
        issue_counts = [result_object.get("analysis_issue_count") for result_object in result_objects]
        self.assertEqual(len(issue_counts), len(sources))

    def test_bridge_parse_state_can_be_serialized(self) -> None:
        """Responsibilities: _bridge serialization_, _outcome verification_."""
        bridge = PythonAstBridge(PythonAstTree)
        serialized_bridge = pickle.dumps(bridge)
        parse_result = bridge.source_ast_input("value = 1\n")
        parse_failed = parse_result.failed()
        self.assertGreater(len(serialized_bridge), 0)
        self.assertFalse(parse_failed)

    def test_parallel_worker_preserves_syntax_error_source_order(self) -> None:
        """Responsibilities: _batch source order_, _syntax diagnostic position_."""
        sources = self._parallel_sources(syntax_error_index=3)
        bridge = PythonAstBridge(PythonAstTree)
        response = self._parallel_worker_result(sources, bridge)
        self._json_reader.read(response["asts"])
        response_asts = self._json_reader.object()
        source_ast = response_asts["source_03.py"]
        self._json_reader.read(source_ast)
        source_object = self._json_reader.object()
        self.assertEqual(
            {
                "source_names": list(response_asts),
                "parse_issue_line": self._first_parse_issue_line(source_object),
            },
            {"source_names": list(sources), "parse_issue_line": 0},
        )
