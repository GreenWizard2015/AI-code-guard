from __future__ import annotations

import ast
import unittest

from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.ast.type_declarations.annotation_names import AnnotationNames
from implementation.references.calls.call_returns import CallReturns
from implementation.references.calls.python_call_assignment import PythonCallAssignment
from implementation.references.calls.python_call_binding import PythonCallBinding
from implementation.references.calls.python_call_reference_options import (
    PythonCallReferenceOptions,
)
from implementation.references.instances.python_instance_collector import (
    PythonInstanceCollector,
)
from implementation.references.python_reference import PythonReference
from python_reference_test_support import PythonReferenceTestSupport


class PythonReferenceCallOwnershipTest(unittest.TestCase):
    """Responsibilities: _call binding ownership_, _return type ownership_."""

    def test_resolves_call_assignment_names_and_annotations(self) -> None:
        """Responsibilities: _call binding metadata results_."""
        reference_support = PythonReferenceTestSupport()
        tree = ast.parse(
            "plain = create()\nnamed: Package.Result = create()\nqualified: Result = create()\n",
        )
        index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        index.nodes(tree)

        calls = reference_support.call_nodes(tree)
        bindings = [PythonCallAssignment(call, index) for call in calls]

        self.assertEqual(
            {
                "binding_count": len(bindings),
                "annotations_by_target": {binding.target_name(): binding.annotation_name() for binding in bindings},
            },
            {
                "binding_count": 3,
                "annotations_by_target": {"plain": "", "named": "Result", "qualified": "Result"},
            },
        )

    def test_ignores_calls_without_a_direct_assignment_target(self) -> None:
        """Responsibilities: _unbound call metadata results_."""
        reference_support = PythonReferenceTestSupport()
        tree = ast.parse(
            "def run():\n    create()\n    return create()\n    left, right = create()\n",
        )
        index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        index.nodes(tree)

        calls = reference_support.call_nodes(tree)
        bindings = [PythonCallAssignment(call, index) for call in calls]

        self.assertEqual(
            {
                "unassigned_calls": sum(binding.target_name() == "" for binding in bindings),
                "empty_annotations": all(binding.annotation_name() == "" for binding in bindings),
            },
            {"unassigned_calls": 3, "empty_annotations": True},
        )

    def test_default_call_return_state_is_owned_by_collector(self) -> None:
        """Responsibilities: _default call return ownership_."""
        tree = ast.parse("def run():\n    pass\n")
        index = PythonAstNodeIndex(PythonAstTraversalAdapter())
        index.nodes(tree)
        return_collector = CallReturns(AnnotationNames(index), index)
        return_state = return_collector.return_state()
        return_state.store("make", "Service")
        stored_owner = return_state.value("make")
        return_state.state_cleanup()
        owner_after_cleanup = return_collector.value("make")
        self.assertEqual([stored_owner, owner_after_cleanup], ["Service", ""])

    def test_uses_one_return_owner_for_assigned_and_inline_factories(self) -> None:
        """Responsibilities: _factory owner resolution_."""
        reference_support = PythonReferenceTestSupport()
        scenario = reference_support.create_scenario(
            "class Service:\n    def execute(self):\n        pass\n\n"
            "def make() -> Service:\n    return Service()\n\n"
            "def run():\n    assigned = make()\n    assigned.execute()\n    make().execute()\n",
        )
        return_collector = scenario.return_state
        return_collector.collect_call_returns(scenario.tree, scenario.context)
        instance_collector = PythonInstanceCollector(
            scenario.tree,
            scenario.context,
            scenario.node_index,
            reference_support.node_factory(),
        )
        instance_collector.collect_instances(scenario.annotation_names)
        instance_collector.collect_for_aliases()
        calls = reference_support.method_calls(scenario.tree)
        owners = [scenario.context.attribute_owner(reference_support.call_receiver(call), "") for call in calls]
        self.assertEqual(owners, ["Service", "Service"])

    def test_resolves_property_reassignment_at_each_source_position(self) -> None:
        """Responsibilities: _positioned property ownership_."""
        reference_support = PythonReferenceTestSupport()
        scenario = reference_support.create_scenario(
            "class First:\n    def execute(self):\n        pass\n\n"
            "class Second:\n    def execute(self):\n        pass\n\n"
            "class Holder:\n    def run(self):\n"
            "        self.service = First()\n        self.service.execute()\n"
            "        self.service = Second()\n        self.service.execute()\n",
        )
        instance_collector = PythonInstanceCollector(
            scenario.tree,
            scenario.context,
            scenario.node_index,
            reference_support.node_factory(),
        )
        instance_collector.collect_instances(scenario.annotation_names)
        instance_collector.collect_for_aliases()
        calls = reference_support.method_calls(scenario.tree)
        owners = [scenario.context.attribute_owner(reference_support.call_receiver(call), "Holder") for call in calls]
        self.assertEqual(owners, ["First", "Second"])

    def test_resolves_static_and_nested_receiver_parameters_explicitly(self) -> None:
        """Responsibilities: _explicit Python receiver ownership_."""
        reference_support = PythonReferenceTestSupport()
        scenario = reference_support.create_scenario(
            "class Other:\n    def execute(self):\n        pass\n\n"
            "class Holder:\n"
            "    @staticmethod\n    def static(self: Other):\n        self.execute()\n"
            "    def run(self):\n        def inner(self: Other):\n            self.execute()\n"
            "        inner(Other())\n",
        )
        instance_collector = PythonInstanceCollector(
            scenario.tree,
            scenario.context,
            scenario.node_index,
            reference_support.node_factory(),
        )
        instance_collector.collect_instances(scenario.annotation_names)
        instance_collector.collect_for_aliases()
        calls = reference_support.method_calls(scenario.tree)
        owners = [scenario.context.attribute_owner(reference_support.call_receiver(call), "Holder") for call in calls]
        self.assertEqual(owners, ["Other", "Other"])

    def test_keeps_nested_factory_return_identity_lexically_bound(self) -> None:
        """Responsibilities: _lexical factory identity verification_."""
        reference_support = PythonReferenceTestSupport()
        source = (
            "def make() -> First:\n"
            "    return First()\n"
            "\n"
            "def run():\n"
            "    client = make()\n"
            "    client.execute()\n"
            "\n"
            "def unrelated():\n"
            "    def make() -> Second:\n"
            "        return Second()\n"
        )
        scenario = reference_support.create_scenario(source)
        return_collector = scenario.return_state
        return_collector.collect_call_returns(scenario.tree, scenario.context)
        instance_collector = PythonInstanceCollector(
            scenario.tree,
            scenario.context,
            scenario.node_index,
            reference_support.node_factory(),
        )
        instance_collector.collect_instances(scenario.annotation_names)
        calls = reference_support.method_calls(scenario.tree)
        owners = [scenario.context.attribute_owner(reference_support.call_receiver(call), "") for call in calls]
        self.assertEqual(owners, ["First"])

    def test_builds_reference_records(self) -> None:
        """Responsibilities: _reference records verification_."""
        reference_support = PythonReferenceTestSupport()
        scenario = reference_support.create_scenario("def run():\n    pass\n")
        reference = PythonReference(scenario.context, PythonAstTraversalAdapter())
        function_call = reference_support.call_expression("run()")
        function_options = PythonCallReferenceOptions(
            function_call,
            "Service",
            PythonCallBinding("", "", is_deferred=False),
        )
        function_reference = reference.for_call(function_options)
        method_call = reference_support.call_expression("service.run()")
        method_options = PythonCallReferenceOptions(
            method_call,
            "Service",
            PythonCallBinding("", "", is_deferred=False),
        )
        method_reference = reference.for_call(method_options)
        field_reference = reference.for_expression(ast.parse("handler.bind", mode="eval").body, "Service")
        self.assertEqual(
            {
                "reference_count": 3,
                "function_kind": function_reference["kind"],
                "method_is_call": method_reference["is_call"],
                "field_name": field_reference["name"],
            },
            {
                "reference_count": 3,
                "function_kind": "function",
                "method_is_call": True,
                "field_name": "bind",
            },
        )
