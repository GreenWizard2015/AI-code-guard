from __future__ import annotations

import ast
from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.data_models import PythonAstAdapterSet
from implementation.ast.python_ast_bridge import PythonAstBridge
from implementation.ast.python_ast_declaration_schema import PythonAstDeclarationSchema
from implementation.ast.python_ast_document_schema import PythonAstDocumentSchema
from implementation.ast.python_ast_tree import PythonAstTree
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
import pickle
import unittest

from python_ast_adapter_test_helper import PythonAstAdapterTestHelper
from python_parser_output import PythonParserOutput
from python_perf_counter_adapter import PythonPerfCounterAdapter

from tests.python.constants import ENTRYPOINT_SOURCE


class PythonParserMetadataTest(unittest.TestCase):
    """Responsibilities: _parser metadata_, _reference metadata_."""

    def test_parser_emits_entrypoint_metadata(self) -> None:
        """Responsibilities: _entrypoint metadata values_."""
        helper = PythonAstAdapterTestHelper()
        tree = helper.python_ast_tree(
            ENTRYPOINT_SOURCE, ast.parse(ENTRYPOINT_SOURCE), PythonAstNodeIndex(PythonAstTraversalAdapter())
        )
        parsed = tree.ast()
        output = PythonParserOutput(parsed)
        imports = output.records("python_imports")
        docstrings = output.array("docstring_spans")
        type_declarations = output.records("type_declarations")
        self.assertEqual(
            {
                "language": output.text("language"),
                "main_guard": output.flag("python_main_guard"),
                "import": imports[0].text("module"),
                "docstrings": len(docstrings) >= 3,
                "coding": output.array("coding_issues"),
                "holder": any(item.text("name") == "Holder" for item in type_declarations),
            },
            {
                "language": "python",
                "main_guard": True,
                "import": "package",
                "docstrings": True,
                "coding": [],
                "holder": True,
            },
        )

    def test_function_node_record_preserves_normalized_metadata(self) -> None:
        """Responsibilities: _Python callable metadata_."""
        helper = PythonAstAdapterTestHelper()
        tree = helper.python_ast_tree(
            "def parse_value(value: int) -> int:\n    return value\n",
            ast.parse("def parse_value(value: int) -> int:\n    return value\n"),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        parsed = tree.ast()
        output = PythonParserOutput(parsed)
        nodes = output.records("functions")
        function = nodes[0]
        statements = function.records("statements")

        self.assertEqual(
            {
                "name": function.text("name"),
                "return_type": function.text("return_type"),
                "nested": function.flag("nested"),
                "statement_kinds": [item.text("kind") for item in statements],
            },
            {
                "name": "parse_value",
                "return_type": "int",
                "nested": False,
                "statement_kinds": ["return"],
            },
        )

    def test_source_ast_serializes_class_methods_only_inside_their_class(self) -> None:
        """Responsibilities: _function ownership_."""
        source = (
            "def module_function():\n"
            "    def nested_function():\n"
            "        return 1\n"
            "    return nested_function()\n"
            "class Service:\n"
            "    def method(self):\n"
            "        return 2\n"
        )
        helper = PythonAstAdapterTestHelper()
        tree = helper.python_ast_tree(
            source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter())
        )
        parsed = tree.ast()
        output = PythonParserOutput(parsed)
        functions = output.records("functions")
        classes = output.records("classes")
        methods = classes[0].records("methods")

        self.assertEqual(
            {
                "functions": [item.text("name") for item in functions],
                "methods": [item.text("name") for item in methods],
            },
            {"functions": ["module_function", "nested_function"], "methods": ["method"]},
        )

    def test_callable_argument_context_preserves_decorator_and_parameter_results(self) -> None:
        """Responsibilities: _callable decorator metadata_, _parameter metadata_."""
        source = (
            "class Service:\n"
            "    @classmethod\n"
            "    def build(cls, value: str, fallback):\n"
            "        return value\n"
        )
        helper = PythonAstAdapterTestHelper()
        tree = helper.python_ast_tree(
            source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter())
        )
        parsed = tree.ast()
        output = PythonParserOutput(parsed)
        classes = output.records("classes")
        function_nodes = [node for node in classes[0].records("methods") if node.text("name") == "build"]
        function = function_nodes[0]
        typed_arguments = function.records("typed_arguments")

        self.assertEqual(
            {
                "decorators": function.array("decorators"),
                "parameter_types": function.array("parameter_types"),
                "typed_arguments": [
                    {
                        "name": item.text("name"),
                        "type": item.text("type"),
                        "kind": item.text("kind"),
                    }
                    for item in typed_arguments
                ],
                "untyped_parameters": function.array("untyped_parameters"),
            },
            {
                "decorators": ["classmethod"],
                "parameter_types": ["str"],
                "typed_arguments": [{"name": "value", "type": "str", "kind": "basic"}],
                "untyped_parameters": ["fallback"],
            },
        )

    def test_untyped_cls_parameter_is_not_exempt_after_the_receiver(self) -> None:
        """Responsibilities: _non-receiver parameter type metadata_."""
        source = (
            "class EventRelay:\n"
            "    def register(self, cls, topic: str) -> str:\n"
            "        return f'{self.prefix}:{cls.__name__}:{topic}'\n"
        )
        helper = PythonAstAdapterTestHelper()
        tree = helper.python_ast_tree(
            source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter())
        )
        output = PythonParserOutput(tree.ast())
        classes = output.records("classes")
        methods = classes[0].records("methods")
        method = methods[0]

        self.assertEqual(method.array("untyped_parameters"), ["cls"])

    def test_function_call_reference_has_complete_identity_fields(self) -> None:
        """Responsibilities: _function call identity_."""
        helper = PythonAstAdapterTestHelper()
        tree = helper.python_ast_tree(
            "def run() -> None:\n    return None\n\nrun()\n",
            ast.parse("def run() -> None:\n    return None\n\nrun()\n"),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        ast_record = tree.ast()
        output = PythonParserOutput(ast_record)
        references = output.records("call_references")
        reference = references[0]

        self.assertEqual(
            {
                "count": len(references),
                "name": reference.text("name"),
                "owner": reference.text("owner"),
                "caller_owner": reference.text("caller_owner"),
                "target_file": reference.text("target_file"),
                "is_call": reference.flag("is_call"),
                "dynamic": reference.flag("dynamic"),
            },
            {
                "count": 1,
                "name": "run",
                "owner": "",
                "caller_owner": "",
                "target_file": "",
                "is_call": True,
                "dynamic": False,
            },
        )

    def test_parser_collects_literal_export_list(self) -> None:
        """Responsibilities: _Python export declaration_."""
        helper = PythonAstAdapterTestHelper()
        tree = helper.python_ast_tree(
            '__all__ = ["First", "Second"]\n',
            ast.parse('__all__ = ["First", "Second"]\n'),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        parsed = tree.ast()
        output = PythonParserOutput(parsed)

        self.assertEqual(output.array("python_exports"), ["First", "Second"])

    def test_parser_collects_augmented_exports_and_nested_docstring_spans(self) -> None:
        """Responsibilities: _export operations_, _scope docstring locations_."""
        source = '''"""module metadata"""
__all__ = ["First"] + ("Second",)
__all__ += {"Third"}
class Holder:
    """class metadata"""
    def run(self):
        """method metadata"""
        return 1
async def load():
    """async metadata"""
    return None
'''
        helper = PythonAstAdapterTestHelper()
        python_tree = helper.python_ast_tree(
            source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter())
        )
        output = PythonParserOutput(python_tree.ast())
        docstrings = output.records("docstring_spans")
        exports = output.array("python_exports")

        self.assertEqual(
            {
                "exports": {
                    "first": exports[0],
                    "second": exports[1],
                    "third": exports[2],
                },
                "export_count": len(exports),
                "docstring_lines": {
                    "module": docstrings[0].start_line(),
                    "class": docstrings[1].start_line(),
                    "async_function": docstrings[2].start_line(),
                    "method": docstrings[3].start_line(),
                },
            },
            {
                "exports": {"first": "First", "second": "Second", "third": "Third"},
                "export_count": 3,
                "docstring_lines": {"module": 0, "class": 4, "async_function": 9, "method": 6},
            },
        )

    def test_parser_reports_non_list_export_operations(self) -> None:
        """Responsibilities: _export declaration restrictions_."""
        source = """__all__ = ["First"]
__all__ += ["Second"]
__all__.append("Third")
__all__ = BASE_EXPORTS
__all__ = ["Fourth"] + ["Fifth"]
__all__: list[str] = ["Sixth"]
"""
        helper = PythonAstAdapterTestHelper()
        tree = helper.python_ast_tree(
            source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter())
        )
        parsed = tree.ast()
        output = PythonParserOutput(parsed)
        issues = output.records("coding_issues")
        issue_data = [
            {"kind": issue.text("kind"), "line": issue.line(), "name": issue.text("name")}
            for issue in issues
            if issue.text("kind") == "python-all-list-assignment"
        ]

        issues_by_line = {f"line_{issue['line']}": issue for issue in issue_data}
        self.assertEqual(
            {"issue_count": len(issue_data), "issues": issues_by_line},
            {
                "issue_count": 5,
                "issues": {
                    "line_1": {"kind": "python-all-list-assignment", "line": 1, "name": ""},
                    "line_2": {"kind": "python-all-list-assignment", "line": 2, "name": ""},
                    "line_3": {"kind": "python-all-list-assignment", "line": 3, "name": ""},
                    "line_4": {"kind": "python-all-list-assignment", "line": 4, "name": ""},
                    "line_5": {"kind": "python-all-list-assignment", "line": 5, "name": ""},
                },
            },
        )

    def test_parser_excludes_export_names_from_runtime_literal_references(self) -> None:
        """Responsibilities: _runtime literal reference classification_."""
        source = """__all__ = ["ProjectBrowserBridge", "UpstreamGatewayDependencies"]
def first() -> str:
    return "shared runtime message"
def second() -> str:
    return "shared runtime message"
"""
        helper = PythonAstAdapterTestHelper()
        tree = helper.python_ast_tree(
            source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter())
        )
        parsed = tree.ast()
        output = PythonParserOutput(parsed)

        self.assertEqual(
            [item.text("value") for item in output.records("literal_references")],
            ["shared runtime message", "shared runtime message"],
        )

    def test_bridge_pickle_includes_bridge_type_reference(self) -> None:
        """Responsibilities: _bridge serialization identity_."""
        adapters = PythonAstAdapterSet(
            PythonAstTraversalAdapter(),
            PythonAstSourceAdapter(),
            PythonAstTraversalAdapter(),
            PythonPerfCounterAdapter(),
        )
        document_schema = PythonAstDocumentSchema(PythonAstDeclarationSchema())
        bridge = PythonAstBridge(PythonAstTree, adapters, document_schema)
        payload = pickle.dumps(bridge)

        self.assertEqual(
            (b"implementation.ast.python_ast_bridge" in payload, b"PythonAstBridge" in payload),
            (True, True),
        )

    def test_bridge_pickle_includes_parser_type_reference(self) -> None:
        """Responsibilities: _parser serialization identity_."""
        adapters = PythonAstAdapterSet(
            PythonAstTraversalAdapter(),
            PythonAstSourceAdapter(),
            PythonAstTraversalAdapter(),
            PythonPerfCounterAdapter(),
        )
        document_schema = PythonAstDocumentSchema(PythonAstDeclarationSchema())
        bridge = PythonAstBridge(PythonAstTree, adapters, document_schema)
        payload = pickle.dumps(bridge)

        self.assertEqual(
            (b"implementation.ast.python_ast_tree" in payload, b"PythonAstTree" in payload),
            (True, True),
        )
