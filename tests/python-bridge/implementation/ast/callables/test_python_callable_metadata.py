import ast
import unittest

from implementation.ast.callable_nodes.python_function_selector import (
    PythonFunctionSelector,
)
from implementation.ast.callables.callable_analysis.callable_source_span_analysis import (
    CallableSourceSpanAnalysis,
)
from implementation.ast.callables.callable_statements import CallableStatements
from implementation.ast.callables.python_scoped_type_aliases import (
    PythonScopedTypeAliases,
)
from implementation.ast.callables.signature_analysis.callable_arguments import (
    CallableArguments,
)
from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter


class PythonCallableMetadataTest(unittest.TestCase):
    """Responsibilities: _callable metadata analysis_, _callable body normalization_."""

    def test_callable_metadata(self) -> None:
        """Responsibilities: _callable metadata verification_."""
        parsed = ast.parse(
            "@classmethod\n"
            "def _build(self, value: Payload, /, limit: int = 1, *items: str, **options: object):\n"
            "    return value\n",
        )
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        function_selector = PythonFunctionSelector(parsed, node_index)
        functions = function_selector.nodes()
        function = functions[0]
        type_aliases = PythonScopedTypeAliases(parsed, node_index, PythonAstSourceAdapter())
        type_aliases.collect()
        arguments = CallableArguments(node_index, type_aliases, PythonAstSourceAdapter())
        statements = CallableStatements(node_index)
        metadata = arguments.for_callable(function).metadata(12)
        function_statement = function.body[0]
        statement_shape = statements.statement_node(function_statement)
        self.assertEqual(
            {
                "argument_count": metadata["argument_count"],
                "decorators": metadata["decorators"],
                "visibility": metadata["visibility"],
                "statement": statement_shape["kind"],
            },
            {
                "argument_count": 5,
                "decorators": ["classmethod"],
                "visibility": "private",
                "statement": "return",
            },
        )

    def test_assignment_value_ids_use_the_injected_node_index(self) -> None:
        """Responsibilities: _assignment value identity traversal_."""
        assignment_value = ast.Call(func=ast.Name(id="build", ctx=ast.Load()), args=[], keywords=[])
        annotated_value = ast.Constant(value=1)
        augmented_value = ast.Constant(value=2)
        parsed = ast.Module(
            body=[
                ast.Assign(
                    targets=[ast.Name(id="left", ctx=ast.Store())],
                    value=assignment_value,
                ),
                ast.AnnAssign(
                    target=ast.Name(id="right", ctx=ast.Store()),
                    annotation=ast.Name(id="int", ctx=ast.Load()),
                    value=annotated_value,
                    simple=1,
                ),
                ast.AugAssign(
                    target=ast.Name(id="left", ctx=ast.Store()),
                    op=ast.Add(),
                    value=augmented_value,
                ),
            ],
            type_ignores=[],
        )
        expected = {
            id(assignment_value),
            id(annotated_value),
            id(augmented_value),
        }
        statements = CallableStatements(PythonAstNodeIndex(PythonAstTraversalAdapter()))

        self.assertEqual(statements.assignment_value_ids(parsed), expected)

    def test_callable_body_excludes_its_leading_docstring(self) -> None:
        """Responsibilities: _leading callable docstring exclusion_."""
        parsed = ast.parse('def run():\n    """Description."""\n    return 1\n')
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        function_selector = PythonFunctionSelector(parsed, node_index)
        functions = function_selector.nodes()
        function = functions[0]
        source_spans = CallableSourceSpanAnalysis(node_index)

        body = source_spans.body_without_docstring(function.body)

        self.assertEqual([ast.unparse(statement) for statement in body], ["return 1"])
