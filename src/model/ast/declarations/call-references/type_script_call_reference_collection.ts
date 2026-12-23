import { METRIC_KIND_FUNCTION, METRIC_KIND_METHOD } from "src/constants";
import { TypeScriptReferenceQueryKind } from "src/model/types";
import { TypeScriptReferenceResolution } from "src/model/typescript/type_script_reference_resolution";
import type { CallReferenceOptions } from "src/parser/types";
import type { AstCallableReferenceRecord } from "src/source_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type { AstCallableReference } from "src/types";
import type { TypeScriptReferenceOwnershipContract } from "src/typescript_analysis_protocols";
import type ts from "typescript";

/** Responsibilities: _callable reference construction_, _reference result storage_. **/
export class TypeScriptCallReferenceCollection {
	private readonly _source_file: ts.SourceFile;
	private readonly _context: TypeScriptReferenceOwnershipContract;
	private readonly _collected_references: AstCallableReferenceRecord[];
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;

	/** Responsibilities: _method reference construction_. **/
	private method_reference(expression: ts.AccessExpression, line: number, caller_owner: string): AstCallableReference {
		const resolution = this._context.resolve_reference({
			kind: TypeScriptReferenceQueryKind.MethodReference,
			expression,
			owner: caller_owner,
		});
		return resolution.callable_reference(METRIC_KIND_METHOD, line);
	}

	/** Responsibilities: _callable reference normalization_. **/
	private call_reference(expression: ts.Expression, options: CallReferenceOptions): AstCallableReference {
		const line = this._source_file.getLineAndCharacterOfPosition(expression.getStart(this._source_file)).line;
		if (this._expression_shape.is_identifier(expression)) {
			const identity = this._context.function_reference(expression);
			const resolution = new TypeScriptReferenceResolution("", identity.name, identity.target_file);
			return resolution.callable_reference(METRIC_KIND_FUNCTION, line);
		}
		if (this._expression_shape.is_property_access(expression)) {
			return this.method_reference(expression, line, options.current_owner);
		}
		if (this._expression_shape.is_element_access(expression)) {
			return this.method_reference(expression, line, options.current_owner);
		}
		throw new Error("Unsupported TypeScript call reference expression.");
	}

	/** Responsibilities: _method reference collection_. **/
	private append_method_reference(reference: AstCallableReference, context: CallReferenceOptions): void {
		let caller_owner = context.current_owner;
		if (caller_owner.length === 0) {
			caller_owner = reference.caller_owner;
		}
		let is_call = context.is_call;
		if (!is_call) {
			is_call = reference.is_call;
		}
		this._collected_references.push({ ...reference, caller_owner, is_call });
	}

	/** Responsibilities: _reference collection initialization_. **/
	public constructor(
		source_file: ts.SourceFile,
		context: TypeScriptReferenceOwnershipContract,
		collected_references: AstCallableReferenceRecord[],
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._source_file = source_file;
		this._context = context;
		this._collected_references = collected_references;
		this._expression_shape = ast_adapters.expressions.shape;
		this._expression_literals = ast_adapters.expressions.literals;
	}

	/** Responsibilities: _identification supported callable reference_. **/
	public supported_reference(reference_expression: ts.Node): boolean {
		if (this._expression_shape.is_identifier(reference_expression)) {
			return true;
		}
		if (this._expression_shape.is_property_access(reference_expression)) {
			return true;
		}
		if (!this._expression_shape.is_element_access(reference_expression)) {
			return false;
		}
		const argument = reference_expression.argumentExpression;
		if (this._expression_literals.is_string_literal(argument)) {
			return true;
		}
		return this._expression_literals.static_template({ node: argument }).map(
			() => true,
			() => false,
		);
	}

	/** Responsibilities: _collection supported callable reference_. **/
	public append_expression_reference(expression: ts.Expression, options: CallReferenceOptions): void {
		if (!this.supported_reference(expression)) {
			return;
		}
		const reference = this.call_reference(expression, options);
		if (this._expression_shape.is_identifier(expression)) {
			this._collected_references.push(reference);
			return;
		}
		if (options.is_bound) {
			this._collected_references.push(reference);
			return;
		}
		this.append_method_reference(reference, options);
	}

	/** Responsibilities: _direct callable expression reference_. **/
	public append_direct_reference(expressions: readonly ts.Expression[], direct_owner: string): void {
		for (const expression of expressions) {
			this.append_expression_reference(expression, {
				current_owner: direct_owner,
				is_bound: false,
				is_call: false,
			});
			return;
		}
	}
}
