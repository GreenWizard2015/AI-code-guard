from __future__ import annotations

import sys
from pathlib import Path

from implementation.ast.data_models import PythonAstAdapterSet
from implementation.ast.python_ast_bridge import PythonAstBridge
from implementation.ast.python_ast_declaration_schema import PythonAstDeclarationSchema
from implementation.ast.python_ast_document_schema import PythonAstDocumentSchema
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.python_json_adapter import PythonJsonAdapter
from path_python_bridge_file_io import PathPythonBridgeFileIO
from implementation.ast.python_ast_tree import PythonAstTree
from python_bridge_input import PythonBridgeInput
from python_bridge_entrypoint_options import PythonBridgeEntrypointOptions
from python_bridge_transport_assembly import PythonBridgeTransportAssembly
from python_perf_counter_adapter import PythonPerfCounterAdapter


if __name__ == "__main__":
    traversal_adapter = PythonAstTraversalAdapter()
    source_adapter = PythonAstSourceAdapter()
    time_adapter = PythonPerfCounterAdapter()
    ast_adapters = PythonAstAdapterSet(
        traversal=traversal_adapter,
        source=source_adapter,
        node_factory=traversal_adapter,
        time=time_adapter,
    )
    declaration_schema = PythonAstDeclarationSchema()
    document_schema = PythonAstDocumentSchema(declaration_schema)
    bridge = PythonAstBridge(PythonAstTree, ast_adapters, document_schema)
    file_io = PathPythonBridgeFileIO(Path.cwd())
    input_source = PythonBridgeInput(file_io)
    json_adapter = PythonJsonAdapter()
    json_reader = json_adapter
    options = PythonBridgeEntrypointOptions(
        bridge,
        sys.stdin,
        sys.stdout,
        input_source,
        json_reader,
        json_adapter,
    )
    transport = PythonBridgeTransportAssembly(options)
    transport.run_cli(sys.argv)
