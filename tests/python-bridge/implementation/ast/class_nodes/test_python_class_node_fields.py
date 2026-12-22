import ast
import unittest

from implementation.ast.data_models import PythonAstAdapterSet
from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.ast.python_ast_tree import PythonAstTree
from python_perf_counter_adapter import PythonPerfCounterAdapter


class PythonClassNodeFieldsTest(unittest.TestCase):
    """Responsibilities: _field scope classification_, _field annotation classification_."""

    def test_normalizes_constructor_and_method_fields_with_ownership(self) -> None:
        """Responsibilities: _field scope classification_."""
        source = """\
class Cache:
    class_count: int = 0
    def __init__(self):
        self.entries: dict[str, int] = {}
        self.cache_size = 0
        if self.cache_size:
            self.cache_size = 1
        local_count = 0
    def reset(self):
        self.reset_count = 0
"""
        module = ast.parse(source)
        traversal_adapter = PythonAstTraversalAdapter()
        node_index = PythonAstNodeIndex(traversal_adapter)
        adapters = PythonAstAdapterSet(
            traversal_adapter,
            PythonAstSourceAdapter(),
            PythonAstTraversalAdapter(),
            PythonPerfCounterAdapter(),
        )
        tree = PythonAstTree(source, module, node_index, adapters)
        class_nodes = tree.class_nodes()
        class_node = class_nodes[0]
        fields = class_node["fields"]
        actual_fields = {
            field["name"]: {
                "class_scope": field["class_scope"],
                "type_kind": field["type_kind"],
                "class_variable": field["class_variable"],
            }
            for field in fields
        }
        self.assertEqual(
            {"field_count": len(actual_fields), "fields": actual_fields},
            {
                "field_count": 4,
                "fields": {
                    "class_count": {"class_scope": True, "type_kind": "basic", "class_variable": False},
                    "entries": {"class_scope": False, "type_kind": "generic", "class_variable": False},
                    "cache_size": {"class_scope": False, "type_kind": "basic", "class_variable": False},
                    "reset_count": {"class_scope": False, "type_kind": "basic", "class_variable": False},
                },
            },
        )

    def test_collects_only_declared_class_fields(self) -> None:
        """Responsibilities: _declared class field collection_."""
        source = "class Cache:\n    class_count: int = 0\n"
        module = ast.parse(source)
        traversal_adapter = PythonAstTraversalAdapter()
        node_index = PythonAstNodeIndex(traversal_adapter)
        adapters = PythonAstAdapterSet(
            traversal_adapter,
            PythonAstSourceAdapter(),
            PythonAstTraversalAdapter(),
            PythonPerfCounterAdapter(),
        )
        tree = PythonAstTree(source, module, node_index, adapters)
        class_nodes = tree.class_nodes()
        class_node = class_nodes[0]

        self.assertEqual([field["name"] for field in class_node["fields"]], ["class_count"])

    def test_collects_only_untyped_method_fields(self) -> None:
        """Responsibilities: _untyped field collection_."""
        source = """\
class Cache:
    def __init__(self):
        self.entries: int = 0
        self.cache_size = 0
    def reset(self):
        self.reset_count = 0
"""
        module = ast.parse(source)
        traversal_adapter = PythonAstTraversalAdapter()
        node_index = PythonAstNodeIndex(traversal_adapter)
        adapters = PythonAstAdapterSet(
            traversal_adapter,
            PythonAstSourceAdapter(),
            PythonAstTraversalAdapter(),
            PythonPerfCounterAdapter(),
        )
        tree = PythonAstTree(source, module, node_index, adapters)
        class_nodes = tree.class_nodes()
        class_node = class_nodes[0]
        untyped_fields = class_node["untyped_fields"]

        self.assertEqual({field["name"] for field in untyped_fields}, {"cache_size", "reset_count"})

    def test_ignores_assignments_inside_nested_callable_and_class(self) -> None:
        """Responsibilities: _nested execution boundary_, _nested declaration boundary_."""
        source = """\
class Cache:
    def reset(self):
        self.owned_count = 0
        def nested_reset():
            self.nested_count = 0
        class Nested:
            def create(self):
                self.nested_class_count = 0
"""
        module = ast.parse(source)
        traversal_adapter = PythonAstTraversalAdapter()
        node_index = PythonAstNodeIndex(traversal_adapter)
        adapters = PythonAstAdapterSet(
            traversal_adapter,
            PythonAstSourceAdapter(),
            PythonAstTraversalAdapter(),
            PythonPerfCounterAdapter(),
        )
        tree = PythonAstTree(source, module, node_index, adapters)
        class_nodes = tree.class_nodes()
        class_node = class_nodes[0]
        fields = class_node["fields"]

        self.assertEqual([field["name"] for field in fields], ["owned_count"])

    def test_collects_dict_update_instance_fields_as_untyped_state(self) -> None:
        """Responsibilities: _instance dictionary update fields_."""
        source = (
            "class Credential:\n"
            "    def __init__(self, token):\n"
            "        self.__dict__.update({'token': token.strip()})\n"
        )
        module = ast.parse(source)
        traversal_adapter = PythonAstTraversalAdapter()
        node_index = PythonAstNodeIndex(traversal_adapter)
        adapters = PythonAstAdapterSet(
            traversal_adapter,
            PythonAstSourceAdapter(),
            PythonAstTraversalAdapter(),
            PythonPerfCounterAdapter(),
        )
        tree = PythonAstTree(source, module, node_index, adapters)
        class_nodes = tree.class_nodes()
        class_node = class_nodes[0]
        fields = class_node["fields"]
        untyped_fields = class_node["untyped_fields"]

        self.assertEqual([field["name"] for field in fields], ["token"])
        self.assertEqual([field["name"] for field in untyped_fields], ["token"])
