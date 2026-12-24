import ast
import unittest

from implementation.ast.data_models import PythonAstAdapterSet
from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.ast.python_ast_tree import PythonAstTree
from implementation.python_json_adapter import PythonJsonAdapter
from python_perf_counter_adapter import PythonPerfCounterAdapter


class PythonClassNodeFieldsTest(unittest.TestCase):
    """Responsibilities: _field scope classification_, _field annotation classification_."""

    def test_class_field_has_class_scope(self) -> None:
        """Responsibilities: _class field scope_."""
        source = "class Cache:\n    class_count: int = 0\n"
        traversal_adapter = PythonAstTraversalAdapter()
        tree = PythonAstTree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(traversal_adapter),
            PythonAstAdapterSet(
                traversal_adapter,
                PythonAstSourceAdapter(),
                traversal_adapter,
                PythonPerfCounterAdapter(),
            ),
        )
        class_nodes = tree.class_nodes()
        class_node = class_nodes[0]
        json_reader = PythonJsonAdapter()
        json_reader.read(class_node["fields"])
        class_field_values = json_reader.array()
        json_reader.read(class_field_values[0])
        class_field = json_reader.object()
        self.assertEqual(class_field["class_scope"], True)

    def test_constructor_field_type(self) -> None:
        """Responsibilities: _constructor field annotation_."""
        source = "class Cache:\n    def __init__(self):\n        self.entries: dict[str, int] = {}\n"
        traversal_adapter = PythonAstTraversalAdapter()
        tree = PythonAstTree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(traversal_adapter),
            PythonAstAdapterSet(
                traversal_adapter,
                PythonAstSourceAdapter(),
                traversal_adapter,
                PythonPerfCounterAdapter(),
            ),
        )
        class_nodes = tree.class_nodes()
        class_node = class_nodes[0]
        json_reader = PythonJsonAdapter()
        json_reader.read(class_node["fields"])
        constructor_field_values = json_reader.array()
        json_reader.read(constructor_field_values[0])
        constructor_field = json_reader.object()
        self.assertEqual(
            {"scope": constructor_field["class_scope"], "type": constructor_field["type"]},
            {"scope": False, "type": "dict[str, int]"},
        )

    def test_collects_only_declared_class_fields(self) -> None:
        """Responsibilities: _declared class field collection_."""
        source = "class Cache:\n    class_count: int = 0\n"
        traversal_adapter = PythonAstTraversalAdapter()
        tree = PythonAstTree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(traversal_adapter),
            PythonAstAdapterSet(
                traversal_adapter,
                PythonAstSourceAdapter(),
                traversal_adapter,
                PythonPerfCounterAdapter(),
            ),
        )
        class_nodes = tree.class_nodes()
        class_node = class_nodes[0]

        self.assertEqual(
            class_node["fields"],
            [
                {
                    "line": 1,
                    "name": "class_count",
                    "value_name": "",
                    "type": "int",
                    "type_kind": "basic",
                    "readonly": False,
                    "class_variable": False,
                    "class_scope": True,
                    "visibility": "public",
                },
            ],
        )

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
        traversal_adapter = PythonAstTraversalAdapter()
        tree = PythonAstTree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(traversal_adapter),
            PythonAstAdapterSet(
                traversal_adapter,
                PythonAstSourceAdapter(),
                traversal_adapter,
                PythonPerfCounterAdapter(),
            ),
        )
        class_nodes = tree.class_nodes()
        class_node = class_nodes[0]
        self.assertEqual(
            class_node["untyped_fields"],
            [{"line": 3, "name": "cache_size"}, {"line": 5, "name": "reset_count"}],
        )

    def test_ignores_assignments_inside_nested_callable(self) -> None:
        """Responsibilities: _nested callable execution boundary_."""
        source = """\
class Cache:
    def reset(self):
        self.owned_count = 0
        def nested_reset():
            self.nested_count = 0
"""
        traversal_adapter = PythonAstTraversalAdapter()
        tree = PythonAstTree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(traversal_adapter),
            PythonAstAdapterSet(
                traversal_adapter,
                PythonAstSourceAdapter(),
                traversal_adapter,
                PythonPerfCounterAdapter(),
            ),
        )
        class_nodes = tree.class_nodes()
        class_node = class_nodes[0]
        json_reader = PythonJsonAdapter()
        json_reader.read(class_node["fields"])
        field_values = json_reader.array()
        json_reader.read(field_values[0])
        field_data = json_reader.object()
        json_reader.read(field_data["name"])
        self.assertEqual(
            {"field_count": len(field_values), "field_name": json_reader.text()},
            {"field_count": 1, "field_name": "owned_count"},
        )

    def test_ignores_assignments_inside_nested_class(self) -> None:
        """Responsibilities: _nested class declaration boundary_."""
        source = """\
class Cache:
    def reset(self):
        self.owned_count = 0
        class Nested:
            def create(self):
                self.nested_class_count = 0
"""
        traversal_adapter = PythonAstTraversalAdapter()
        tree = PythonAstTree(
            source,
            ast.parse(source),
            PythonAstNodeIndex(traversal_adapter),
            PythonAstAdapterSet(
                traversal_adapter,
                PythonAstSourceAdapter(),
                traversal_adapter,
                PythonPerfCounterAdapter(),
            ),
        )
        class_nodes = tree.class_nodes()
        class_node = class_nodes[0]
        json_reader = PythonJsonAdapter()
        json_reader.read(class_node["fields"])
        field_values = json_reader.array()
        json_reader.read(field_values[0])
        field_data = json_reader.object()
        json_reader.read(field_data["name"])
        self.assertEqual(
            {"field_count": len(field_values), "field_name": json_reader.text()},
            {"field_count": 1, "field_name": "owned_count"},
        )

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
        self.assertEqual(
            class_node["fields"],
            [
                {
                    "line": 2,
                    "name": "token",
                    "value_name": "",
                    "type": "",
                    "type_kind": "basic",
                    "readonly": False,
                    "class_variable": False,
                    "class_scope": False,
                    "visibility": "public",
                },
            ],
        )
        self.assertEqual(class_node["untyped_fields"], [{"line": 2, "name": "token"}])
