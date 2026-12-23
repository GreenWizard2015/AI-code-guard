import { TypeScriptModuleMatchResult } from "src/parser/type_script_ast/type_script_module_match_result";
import type {
	TypeScriptModuleDeclarationStructureAdapterProtocol,
	TypeScriptModuleMatchResultAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _declaration classification_, _binding pattern classification_. **/
export class TypeScriptModuleDeclarationStructureAdapter
	implements TypeScriptModuleDeclarationStructureAdapterProtocol
{
	/** Responsibilities: _TypeScript declaration structure operation_. **/
	public index_signature_declaration(
		signature_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.IndexSignatureDeclaration> {
		if (ts.isIndexSignatureDeclaration(signature_node)) {
			return new TypeScriptModuleMatchResult<ts.IndexSignatureDeclaration>({
				matched_values: new Map<boolean, ts.IndexSignatureDeclaration>([[true, signature_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.IndexSignatureDeclaration>({
			matched_values: new Map<boolean, ts.IndexSignatureDeclaration>(),
		});
	}

	/** Responsibilities: _TypeScript declaration structure operation_. **/
	public mapped_type_node(mapped_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.MappedTypeNode> {
		if (ts.isMappedTypeNode(mapped_node)) {
			return new TypeScriptModuleMatchResult<ts.MappedTypeNode>({
				matched_values: new Map<boolean, ts.MappedTypeNode>([[true, mapped_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.MappedTypeNode>({
			matched_values: new Map<boolean, ts.MappedTypeNode>(),
		});
	}

	/** Responsibilities: _TypeScript declaration structure operation_. **/
	public type_operator_node(operator_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeOperatorNode> {
		if (ts.isTypeOperatorNode(operator_node)) {
			return new TypeScriptModuleMatchResult<ts.TypeOperatorNode>({
				matched_values: new Map<boolean, ts.TypeOperatorNode>([[true, operator_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.TypeOperatorNode>({
			matched_values: new Map<boolean, ts.TypeOperatorNode>(),
		});
	}

	/** Responsibilities: _TypeScript declaration structure operation_. **/
	public array_binding_pattern(
		pattern_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.ArrayBindingPattern> {
		if (ts.isArrayBindingPattern(pattern_node)) {
			return new TypeScriptModuleMatchResult<ts.ArrayBindingPattern>({
				matched_values: new Map<boolean, ts.ArrayBindingPattern>([[true, pattern_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ArrayBindingPattern>({
			matched_values: new Map<boolean, ts.ArrayBindingPattern>(),
		});
	}

	/** Responsibilities: _TypeScript declaration structure operation_. **/
	public object_binding_pattern(
		binding_pattern_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.ObjectBindingPattern> {
		if (ts.isObjectBindingPattern(binding_pattern_node)) {
			return new TypeScriptModuleMatchResult<ts.ObjectBindingPattern>({
				matched_values: new Map<boolean, ts.ObjectBindingPattern>([[true, binding_pattern_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ObjectBindingPattern>({
			matched_values: new Map<boolean, ts.ObjectBindingPattern>(),
		});
	}

	/** Responsibilities: _TypeScript declaration structure operation_. **/
	public binding_element(element_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.BindingElement> {
		if (ts.isBindingElement(element_node)) {
			return new TypeScriptModuleMatchResult<ts.BindingElement>({
				matched_values: new Map<boolean, ts.BindingElement>([[true, element_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.BindingElement>({
			matched_values: new Map<boolean, ts.BindingElement>(),
		});
	}

	/** Responsibilities: _TypeScript declaration structure operation_. **/
	public class_declaration(declaration_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ClassDeclaration> {
		if (ts.isClassDeclaration(declaration_node)) {
			return new TypeScriptModuleMatchResult<ts.ClassDeclaration>({
				matched_values: new Map<boolean, ts.ClassDeclaration>([[true, declaration_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ClassDeclaration>({
			matched_values: new Map<boolean, ts.ClassDeclaration>(),
		});
	}

	/** Responsibilities: _TypeScript declaration structure operation_. **/
	public class_expression(expression_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ClassExpression> {
		if (ts.isClassExpression(expression_node)) {
			return new TypeScriptModuleMatchResult<ts.ClassExpression>({
				matched_values: new Map<boolean, ts.ClassExpression>([[true, expression_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ClassExpression>({
			matched_values: new Map<boolean, ts.ClassExpression>(),
		});
	}

	/** Responsibilities: _TypeScript declaration structure operation_. **/
	public class_like(class_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ClassLikeDeclaration> {
		if (ts.isClassLike(class_node)) {
			return new TypeScriptModuleMatchResult<ts.ClassLikeDeclaration>({
				matched_values: new Map<boolean, ts.ClassLikeDeclaration>([[true, class_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ClassLikeDeclaration>({
			matched_values: new Map<boolean, ts.ClassLikeDeclaration>(),
		});
	}

	/** Responsibilities: _module declaration classification_. **/
	public module_declaration(module_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ModuleDeclaration> {
		if (ts.isModuleDeclaration(module_node)) {
			return new TypeScriptModuleMatchResult<ts.ModuleDeclaration>({
				matched_values: new Map<boolean, ts.ModuleDeclaration>([[true, module_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ModuleDeclaration>({
			matched_values: new Map<boolean, ts.ModuleDeclaration>(),
		});
	}

	/** Responsibilities: _interface declaration classification_. **/
	public interface_declaration(
		interface_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.InterfaceDeclaration> {
		if (ts.isInterfaceDeclaration(interface_node)) {
			return new TypeScriptModuleMatchResult<ts.InterfaceDeclaration>({
				matched_values: new Map<boolean, ts.InterfaceDeclaration>([[true, interface_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.InterfaceDeclaration>({
			matched_values: new Map<boolean, ts.InterfaceDeclaration>(),
		});
	}

	/** Responsibilities: _TypeScript declaration structure operation_. **/
	public constructor_declaration(
		constructor_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.ConstructorDeclaration> {
		if (ts.isConstructorDeclaration(constructor_node)) {
			return new TypeScriptModuleMatchResult<ts.ConstructorDeclaration>({
				matched_values: new Map<boolean, ts.ConstructorDeclaration>([[true, constructor_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ConstructorDeclaration>({
			matched_values: new Map<boolean, ts.ConstructorDeclaration>(),
		});
	}

	/** Responsibilities: _TypeScript declaration structure operation_. **/
	public enum_declaration(enum_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.EnumDeclaration> {
		if (ts.isEnumDeclaration(enum_node)) {
			return new TypeScriptModuleMatchResult<ts.EnumDeclaration>({
				matched_values: new Map<boolean, ts.EnumDeclaration>([[true, enum_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.EnumDeclaration>({
			matched_values: new Map<boolean, ts.EnumDeclaration>(),
		});
	}

	/** Responsibilities: _TypeScript declaration structure operation_. **/
	public export_assignment(assignment_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ExportAssignment> {
		if (ts.isExportAssignment(assignment_node)) {
			return new TypeScriptModuleMatchResult<ts.ExportAssignment>({
				matched_values: new Map<boolean, ts.ExportAssignment>([[true, assignment_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ExportAssignment>({
			matched_values: new Map<boolean, ts.ExportAssignment>(),
		});
	}

	/** Responsibilities: _TypeScript declaration structure operation_. **/
	public export_declaration(export_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ExportDeclaration> {
		if (ts.isExportDeclaration(export_node)) {
			return new TypeScriptModuleMatchResult<ts.ExportDeclaration>({
				matched_values: new Map<boolean, ts.ExportDeclaration>([[true, export_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ExportDeclaration>({
			matched_values: new Map<boolean, ts.ExportDeclaration>(),
		});
	}
}
