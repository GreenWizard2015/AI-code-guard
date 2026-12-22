import type ts from "typescript";

/** Responsibilities: _structural downcast detection_. **/
export interface TypeScriptStructuralDowncastContract {
	reports(candidate: ts.Node): boolean;
}

/** Responsibilities: _expression operator containment_. **/
export interface TypeScriptExpressionOperatorContainmentContract {
	handles(candidate: ts.Node): boolean;
	contains(parent: ts.Node, nested_node: ts.Node): boolean;
}

/** Responsibilities: _callable overload classification_. **/
export interface TypeScriptOverloadRulesContract {
	function_overload(node: ts.FunctionDeclaration): boolean;
	class_method_overload(node: ts.MethodDeclaration): boolean;
	interface_method_overload(node: ts.MethodSignature): boolean;
	call_signature_overload(node: ts.CallSignatureDeclaration): boolean;
}

