import { ExecutableFunctionBodyFoundState } from "src/rules/typescript/syntax-rules/ast/adapters/executable_function_body_found_state";
import { ExecutableFunctionBodyMissingState } from "src/rules/typescript/syntax-rules/ast/adapters/executable_function_body_missing_state";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	ExecutableFunctionBodyStateAdapterProtocol,
	FunctionDeclarationBodyStateRequest,
	MemberDeclarationBodyStateRequest,
} from "src/type_script_ast_executable_body_protocols";
import ts from "typescript";

/** Responsibilities: _callable declaration guards_, _class declaration guards_. **/
export class TypeScriptAstCallableDeclarationAdapter implements TypeScriptAstCallableDeclarationAdapterProtocol {
	/** Responsibilities: _function body state_. **/
	private function_body_state(
		request: FunctionDeclarationBodyStateRequest,
	): ExecutableFunctionBodyStateAdapterProtocol {
		const node = request.function_candidate;
		if (ts.isFunctionDeclaration(node) && node.body !== undefined) {
			return new ExecutableFunctionBodyFoundState(node, node.body);
		}
		if (ts.isFunctionExpression(node) && node.body !== undefined) {
			return new ExecutableFunctionBodyFoundState(node, node.body);
		}
		if (ts.isArrowFunction(node) && node.body !== undefined) {
			return new ExecutableFunctionBodyFoundState(node, node.body);
		}
		return new ExecutableFunctionBodyMissingState(node);
	}

	/** Responsibilities: _class member body state_. **/
	private member_body_state(request: MemberDeclarationBodyStateRequest): ExecutableFunctionBodyStateAdapterProtocol {
		const node = request.member_candidate;
		if (ts.isMethodDeclaration(node) && node.body !== undefined) {
			return new ExecutableFunctionBodyFoundState(node, node.body);
		}
		if (ts.isConstructorDeclaration(node) && node.body !== undefined) {
			return new ExecutableFunctionBodyFoundState(node, node.body);
		}
		if (ts.isGetAccessor(node) && node.body !== undefined) {
			return new ExecutableFunctionBodyFoundState(node, node.body);
		}
		if (ts.isSetAccessor(node) && node.body !== undefined) {
			return new ExecutableFunctionBodyFoundState(node, node.body);
		}
		return new ExecutableFunctionBodyMissingState(node);
	}

	/** Responsibilities: _TypeScript arrow function declarations_. **/
	public is_arrow_function(node: ts.Node): node is ts.ArrowFunction {
		return ts.isArrowFunction(node);
	}

	/** Responsibilities: _TypeScript class declarations_. **/
	public is_class_declaration(node: ts.Node): node is ts.ClassDeclaration {
		return ts.isClassDeclaration(node);
	}

	/** Responsibilities: _TypeScript class expressions_. **/
	public is_class_expression(node: ts.Node): node is ts.ClassExpression {
		return ts.isClassExpression(node);
	}

	/** Responsibilities: _TypeScript class-like declarations_. **/
	public is_class_like(node: ts.Node): node is ts.ClassLikeDeclaration {
		return ts.isClassLike(node);
	}

	/** Responsibilities: _TypeScript constructor declarations_. **/
	public is_constructor_declaration(node: ts.Node): node is ts.ConstructorDeclaration {
		return ts.isConstructorDeclaration(node);
	}

	/** Responsibilities: _TypeScript function declarations_. **/
	public is_function_declaration(node: ts.Node): node is ts.FunctionDeclaration {
		return ts.isFunctionDeclaration(node);
	}

	/** Responsibilities: _TypeScript function expressions_. **/
	public is_function_expression(node: ts.Node): node is ts.FunctionExpression {
		return ts.isFunctionExpression(node);
	}

	/** Responsibilities: _TypeScript function-like signatures_. **/
	public is_function_like(node: ts.Node): node is ts.SignatureDeclaration {
		return ts.isFunctionLike(node);
	}

	/** Responsibilities: _executable function-like declarations_. **/
	public executable_function_like(callable_node: ts.Node): ExecutableFunctionBodyStateAdapterProtocol {
		const function_body = this.function_body_state({ function_candidate: callable_node });
		if (function_body.present()) {
			return function_body;
		}
		return this.member_body_state({ member_candidate: callable_node });
	}

	/** Responsibilities: _TypeScript getter accessors_. **/
	public is_get_accessor(node: ts.Node): node is ts.GetAccessorDeclaration {
		return ts.isGetAccessor(node);
	}

	/** Responsibilities: _TypeScript method declarations_. **/
	public is_method_declaration(node: ts.Node): node is ts.MethodDeclaration {
		return ts.isMethodDeclaration(node);
	}

	/** Responsibilities: _TypeScript setter accessors_. **/
	public is_set_accessor(node: ts.Node): node is ts.SetAccessorDeclaration {
		return ts.isSetAccessor(node);
	}
}
