import ast
import unittest

from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.imports.python_sys_path_rules import PythonSysPathRules
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.references.aliases.python_container_alias_scope import PythonContainerAliasScope
from implementation.references.aliases.python_container_alias_state import (
    PythonContainerAliasState,
)
from implementation.references.aliases.python_container_aliases import (
    PythonContainerAliases,
)
from implementation.references.aliases.python_container_items import (
    PythonContainerItems,
)
from implementation.references.aliases.python_container_keys import PythonContainerKeys
from implementation.references.aliases.python_container_values import (
    PythonContainerValues,
)
from implementation.references.aliases.python_reference_aliases import PythonReferenceAliases
from implementation.references.data_models import PythonReferenceAliasState
from implementation.rules.import_rules import ImportRules
from import_rules_fixture import ImportRulesFixture
from python_ast_adapter_test_helper import PythonAstAdapterTestHelper
from python_collector_fixture_factory import PythonCollectorFixtureOptionsFactory

from tests.python.constants import EDGE_SOURCE


class PythonControlFlowTest(unittest.TestCase):
    """Responsibilities: _import control flow checks_, _boolean identity diagnostics_."""

    """Responsibilities: _Python control-flow diagnostics verification_."""

    def test_import_control_flow(self) -> None:
        """Responsibilities: _import diagnostics verification_."""
        tree = ast.parse(EDGE_SOURCE)
        import_rules_fixture = ImportRulesFixture()
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        state = PythonContainerAliasState(PythonContainerAliasScope(node_index))
        keys = PythonContainerKeys(state)
        items = PythonContainerItems(state, keys, PythonAstTraversalAdapter())
        values = PythonContainerValues(state, keys, items, PythonAstTraversalAdapter())
        aliases = PythonContainerAliases(state, keys, values, items)
        import_rules = ImportRules(
            import_rules_fixture.dynamic_names(aliases),
            PythonSysPathRules(
                aliases,
                node_index,
                PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter()),
            ),
            node_index,
        )
        import_kinds = {issue["kind"] for issue in import_rules.import_issues(tree)}
        self.assertEqual(
            {"late": "late" in import_kinds, "relative": "relative" in import_kinds},
            {"late": True, "relative": True},
        )

    def test_private_access_is_detected_in_edge_source(self) -> None:
        """Responsibilities: _private access detection_."""
        helper = PythonAstAdapterTestHelper()
        source_text = ast.unparse(ast.parse(EDGE_SOURCE))
        python_tree = helper.python_ast_tree(
            source_text,
            ast.parse(source_text),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        parsed = python_tree.ast()

        self.assertTrue(parsed["private_accesses"])

    def test_import_analysis_keeps_dynamic_and_path_mutation_results(self) -> None:
        """Responsibilities: _import dispatch results_."""
        helper = PythonAstAdapterTestHelper()
        source = (
            "import importlib\n"
            "import sys\n"
            "def load_module() -> object:\n"
            "    loader = importlib.import_module\n"
            "    return loader('module')\n"
            "sys.path.append('module-path')\n"
        )
        tree = helper.python_ast_tree(source, ast.parse(source), PythonAstNodeIndex(PythonAstTraversalAdapter()))
        issues = tree.analysis_state().imports().import_rules().import_issues(tree.tree())

        self.assertCountEqual(
            [issue["kind"] for issue in issues],
            ["sys_path_mutation", "dynamic"],
        )

    def test_nested_import_scope_matches_indexed_preorder(self) -> None:
        """Responsibilities: _nested import scope classification_."""
        source = (
            "if enabled:\n"
            "    import json\n"
            "\n"
            "def load():\n"
            "    import pathlib\n"
            "\n"
            "class Model:\n"
            "    import re\n"
        )
        tree = ast.parse(source)
        import_rules_fixture = ImportRulesFixture()
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        state = PythonContainerAliasState(PythonContainerAliasScope(node_index))
        keys = PythonContainerKeys(state)
        items = PythonContainerItems(state, keys, PythonAstTraversalAdapter())
        values = PythonContainerValues(state, keys, items, PythonAstTraversalAdapter())
        aliases = PythonContainerAliases(state, keys, values, items)
        import_rules = ImportRules(
            import_rules_fixture.dynamic_names(aliases),
            PythonSysPathRules(
                aliases,
                node_index,
                PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter()),
            ),
            node_index,
        )
        nested_lines = [issue["line"] for issue in import_rules.import_issues(tree) if issue["kind"] == "nested"]

        self.assertEqual(nested_lines, [4, 7])

    def test_sys_path_import_aliases_drive_mutation_diagnostics(self) -> None:
        """Responsibilities: _aliased sys.path mutation results_."""
        source = (
            "import sys as runtime\n"
            "from sys import path as search_path\n"
            "runtime.path.append('runtime')\n"
            "search_path.append('imported')\n"
        )
        tree = ast.parse(source)
        import_rules_fixture = ImportRulesFixture()
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        state = PythonContainerAliasState(PythonContainerAliasScope(node_index))
        keys = PythonContainerKeys(state)
        items = PythonContainerItems(state, keys, PythonAstTraversalAdapter())
        values = PythonContainerValues(state, keys, items, PythonAstTraversalAdapter())
        aliases = PythonContainerAliases(state, keys, values, items)
        rules = ImportRules(
            import_rules_fixture.dynamic_names(aliases),
            PythonSysPathRules(
                aliases,
                node_index,
                PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter()),
            ),
            node_index,
        )

        self.assertEqual(
            [issue["line"] for issue in rules.import_issues(tree) if issue["kind"] == "sys_path_mutation"],
            [2, 3],
        )

    def test_instance_path_alias_is_detected(self) -> None:
        """Responsibilities: _instance-held import path mutation_."""
        source = (
            "import sys\n"
            "\n"
            "class ImportConfiguration:\n"
            "    def __init__(owner) -> None:\n"
            "        owner.search_paths = sys.path\n"
            "\n"
            "    def add_import_root(instance, path: str) -> None:\n"
            "        instance.search_paths.append(path)\n"
            "        current_paths = instance.search_paths\n"
            "        current_paths.append(path)\n"
            "        append_path = instance.search_paths.append\n"
            "        append_path(path)\n"
            "\n"
            "class LocalSearchConfiguration:\n"
            "    def __init__(self) -> None:\n"
            "        self.search_paths = []\n"
            "\n"
            "    def add_local_root(self, path: str) -> None:\n"
            "        self.search_paths.append(path)\n"
        )
        tree = ast.parse(source)
        import_rules_fixture = ImportRulesFixture()
        scope_node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        state = PythonContainerAliasState(PythonContainerAliasScope(scope_node_index))
        keys = PythonContainerKeys(state)
        items = PythonContainerItems(state, keys, PythonAstTraversalAdapter())
        values = PythonContainerValues(state, keys, items, PythonAstTraversalAdapter())
        aliases = PythonContainerAliases(state, keys, values, items)
        import_rules = ImportRules(
            import_rules_fixture.dynamic_names(aliases),
            PythonSysPathRules(
                aliases,
                PythonAstNodeIndex(PythonAstTraversalAdapter()),
                PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter()),
            ),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        mutation_lines = [
            issue["line"] for issue in import_rules.import_issues(tree) if issue["kind"] == "sys_path_mutation"
        ]

        self.assertEqual(
            {
                "count": len(mutation_lines),
                "first_line": mutation_lines[0],
                "second_line": mutation_lines[1],
                "third_line": mutation_lines[2],
            },
            {"count": 3, "first_line": 7, "second_line": 9, "third_line": 11},
        )

    def test_configured_sys_path_mutator_alias_is_detected(self) -> None:
        """Responsibilities: _sys path alias recognition_."""
        tree = ast.parse("import sys\nadd_path = sys.path.append\n")
        call = ast.Call(
            func=ast.Name(id="add_path", ctx=ast.Load()),
            args=[ast.Constant(value="temporary-path")],
            keywords=[],
        )
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        state = PythonContainerAliasState(PythonContainerAliasScope(node_index))
        keys = PythonContainerKeys(state)
        items = PythonContainerItems(state, keys, PythonAstTraversalAdapter())
        values = PythonContainerValues(state, keys, items, PythonAstTraversalAdapter())
        aliases = PythonContainerAliases(state, keys, values, items)
        rules = PythonSysPathRules(
            aliases,
            node_index,
            PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter()),
        )
        rules.configure(tree)

        self.assertTrue(rules.path_mutation(call))

    def test_sys_path_mutation_through_helper_parameter_is_detected(self) -> None:
        """Responsibilities: _helper parameter mutation_."""
        source = (
            "import sys\n"
            "def append_search_path(paths, entry):\n"
            "    paths.append(entry)\n"
            "def configure(entry):\n"
            "    append_search_path(sys.path, entry)\n"
        )
        tree = ast.parse(source)
        import_rules_fixture = ImportRulesFixture()
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        state = PythonContainerAliasState(PythonContainerAliasScope(node_index))
        keys = PythonContainerKeys(state)
        items = PythonContainerItems(state, keys, PythonAstTraversalAdapter())
        values = PythonContainerValues(state, keys, items, PythonAstTraversalAdapter())
        aliases = PythonContainerAliases(state, keys, values, items)
        import_rules = ImportRules(
            import_rules_fixture.dynamic_names(aliases),
            PythonSysPathRules(
                aliases,
                node_index,
                PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter()),
            ),
            node_index,
        )

        self.assertEqual(
            [issue["kind"] for issue in import_rules.import_issues(tree)],
            ["sys_path_mutation"],
        )

    def test_reconfiguration_clears_sys_path_mutator_aliases(self) -> None:
        """Responsibilities: _sys path alias reset_."""
        first_tree = ast.parse("import sys\nadd_path = sys.path.append\n")
        second_tree = ast.parse("pass\n")
        call = ast.Call(
            func=ast.Name(id="add_path", ctx=ast.Load()),
            args=[ast.Constant(value="temporary-path")],
            keywords=[],
        )
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        state = PythonContainerAliasState(PythonContainerAliasScope(node_index))
        keys = PythonContainerKeys(state)
        items = PythonContainerItems(state, keys, PythonAstTraversalAdapter())
        values = PythonContainerValues(state, keys, items, PythonAstTraversalAdapter())
        aliases = PythonContainerAliases(state, keys, values, items)
        rules = PythonSysPathRules(
            aliases,
            node_index,
            PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter()),
        )
        rules.configure(first_tree)
        rules.configure(second_tree)

        self.assertFalse(rules.path_mutation(call))

    def test_reconfiguration_clears_instance_path_aliases(self) -> None:
        """Responsibilities: _instance path alias reset_."""
        tree = ast.parse(
            "import sys\n"
            "class Settings:\n"
            "    def __init__(self):\n"
            "        self.paths = sys.path\n"
            "    def add(self, path):\n"
            "        self.paths.append(path)\n",
        )
        call = ast.Call(
            func=ast.Attribute(
                value=ast.Attribute(
                    value=ast.Name(id="self", ctx=ast.Load()),
                    attr="paths",
                    ctx=ast.Load(),
                ),
                attr="append",
                ctx=ast.Load(),
            ),
            args=[ast.Name(id="path", ctx=ast.Load())],
            keywords=[],
        )
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        fixture_factory = PythonCollectorFixtureOptionsFactory()
        container_assembly = fixture_factory.container_assembly(node_index)
        aliases = container_assembly.container_aliases()
        rules = PythonSysPathRules(
            aliases,
            node_index,
            PythonReferenceAliases(PythonReferenceAliasState(), PythonAstSourceAdapter()),
        )
        rules.configure(tree)
        rules.configure(ast.parse("pass\n"))

        self.assertFalse(rules.path_mutation(call))
