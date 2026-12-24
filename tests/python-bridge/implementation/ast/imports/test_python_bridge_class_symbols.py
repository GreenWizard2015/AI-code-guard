import ast
import json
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
from implementation.ast.type_declarations.python_type_declaration_collector import (
    PythonTypeDeclarationCollector,
)
from implementation.references.aliases.python_reference_aliases import PythonReferenceAliases
from implementation.references.data_models import PythonReferenceAliasState
from python_ast_adapter_test_helper import PythonAstAdapterTestHelper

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
        self.assertEqual(class_node["name"], "Service")
        self.assertEqual(class_node["base_class_names"], ["Record"])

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
        method_details = json.dumps(class_node["methods"], sort_keys=True)
        self.assertEqual(
            {
                "private_name": '"name": "_hidden"' in method_details,
                "private_visibility": '"visibility": "private"' in method_details,
                "public_name": '"name": "forward"' in method_details,
                "public_visibility": '"visibility": "public"' in method_details,
                "base_class_name": "base_class_name" in class_node,
            },
            {
                "private_name": True,
                "private_visibility": True,
                "public_name": True,
                "public_visibility": True,
                "base_class_name": False,
            },
        )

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
