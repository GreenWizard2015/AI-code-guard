import ast
import unittest

from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from python_ast_adapter_test_helper import PythonAstAdapterTestHelper

from implementation.ast.type_declarations.annotation_names import AnnotationNames
from implementation.rules.union.python_conditional_type_alias_analysis import (
    PythonConditionalTypeAliasAnalysis,
)
from implementation.rules.union.python_union_declaration_annotations import (
    PythonUnionDeclarationAnnotations,
)

from tests.python.constants import (
    BUILTIN_DECORATOR_ALIAS_SOURCE,
    OPTIONAL_ALIAS_SOURCE,
    TYPE_SOURCE,
)


class PythonBridgeTypeRuleTest(unittest.TestCase):
    """Responsibilities: _composite type diagnostics_, _type alias resolution_."""

    """Responsibilities: _Python AST outputs verification_."""

    def test_union_issues(self) -> None:
        """Responsibilities: _union diagnostics verification_."""
        helper = PythonAstAdapterTestHelper()
        parser = helper.python_ast_tree(
            TYPE_SOURCE,
            ast.parse(TYPE_SOURCE),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = parser.coding_issues()
        kinds = {issue["kind"] for issue in issues}
        self.assertIn("inline-generic-type", kinds)
        self.assertIn("nullable-domain-type", kinds)

    def test_optional_assignment_alias(self) -> None:
        """Responsibilities: _optional assignment aliases verification_."""
        helper = PythonAstAdapterTestHelper()
        parser = helper.python_ast_tree(
            OPTIONAL_ALIAS_SOURCE,
            ast.parse(OPTIONAL_ALIAS_SOURCE),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = parser.coding_issues()
        self.assertEqual(
            len([issue for issue in issues if issue["kind"] == "nullable-domain-type"]),
            6,
        )

    def test_optional_alias_resolution(self) -> None:
        """Responsibilities: _module alias state_."""
        helper = PythonAstAdapterTestHelper()
        source = """
from typing import Optional as Maybe

class Unrelated:
    pass

"module expression"
Choice = Maybe

def read(value: Choice[str]) -> Choice[str]:
    return value
"""
        parser = helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = parser.coding_issues()
        nullable = [issue for issue in issues if issue["kind"] == "nullable-domain-type"]

        self.assertEqual(len(nullable), 2)

    def test_union_alias_inputs_skip_unrelated_imports(self) -> None:
        """Responsibilities: _union alias input selection_."""
        source = (
            "import os\n"
            "import builtins as native\n"
            "from pathlib import Path\n"
            "from typing import Optional as Maybe\n"
            "VALUE = 1\n"
        )
        tree = ast.parse(source)
        index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        declarations = PythonUnionDeclarationAnnotations(
            tree,
            index,
            PythonConditionalTypeAliasAnalysis(index),
        )

        expected_module_alias_statements = [
            "import builtins as native",
            "from typing import Optional as Maybe",
            "VALUE = 1",
        ]
        self.assertEqual(
            [ast.unparse(statement) for statement in declarations.module_alias_statements()],
            expected_module_alias_statements,
        )

    def test_nested_conditional_type_alias(self) -> None:
        """Responsibilities: _conditional type alias traversal_."""
        tree = ast.parse(
            "if TYPE_CHECKING:\n"
            "    def build():\n"
            "        Alias = Left | Right\n"
            "else:\n"
            "    Alias = object\n"
            "if FEATURE_ENABLED:\n"
            "    value = 1\n",
        )
        index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        analysis = PythonConditionalTypeAliasAnalysis(index)

        self.assertEqual(
            [issue["kind"] for node in tree.body for issue in analysis.issue(node)],
            ["python-conditional-type-alias"],
        )

    def test_collects_composite_union_issues(self) -> None:
        """Responsibilities: _composite union diagnostics verification_."""
        helper = PythonAstAdapterTestHelper()
        source = "Value = A | B\ndef read(value: A | B) -> A | B:\n    return value\n"
        parser = helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = parser.coding_issues()
        self.assertEqual(
            len([issue for issue in issues if issue["kind"] == "composite-state-type"]),
            3,
        )

    def test_collects_composite_intersection_issues(self) -> None:
        """Responsibilities: _composite intersection diagnostics verification_."""
        helper = PythonAstAdapterTestHelper()
        source = "Value = A & B\ndef read(value: A & B) -> A & B:\n    return value\n"
        parser = helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = parser.coding_issues()
        self.assertEqual(
            len([issue for issue in issues if issue["kind"] == "composite-state-type"]),
            3,
        )

    def test_annotation_names(self) -> None:
        """Responsibilities: _annotation aliases verification_."""
        resolver = AnnotationNames(PythonAstNodeIndex(PythonAstTraversalAdapter()))
        aliases = {"Alias": "Payload"}
        transparent = {"list", "Optional", "Union"}
        self.assertEqual(
            {
                "plain": resolver.annotation_name(ast.parse("Alias", mode="eval").body, aliases, transparent),
                "generic": resolver.annotation_name(
                    ast.parse("list[Alias] | None", mode="eval").body,
                    aliases,
                    transparent,
                ),
                "quoted": resolver.annotation_name(ast.parse('"Alias"', mode="eval").body, aliases, transparent),
                "constructor": resolver.resolve_constructor(
                    ast.parse("Alias()", mode="eval").body,
                    {"Alias"},
                    aliases,
                ),
            },
            {
                "plain": "Payload",
                "generic": "Payload",
                "quoted": "Payload",
                "constructor": "Payload",
            },
        )

    def test_annotation_name_resolution_context_is_per_call(self) -> None:
        """Responsibilities: _annotation context isolation verification_."""
        resolver = AnnotationNames(PythonAstNodeIndex(PythonAstTraversalAdapter()))
        annotation = ast.parse("list[Alias]", mode="eval").body
        names = [
            resolver.annotation_name(annotation, {"Alias": "First"}, {"list"}),
            resolver.annotation_name(annotation, {"Alias": "Second"}, {"list"}),
            resolver.annotation_name(annotation, {"Alias": "Ignored"}, set()),
        ]
        expected_annotation_names = ["First", "Second", ""]
        self.assertEqual(names, expected_annotation_names)

    def test_recognizes_static_method_aliases(self) -> None:
        """Responsibilities: _static decorator classification_."""
        helper = PythonAstAdapterTestHelper()
        tree = helper.python_ast_tree(
            BUILTIN_DECORATOR_ALIAS_SOURCE,
            ast.parse(BUILTIN_DECORATOR_ALIAS_SOURCE),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        kinds = [issue["kind"] for issue in tree.coding_issues()]
        source = (
            "from functools import partial\n"
            "static_alias = partial(staticmethod)\n"
            "class Formatter:\n"
            "    @static_alias\n"
            "    def normalize(value: str) -> str:\n"
            "        return value.strip().lower()\n"
        )
        tree = helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        alias_kinds = [issue["kind"] for issue in tree.coding_issues()]

        self.assertIn("python-static-method", kinds)
        self.assertIn("python-static-method", alias_kinds)

    def test_recognizes_static_method_from_class_local_decorator_registry(self) -> None:
        """Responsibilities: _container lookup decorator classification_."""
        helper = PythonAstAdapterTestHelper()
        source = (
            "class StatusLabel:\n"
            "    _decorators = {'static': staticmethod}\n"
            "\n"
            "    @_decorators.get('static')\n"
            "    def normalized(value: str) -> str:\n"
            "        return value.strip().lower()\n"
        )
        tree = helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        kinds = [issue["kind"] for issue in tree.coding_issues()]
        self.assertIn("python-static-method", kinds)

    def test_recognizes_tuple_type_inside_union_alias(self) -> None:
        """Responsibilities: _tuple alias union traversal_."""
        helper = PythonAstAdapterTestHelper()
        source = (
            "CoordinateInput = tuple[int, int] | None\n"
            "\n"
            "def normalize(value: CoordinateInput) -> CoordinateInput:\n"
            "    return value\n"
        )
        tree = helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        kinds = [issue["kind"] for issue in tree.coding_issues()]

        self.assertEqual(kinds.count("tuple-type"), 2)

    def test_recognizes_class_method_aliases(self) -> None:
        """Responsibilities: _class decorator classification_."""
        helper = PythonAstAdapterTestHelper()
        tree = helper.python_ast_tree(
            BUILTIN_DECORATOR_ALIAS_SOURCE,
            ast.parse(BUILTIN_DECORATOR_ALIAS_SOURCE),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        kinds = [issue["kind"] for issue in tree.coding_issues()]
        self.assertEqual(kinds.count("python-class-method"), 3)

    def test_recognizes_class_local_decorators_that_return_classmethod(self) -> None:
        """Responsibilities: _class-local descriptor decorator classification_."""
        helper = PythonAstAdapterTestHelper()
        source = (
            "class Token:\n"
            "    def _class_level(function):\n"
            "        return classmethod(function)\n"
            "\n"
            "    def _class_level_alias(function):\n"
            "        descriptor = classmethod(function)\n"
            "        return descriptor\n"
            "\n"
            "    @_class_level\n"
            "    def from_text(cls, value: str):\n"
            "        return cls(value.strip())\n"
            "\n"
            "    @_class_level_alias\n"
            "    def from_text_alias(cls, value: str):\n"
            "        return cls(value.strip())\n"
        )
        tree = helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        kinds = [issue["kind"] for issue in tree.coding_issues()]

        self.assertEqual(kinds.count("python-class-method"), 2)

    def test_recognizes_property_descriptors_assigned_from_getters(self) -> None:
        """Responsibilities: _assigned property descriptor classification_."""
        helper = PythonAstAdapterTestHelper()
        source = (
            "from builtins import property as visible_property\n"
            "\n"
            "class StatusValue:\n"
            "    def _normalized_status(self) -> str:\n"
            "        return self._raw_status.strip().lower()\n"
            "\n"
            "    status = property(_normalized_status)\n"
            "\n"
            "class ProfileValue:\n"
            "    def _normalized_name(self) -> str:\n"
            "        return self._raw_name.strip()\n"
            "\n"
            "    name = visible_property(_normalized_name)\n"
        )
        tree = helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        kinds = [issue["kind"] for issue in tree.coding_issues()]

        self.assertEqual(kinds.count("python-property"), 2)
