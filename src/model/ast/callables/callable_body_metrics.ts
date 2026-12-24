import { TYPE_SCRIPT_CALLABLE_BODY_KINDS } from "src/constants";
import { MathAdapter } from "src/core/math_adapter";
import type { TypeScriptStatementSlocContract } from "src/model/protocols";
import type { MathAdapterProtocol } from "src/node_adapter_protocols";
import { TypeScriptCallableBody } from "src/parser/typescript-aliases/callables/type_script_callable_body";
import type { CallableBodyMetricsContract } from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstControlStatementAdapterProtocol,
	TypeScriptAstLoopStatementAdapterProtocol,
} from "src/type_script_ast_statement_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _callable source measurement_, _control flow depth analysis_. **/
export class CallableBodyMetrics implements CallableBodyMetricsContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _line_cache: Map<number, number>;
	private readonly _character_cache: Map<number, number>;
	private readonly _statement_sloc: TypeScriptStatementSlocContract;
	private readonly _callable_body: TypeScriptCallableBody;
	private readonly _loop_statements: TypeScriptAstLoopStatementAdapterProtocol;
	private readonly _control_statements: TypeScriptAstControlStatementAdapterProtocol;

	/** Responsibilities: _source position zero-based conversion_. **/
	private source_line(position: number): number {
		const cached = this._line_cache.get(position);
		if (cached !== undefined) {
			return cached;
		}
		const line = this._source_file.getLineAndCharacterOfPosition(position).line;
		this._line_cache.set(position, line);
		return line;
	}

	/** Responsibilities: _calculation line span callable_. **/
	private line_count(body: ts.Node): number {
		if (!this._loop_statements.is_block(body)) {
			return 2;
		}
		if (body.statements.length === 0) {
			return 0;
		}
		const first = body.statements[0];
		const last = body.statements.at(-1);
		if (first === undefined || last === undefined) {
			return 0;
		}
		const start = this.source_line(first.getStart(this._source_file));
		const end = this.source_line(last.end - 1);
		const span = end - start;
		return span + 1;
	}

	/** Responsibilities: _significant source line count_. **/
	private sloc_count(body: ts.Node): number {
		if (!this._loop_statements.is_block(body)) {
			return 2;
		}
		return 1 + this._statement_sloc.statement_sloc(body);
	}

	/** Responsibilities: _nested callable boundary classification_. **/
	private is_signature_declaration(node: ts.Node): boolean {
		const signature_kinds = new Set([
			ts.SyntaxKind.CallSignature,
			ts.SyntaxKind.ConstructSignature,
			ts.SyntaxKind.MethodSignature,
			ts.SyntaxKind.IndexSignature,
			ts.SyntaxKind.FunctionType,
			ts.SyntaxKind.ConstructorType,
			ts.SyntaxKind.JSDocFunctionType,
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.Constructor,
			ts.SyntaxKind.GetAccessor,
			ts.SyntaxKind.SetAccessor,
			ts.SyntaxKind.FunctionExpression,
			ts.SyntaxKind.ArrowFunction,
		]);
		return signature_kinds.has(node.kind);
	}

	/** Responsibilities: _nested control-flow depth_. **/
	private nested_flow_depth(
		current: ts.Node,
		depth: number,
		flow_callable: ts.SignatureDeclarationBase,
		controls: ReadonlySet<ts.SyntaxKind>,
		math_adapter: MathAdapterProtocol,
	): number {
		if (this.is_signature_declaration(current) && current !== flow_callable) {
			return depth;
		}
		let next_depth = depth;
		if (controls.has(current.kind)) {
			next_depth += 1;
		}
		let maximum = next_depth;
		current.forEachChild((child) => {
			const child_depth = this.nested_flow_depth(child, next_depth, flow_callable, controls, math_adapter);
			maximum = math_adapter.max(maximum, child_depth);
		});
		return maximum;
	}

	/** Responsibilities: _initialization source file line-count_. **/
	public constructor(
		source_file: ts.SourceFile,
		statement_sloc: TypeScriptStatementSlocContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._line_cache = new Map<number, number>();
		this._character_cache = new Map<number, number>();
		this._statement_sloc = statement_sloc;
		this._callable_body = new TypeScriptCallableBody(
			TYPE_SCRIPT_CALLABLE_BODY_KINDS,
			ast_adapters.expressions.typescript,
		);
		this._loop_statements = ast_adapters.statements.loops;
		this._control_statements = ast_adapters.statements.control;
		this._source_file = source_file;
	}

	/** Responsibilities: _callable significant character count_. **/
	public characters(measured_callable: ts.SignatureDeclarationBase): number {
		const math_adapter = new MathAdapter();
		const cached = this._character_cache.get(measured_callable.pos);
		if (cached !== undefined) {
			return cached;
		}
		const characters = this._callable_body.resolve(measured_callable, 1, (body) =>
			math_adapter.max(
				1,
				body
					.getText(this._source_file)
					.replace(/\breturn\b|[{}]/gu, "")
					.replace(/\s+/gu, "").length,
			),
		);
		this._character_cache.set(measured_callable.pos, characters);
		return characters;
	}

	/** Responsibilities: _callable body lines calculation_. **/
	public lines(line_callable: ts.SignatureDeclarationBase): number {
		return this._callable_body.resolve(line_callable, 0, (body) => this.line_count(body));
	}

	/** Responsibilities: _callable body SLOC calculation_. **/
	public sloc(sloc_callable: ts.SignatureDeclarationBase): number {
		return this._callable_body.resolve(sloc_callable, 1, (body) => this.sloc_count(body));
	}

	/** Responsibilities: _control-flow nesting depth calculation_. **/
	public control_flow_depth(flow_callable: ts.SignatureDeclarationBase): number {
		const math_adapter = new MathAdapter();
		const controls = new Set([
			ts.SyntaxKind.IfStatement,
			ts.SyntaxKind.ForStatement,
			ts.SyntaxKind.ForInStatement,
			ts.SyntaxKind.ForOfStatement,
			ts.SyntaxKind.WhileStatement,
			ts.SyntaxKind.DoStatement,
			ts.SyntaxKind.TryStatement,
			ts.SyntaxKind.SwitchStatement,
		]);
		return this._callable_body.resolve(flow_callable, 0, (body) =>
			this.nested_flow_depth(body, 0, flow_callable, controls, math_adapter),
		);
	}

	/** Responsibilities: _classification callable body only_. **/
	public exception_only(throw_callable: ts.SignatureDeclarationBase): boolean {
		return this._callable_body.resolve(throw_callable, false, (body) => {
			if (!this._loop_statements.is_block(body)) {
				return false;
			}
			if (body.statements.length !== 1) {
				return false;
			}
			const statement = body.statements.at(0);
			if (statement === undefined) {
				return false;
			}
			return this._control_statements.is_throw_statement(statement);
		});
	}
}
