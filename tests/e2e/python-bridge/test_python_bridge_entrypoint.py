import io
import json
import os
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from implementation.python_json_adapter import PythonJsonAdapter
from implementation.types import JsonObject
from path_python_bridge_file_io import PathPythonBridgeFileIO
from python_ast_tree_process_probe import PythonAstTreeProcessProbe
from python_bridge_transport_assembly import PythonBridgeTransportAssembly
from python_bridge_entrypoint_options import PythonBridgeEntrypointOptions
from python_bridge_entrypoint_fixture import PythonBridgeEntrypointFixture
from python_bridge_input import PythonBridgeInput
from python_bridge_worker import PythonBridgeWorker
from python_ast_adapter_test_helper import PythonAstAdapterTestHelper


class PythonBridgeEntrypointTest(unittest.TestCase):
    """Responsibilities: _bridge input routing_, _AST response verification_."""

    def test_runs_text_mode(self) -> None:
        """Responsibilities: _text mode output_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        fixture = PythonBridgeEntrypointFixture()
        bridge = python_ast_test_helper.python_ast_bridge()
        output = io.StringIO()
        input_source = PythonBridgeInput(PathPythonBridgeFileIO(Path()))
        json_adapter = PythonJsonAdapter()
        entrypoint = PythonBridgeTransportAssembly(
            PythonBridgeEntrypointOptions(bridge, io.StringIO(), output, input_source, json_adapter, json_adapter)
        )
        entrypoint.run_text("class Item:\n    pass\n")
        result = fixture.output_object(output.getvalue())
        self.assertEqual(fixture.first_symbol_name(result, "classes"), "Item")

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
        python_ast_test_helper = PythonAstAdapterTestHelper()
        fixture = PythonBridgeEntrypointFixture()
        bridge = python_ast_test_helper.python_ast_bridge()
        output = io.StringIO()
        with TemporaryDirectory() as temporary_directory:
            path = Path(temporary_directory) / "item.py"
            path.write_text("class Item:\n    pass\n", encoding="utf-8")
            source = PythonBridgeInput(PathPythonBridgeFileIO(Path(temporary_directory)))
            json_adapter = PythonJsonAdapter()
            entrypoint = PythonBridgeTransportAssembly(
                PythonBridgeEntrypointOptions(
                    bridge,
                    io.StringIO(f"File:{path}"),
                    output,
                    source,
                    json_adapter,
                    json_adapter,
                )
            )
            entrypoint.run_cli(["entrypoint"])
            result = fixture.output_object(output.getvalue())
            first_symbol_name = fixture.first_symbol_name(result, "classes")
        self.assertEqual(first_symbol_name, "Item")

    def test_stream_reports_syntax(self) -> None:
        """Responsibilities: _stream syntax reporting_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        fixture = PythonBridgeEntrypointFixture()
        bridge = python_ast_test_helper.python_ast_bridge()
        output = io.StringIO()
        json_adapter = PythonJsonAdapter()
        entrypoint = PythonBridgeTransportAssembly(
            PythonBridgeEntrypointOptions(
                bridge,
                io.StringIO("def broken(:\n    pass\n"),
                output,
                PythonBridgeInput(PathPythonBridgeFileIO(Path())),
                json_adapter,
                json_adapter,
            )
        )
        entrypoint.run_cli(["entrypoint"])
        result = fixture.output_object(output.getvalue())
        self.assertEqual(fixture.first_parse_issue_line(result), 0)

    def test_runs_batch_mode(self) -> None:
        """Responsibilities: _batch response collection verification_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        fixture = PythonBridgeEntrypointFixture()
        bridge = python_ast_test_helper.python_ast_bridge()
        output = io.StringIO()
        sources = ["code:class First:\n    pass\n", "code:def second():\n    pass\n"]
        request = "\n".join(json.dumps(source) for source in sources) + "\n"
        json_adapter = PythonJsonAdapter()
        entrypoint = PythonBridgeTransportAssembly(
            PythonBridgeEntrypointOptions(
                bridge,
                io.StringIO(request),
                output,
                PythonBridgeInput(PathPythonBridgeFileIO(Path())),
                json_adapter,
                json_adapter,
            )
        )
        entrypoint.run_cli(["entrypoint", "--batch"])
        results = [fixture.output_object(line) for line in output.getvalue().splitlines()]
        parse_issues = [fixture.parse_issues(result) for result in results]
        class_name = fixture.first_symbol_name(results[0], "classes")
        function_name = fixture.first_symbol_name(results[1], "functions")
        self.assertEqual(
            {
                "result_count": len(results),
                "parse_issues": parse_issues,
                "class": class_name,
                "function": function_name,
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
        python_ast_test_helper = PythonAstAdapterTestHelper()
        fixture = PythonBridgeEntrypointFixture()
        json_adapter = PythonJsonAdapter()
        worker = PythonBridgeWorker(python_ast_test_helper.python_ast_bridge(), json_adapter, json_adapter)

        requests: dict[str, JsonObject] = {
            "batch_id": {"batch_id": 1, "sources": {}},
            "sources": {"batch_id": "batch", "sources": []},
            "source_value": {"batch_id": "batch", "sources": {"file.py": 1}},
        }
        actual_errors = {
            error_name: fixture.worker_batch_error(worker, request) for error_name, request in requests.items()
        }
        self.assertEqual(
            actual_errors,
            {
                "batch_id": "Worker batch request requires a string batch_id.",
                "sources": "Worker batch request requires a sources object.",
                "source_value": "Worker batch sources must contain string values.",
            },
        )

    def test_worker_batch_keeps_large_source_names_in_input_order(self) -> None:
        """Responsibilities: _parallel source order preservation_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        fixture = PythonBridgeEntrypointFixture()
        bridge = python_ast_test_helper.python_ast_bridge()
        sources = fixture.parallel_sources()
        batch_id = f"parallel-batch-{os.getpid()}"
        entrypoint_options = fixture.worker_entrypoint(sources, bridge, batch_id)
        entrypoint = PythonBridgeTransportAssembly(entrypoint_options)
        entrypoint.run_worker()
        response_header, response_payload = entrypoint_options.output_stream().buffer.getvalue().split(b"\n", maxsplit=1)
        response = fixture.output_object(response_payload[: int(response_header)].decode("utf-8"))
        self.assertEqual(
            {"batch_id": response["batch_id"], "source_names": list(fixture.ast_objects(response))},
            {"batch_id": batch_id, "source_names": list(sources)},
        )

    def test_worker_batch_ast_matches_individual_bridge_results(self) -> None:
        """Responsibilities: _parallel worker output equivalence_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        fixture = PythonBridgeEntrypointFixture()
        bridge = python_ast_test_helper.python_ast_bridge()
        sources = fixture.parallel_sources()
        batch_id = f"parallel-batch-{os.getpid()}"
        entrypoint_options = fixture.worker_entrypoint(sources, bridge, batch_id)
        entrypoint = PythonBridgeTransportAssembly(entrypoint_options)
        entrypoint.run_worker()
        response_header, response_payload = entrypoint_options.output_stream().buffer.getvalue().split(b"\n", maxsplit=1)
        response = fixture.output_object(response_payload[: int(response_header)].decode("utf-8"))
        expected = {name: bridge.source_ast(source) for name, source in sources.items()}
        self.assertEqual(fixture.ast_objects(response), expected)

    def test_parallel_workers_run_lint_callbacks_in_bridge_process(self) -> None:
        """Responsibilities: _parser worker boundary_, _main-process rule ownership_."""
        fixture = PythonBridgeEntrypointFixture()
        sources = fixture.parallel_sources()
        python_ast_test_helper = PythonAstAdapterTestHelper()
        bridge = python_ast_test_helper.python_ast_bridge_with_parser(PythonAstTreeProcessProbe)
        batch_id = f"parallel-batch-{os.getpid()}"
        entrypoint_options = fixture.worker_entrypoint(sources, bridge, batch_id)
        entrypoint = PythonBridgeTransportAssembly(entrypoint_options)
        entrypoint.run_worker()
        response_header, response_payload = entrypoint_options.output_stream().buffer.getvalue().split(b"\n", maxsplit=1)
        response = fixture.output_object(response_payload[: int(response_header)].decode("utf-8"))
        result_objects = fixture.ast_result_objects(response)
        process_ids = [result_object.get("analysis_process_id") for result_object in result_objects]
        main_process_id = os.getpid()
        self.assertEqual(process_ids, [main_process_id] * len(sources))

    def test_parallel_worker_preserves_batch_id(self) -> None:
        """Responsibilities: _parallel batch identity_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        fixture = PythonBridgeEntrypointFixture()
        sources = fixture.parallel_sources()
        bridge = python_ast_test_helper.python_ast_bridge_with_parser(PythonAstTreeProcessProbe)
        batch_id = f"parallel-batch-{os.getpid()}"
        entrypoint_options = fixture.worker_entrypoint(sources, bridge, batch_id)
        entrypoint = PythonBridgeTransportAssembly(entrypoint_options)
        entrypoint.run_worker()
        output_buffer = entrypoint_options.output_stream().buffer
        response_header, response_payload = output_buffer.getvalue().split(b"\n", maxsplit=1)
        response_length = int(response_header)
        response = fixture.output_object(response_payload[:response_length].decode("utf-8"))

        self.assertEqual(response["batch_id"], batch_id)

    def test_parallel_worker_returns_evidence_for_each_source(self) -> None:
        """Responsibilities: _parallel evidence coverage_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        fixture = PythonBridgeEntrypointFixture()
        sources = fixture.parallel_sources()
        bridge = python_ast_test_helper.python_ast_bridge_with_parser(PythonAstTreeProcessProbe)
        batch_id = f"parallel-batch-{os.getpid()}"
        entrypoint_options = fixture.worker_entrypoint(sources, bridge, batch_id)
        entrypoint = PythonBridgeTransportAssembly(entrypoint_options)
        entrypoint.run_worker()
        output_buffer = entrypoint_options.output_stream().buffer
        response_header, response_payload = output_buffer.getvalue().split(b"\n", maxsplit=1)
        response_length = int(response_header)
        response = fixture.output_object(response_payload[:response_length].decode("utf-8"))
        result_objects = fixture.ast_result_objects(response)

        self.assertEqual(len(result_objects), len(sources))

    def test_parallel_worker_includes_analysis_issue_counts(self) -> None:
        """Responsibilities: _completed issue counts_."""
        fixture = PythonBridgeEntrypointFixture()
        sources = fixture.parallel_sources()
        python_ast_test_helper = PythonAstAdapterTestHelper()
        bridge = python_ast_test_helper.python_ast_bridge_with_parser(PythonAstTreeProcessProbe)
        entrypoint_options = fixture.worker_entrypoint(sources, bridge, f"parallel-batch-{os.getpid()}")
        entrypoint = PythonBridgeTransportAssembly(entrypoint_options)
        entrypoint.run_worker()
        response_header, response_payload = entrypoint_options.output_stream().buffer.getvalue().split(b"\n", maxsplit=1)
        response = fixture.output_object(response_payload[:int(response_header)].decode("utf-8"))
        issue_counts = [
            result_object.get("analysis_issue_count")
            for result_object in fixture.ast_result_objects(response)
        ]
        self.assertEqual(dict(zip(sources, issue_counts)), dict.fromkeys(sources, 0))

    def test_parallel_worker_preserves_syntax_error_source_order(self) -> None:
        """Responsibilities: _batch source order_, _syntax diagnostic position_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        fixture = PythonBridgeEntrypointFixture()
        sources = fixture.parallel_sources(syntax_error_index=3)
        bridge = python_ast_test_helper.python_ast_bridge()
        batch_id = f"parallel-batch-{os.getpid()}"
        entrypoint_options = fixture.worker_entrypoint(sources, bridge, batch_id)
        entrypoint = PythonBridgeTransportAssembly(entrypoint_options)
        entrypoint.run_worker()
        response_header, response_payload = entrypoint_options.output_stream().buffer.getvalue().split(b"\n", maxsplit=1)
        response = fixture.output_object(response_payload[: int(response_header)].decode("utf-8"))
        response_asts = fixture.ast_objects(response)
        source_ast = fixture.ast_object(response, "source_03.py")
        parse_issue_line = fixture.first_source_parse_issue_line(source_ast)
        self.assertEqual(
            {
                "source_names": list(response_asts),
                "parse_issue_line": parse_issue_line,
                "batch_id": response["batch_id"],
            },
            {"source_names": list(sources), "parse_issue_line": 0, "batch_id": batch_id},
        )
