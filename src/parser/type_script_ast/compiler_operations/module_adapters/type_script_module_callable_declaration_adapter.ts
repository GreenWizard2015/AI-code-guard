import { TypeScriptModuleMatchResult } from "src/parser/type_script_ast/type_script_module_match_result";
import type {
	TypeScriptModuleCallableDeclarationAdapterProtocol,
	TypeScriptModuleMatchResultAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _callable declaration guards_, _signature type guards_, _callable signature classification_. **/
export class TypeScriptModuleCallableDeclarationAdapter implements TypeScriptModuleCallableDeclarationAdapterProtocol {
	/** Responsibilities: _TypeScript callable declaration operation_. **/
	public call_signature_declaration(
		call_signature_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.CallSignatureDeclaration> {
		if (ts.isCallSignatureDeclaration(call_signature_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.CallSignatureDeclaration>([[true, call_signature_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.CallSignatureDeclaration>({
			matched_values: new Map<boolean, ts.CallSignatureDeclaration>(),
		});
	}

	/** Responsibilities: _TypeScript callable declaration operation_. **/
	public function_declaration(
		declaration_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.FunctionDeclaration> {
		if (ts.isFunctionDeclaration(declaration_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.FunctionDeclaration>([[true, declaration_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.FunctionDeclaration>({
			matched_values: new Map<boolean, ts.FunctionDeclaration>(),
		});
	}

	/** Responsibilities: _TypeScript callable declaration operation_. **/
	public function_expression(
		expression_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.FunctionExpression> {
		if (ts.isFunctionExpression(expression_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.FunctionExpression>([[true, expression_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.FunctionExpression>({
			matched_values: new Map<boolean, ts.FunctionExpression>(),
		});
	}

	/** Responsibilities: _TypeScript callable declaration operation_. **/
	public function_like(callable_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.SignatureDeclaration> {
		if (ts.isFunctionLike(callable_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.SignatureDeclaration>([[true, callable_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.SignatureDeclaration>({
			matched_values: new Map<boolean, ts.SignatureDeclaration>(),
		});
	}

	/** Responsibilities: _TypeScript callable declaration operation_. **/
	public function_type_node(type_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.FunctionTypeNode> {
		if (ts.isFunctionTypeNode(type_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.FunctionTypeNode>([[true, type_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.FunctionTypeNode>({
			matched_values: new Map<boolean, ts.FunctionTypeNode>(),
		});
	}

	/** Responsibilities: _TypeScript callable declaration operation_. **/
	public getter_declaration(
		getter_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.GetAccessorDeclaration> {
		if (ts.isGetAccessor(getter_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.GetAccessorDeclaration>([[true, getter_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.GetAccessorDeclaration>({
			matched_values: new Map<boolean, ts.GetAccessorDeclaration>(),
		});
	}

	/** Responsibilities: _TypeScript callable declaration operation_. **/
	public interface_declaration(
		interface_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.InterfaceDeclaration> {
		if (ts.isInterfaceDeclaration(interface_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.InterfaceDeclaration>([[true, interface_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.InterfaceDeclaration>({
			matched_values: new Map<boolean, ts.InterfaceDeclaration>(),
		});
	}

	/** Responsibilities: _TypeScript callable declaration operation_. **/
	public method_declaration(method_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.MethodDeclaration> {
		if (ts.isMethodDeclaration(method_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.MethodDeclaration>([[true, method_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.MethodDeclaration>({
			matched_values: new Map<boolean, ts.MethodDeclaration>(),
		});
	}

	/** Responsibilities: _TypeScript callable declaration operation_. **/
	public method_signature(
		method_signature_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.MethodSignature> {
		if (ts.isMethodSignature(method_signature_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.MethodSignature>([[true, method_signature_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.MethodSignature>({
			matched_values: new Map<boolean, ts.MethodSignature>(),
		});
	}

	/** Responsibilities: _TypeScript callable declaration operation_. **/
	public parameter(parameter_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ParameterDeclaration> {
		if (ts.isParameter(parameter_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.ParameterDeclaration>([[true, parameter_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ParameterDeclaration>({
			matched_values: new Map<boolean, ts.ParameterDeclaration>(),
		});
	}

	/** Responsibilities: _TypeScript callable declaration operation_. **/
	public setter_declaration(
		setter_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.SetAccessorDeclaration> {
		if (ts.isSetAccessor(setter_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.SetAccessorDeclaration>([[true, setter_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.SetAccessorDeclaration>({
			matched_values: new Map<boolean, ts.SetAccessorDeclaration>(),
		});
	}
}
