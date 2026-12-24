import ast
import unittest

from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from python_ast_adapter_test_helper import PythonAstAdapterTestHelper


class PythonDynamicImportResolutionTest(unittest.TestCase):
    """Responsibilities: _container import resolution_, _direct dynamic import recognition_."""

    """Responsibilities: _dynamic import behavior_."""

    def test_resolves_import_from_static_container_alias(self) -> None:
        """Responsibilities: _static container alias resolution_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        source = (
            "import importlib\n"
            "def load_module():\n"
            "    loader = {'load': importlib.import_module}\n"
            "    return loader['load']('module')\n"
        )
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = tree.analysis_state().imports().import_rules().import_issues(tree.tree())
        self.assertEqual([issue["kind"] for issue in issues if issue["kind"] == "dynamic"], ["dynamic"])

    def test_resolves_import_from_container_attribute_alias(self) -> None:
        """Responsibilities: _container attribute alias resolution_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        source = "import importlib\nloaders = {'module': importlib.import_module}\nmodule = loaders.module('example')\n"
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = tree.analysis_state().imports().import_rules().import_issues(tree.tree())
        self.assertEqual([issue["kind"] for issue in issues if issue["kind"] == "dynamic"], ["dynamic"])

    def test_resolves_import_from_builtin_mapping_callable(self) -> None:
        """Responsibilities: _builtin mapping callable resolution_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        source = (
            "import builtins\n"
            "import importlib\n"
            "def load_module(module_name: str) -> object:\n"
            "    resolve = builtins.__dict__['getattr']\n"
            "    loader = resolve(importlib, 'import_module')\n"
            "    return loader(module_name)\n"
        )
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = tree.analysis_state().imports().import_rules().import_issues(tree.tree())
        self.assertEqual([issue["kind"] for issue in issues if issue["kind"] == "dynamic"], ["dynamic"])

    def test_keeps_direct_dynamic_import_recognition(self) -> None:
        """Responsibilities: _direct dynamic import recognition_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        source = (
            "import importlib\n"
            "def load_module(module_name: str) -> object:\n"
            "    return importlib.import_module(module_name)\n"
        )
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = tree.analysis_state().imports().import_rules().import_issues(tree.tree())
        self.assertEqual([issue["kind"] for issue in issues if issue["kind"] == "dynamic"], ["dynamic"])

    def test_resolves_multiple_dynamic_imports_independently(self) -> None:
        """Responsibilities: _independent dynamic import resolution_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        source = (
            "import importlib\n"
            "first = importlib.import_module('first')\n"
            "second = importlib.import_module('second')\n"
        )
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = tree.analysis_state().imports().import_rules().import_issues(tree.tree())
        self.assertEqual(
            [issue["kind"] for issue in issues if issue["kind"] == "dynamic"],
            ["dynamic", "dynamic"],
        )

    def test_reuses_builtin_callable_alias_for_each_import_result(self) -> None:
        """Responsibilities: _builtin reflection import results_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        source = (
            "import builtins\n"
            "import importlib\n"
            "resolve = builtins.__dict__['getattr']\n"
            "loader = resolve(importlib, 'import_module')\n"
            "first = loader('first')\n"
            "second = loader('second')\n"
        )
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        dynamic_issues = [
            issue
            for issue in tree.analysis_state().imports().import_rules().import_issues(tree.tree())
            if issue["kind"] == "dynamic"
        ]

        self.assertEqual([issue["line"] for issue in dynamic_issues], [4, 5])

    def test_rebinding_import_function_removes_its_dynamic_import_alias(self) -> None:
        """Responsibilities: _dynamic import alias invalidation_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        source = (
            "import importlib\n"
            "loader = importlib.import_module\n"
            "first = loader('first')\n"
            "loader = print\n"
            "second = loader('second')\n"
        )
        tree = python_ast_test_helper.python_ast_tree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        issues = tree.analysis_state().imports().import_rules().import_issues(tree.tree())

        self.assertEqual(
            [issue["kind"] for issue in issues if issue["kind"] == "dynamic"],
            ["dynamic"],
        )
