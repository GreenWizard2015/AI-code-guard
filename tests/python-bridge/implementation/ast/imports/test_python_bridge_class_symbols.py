import ast
import unittest

from implementation.ast.callables.module_instances.python_module_instance_collector import (
    PythonModuleInstanceCollector,
)
from implementation.ast.callables.python_scoped_type_aliases import PythonScopedTypeAliases
from implementation.ast.callables.signature_analysis.callable_arguments import CallableArguments
from implementation.ast.callables.symbol_collection.python_ast_symbol_nodes import (
    PythonAstSymbolNodes,
)
from implementation.ast.callables.symbol_collection.python_ast_symbol_nodes_options import (
    PythonAstSymbolNodesOptions,
)
from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from python_ast_adapter_test_helper import PythonAstAdapterTestHelper

from implementation.references.aliases.python_reference_aliases import PythonReferenceAliases
from implementation.references.data_models import PythonReferenceAliasState
from implementation.ast.type_declarations.python_type_declaration_collector import (
    PythonTypeDeclarationCollector,
)
from implementation.python_json_adapter import PythonJsonAdapter

from tests.python.constants import CLASS_SOURCE




class PythonBridgeClassSymbolTest(unittest.TestCase):
    """Responsibilities: _class node contract checks_, _instance ownership checks_."""

    """Responsibilities: _Python class-symbol analysis_."""

    def test_named_bases(self) -> None:
        """Responsibilities: _class base names_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        class_tree = python_ast_test_helper.python_ast_tree(
            CLASS_SOURCE,
            ast.parse(CLASS_SOURCE),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        class_nodes = class_tree.class_nodes()
        class_node = next(node for node in class_nodes if node["name"] == "Service")
        self.assertEqual(
            (class_node["name"], class_node["base_class_names"]),
            ("Service", ["Record"]),
        )

    def test_method_visibility(self) -> None:
        """Responsibilities: _method visibility_."""
        python_ast_test_helper = PythonAstAdapterTestHelper()
        class_tree = python_ast_test_helper.python_ast_tree(
            CLASS_SOURCE,
            ast.parse(CLASS_SOURCE),
            PythonAstNodeIndex(PythonAstTraversalAdapter()),
        )
        class_nodes = class_tree.class_nodes()
        class_node = next(node for node in class_nodes if node["name"] == "Service")
        json_reader = PythonJsonAdapter()
        json_reader.read(class_node["methods"])
        methods = json_reader.array()
        first_method_value = methods[0]
        json_reader.read(first_method_value)
        first_method = json_reader.object()
        self.assertEqual(first_method["visibility"], "private")
        self.assertNotIn("base_class_name", class_node)

    def test_module_instances_resolve_local_constructor(self) -> None:
        """Responsibilities: _local constructor resolution_."""
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        source_adapter = PythonAstSourceAdapter()
        tree = ast.parse(CLASS_SOURCE)
        type_aliases = PythonScopedTypeAliases(tree, node_index, source_adapter)
        type_aliases.collect()
        arguments = CallableArguments(node_index, type_aliases, source_adapter)
        symbols = PythonAstSymbolNodes(
            PythonAstSymbolNodesOptions(
                tree,
                node_index,
                arguments,
                PythonTypeDeclarationCollector(tree, arguments, node_index, source_adapter),
                PythonModuleInstanceCollector(
                    tree,
                    PythonReferenceAliases(PythonReferenceAliasState(), source_adapter),
                    source_adapter,
                    node_index,
                ),
            ),
        )
        instances = symbols.module_instances()
        instance = instances[0]
        self.assertEqual(instance["constructor"], "Record")

    def test_module_instances_resolve_imported_constructor(self) -> None:
        """Responsibilities: _imported constructor resolution_."""
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        source_adapter = PythonAstSourceAdapter()
        tree = ast.parse("import service\ninstance = service.Record()")
        type_aliases = PythonScopedTypeAliases(tree, node_index, source_adapter)
        type_aliases.collect()
        arguments = CallableArguments(node_index, type_aliases, source_adapter)
        symbols = PythonAstSymbolNodes(
            PythonAstSymbolNodesOptions(
                tree,
                node_index,
                arguments,
                PythonTypeDeclarationCollector(tree, arguments, node_index, source_adapter),
                PythonModuleInstanceCollector(
                    tree,
                    PythonReferenceAliases(PythonReferenceAliasState(), source_adapter),
                    source_adapter,
                    node_index,
                ),
            ),
        )
        instances = symbols.module_instances()
        instance = instances[0]
        self.assertEqual(instance["constructor"], "service.Record")

    def test_nested_type_alias_factory_collection(self) -> None:
        """Responsibilities: _nested alias factory detection_."""
        source = (
            "from typing_extensions import TypeAliasType\n"
            "Alias: object = wrap({'nested': [TypeAliasType('Alias', int)]})\n"
        )
        tree = ast.parse(source)
        node_index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        source_adapter = PythonAstSourceAdapter()
        arguments = CallableArguments(
            node_index,
            PythonScopedTypeAliases(tree, node_index, source_adapter),
            source_adapter,
        )
        collector = PythonTypeDeclarationCollector(tree, arguments, node_index, PythonAstSourceAdapter())

        self.assertEqual(collector.declarations(tree.body), [{"name": "Alias", "line": 1}])
