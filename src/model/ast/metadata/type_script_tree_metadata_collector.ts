import { TYPESCRIPT_TREE_METADATA_FLAGS } from "src/constants";
import { TypeScriptImportIssues } from "src/model/ast/declarations/type_script_import_issues";
import {
	TYPESCRIPT_CLASS_METADATA_NODE_KINDS,
	TYPE_SCRIPT_METADATA_NODE_INDEX_CONFIGURATION,
} from "src/model/ast/metadata/constants";
import { TypeScriptDeclarationMetadata } from "src/model/ast/metadata/type_script_declaration_metadata";
import { TypeScriptSymbolDeclaration } from "src/model/ast/declarations/type_script_symbol_declaration";
import { TypeScriptLiteralMetadata } from "src/model/ast/metadata/type_script_literal_metadata";
import type {
	TreeMetadataState,
	TypeScriptMetadataCollectionOptions,
	TypeScriptMetadataSourceLocation,
} from "src/model/types";
import { TypeScriptAstDispatchPhase } from "src/parser/analysis/protocols";
import type { CallableSourceLineResolver } from "src/runtime_types";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { TypeScriptTreeMetadata } from "src/source_types";
import type { AstLiteralReference, LineDepth } from "src/types";
import type { CallableCallReferenceVisitor } from "src/typescript_analysis_types";
import type { TypeScriptMetadataNodeIndexConfiguration } from "src/model/types";
import type { AstLiteralConstant } from "src/types";
import type {
	TypeScriptClassMetadataCollection,
	TypeScriptTreeMetadataCollectorContract,
} from "src/typescript_analysis_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstTraversalContract } from "src/typescript_runtime_protocols";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import type ts from "typescript";
import type {
	TypeScriptFlaggedMetadataNodeAppendRequest,
	TypeScriptMetadataNodeAppendRequest,
	TypeScriptTreeMetadataCollectorOptions,
} from "src/model/ast/metadata/types";

/** Responsibilities: _TypeScript tree metadata traversal_, _AST metadata assembly_. **/
export class TypeScriptTreeMetadataCollector implements TypeScriptTreeMetadataCollectorContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _declaration_metadata: TypeScriptDeclarationMetadata;
	private readonly _symbol_declaration: TypeScriptSymbolDeclaration;
	private readonly _import_issues: TypeScriptImportIssues;
	private readonly _literal_metadata: TypeScriptLiteralMetadata;
	private readonly _metadata_node_index: TypeScriptMetadataNodeIndexConfiguration;
	private readonly _traversal: TypeScriptAstTraversalContract;
	private readonly _empty_location: TypeScriptMetadataSourceLocation;
	private readonly _registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _deep attribute access depth_. **/
	private attribute_access_depth(node: ts.PropertyAccessExpression): number {
		let depth = 2;
		let expression = node.expression;
		while (this._expression_shape.is_property_access(expression)) {
			depth += 1;
			expression = expression.expression;
		}
		return depth;
	}

	/** Responsibilities: _deep attribute access metadata_. **/
	private append_attribute_access(
		property_node: ts.Node,
		access_location: TypeScriptMetadataSourceLocation,
		accesses: LineDepth[],
	): void {
		if (!this._expression_shape.is_property_access(property_node)) {
			return;
		}
		if (this._expression_shape.is_property_access(property_node.parent)) {
			return;
		}
		const depth = this.attribute_access_depth(property_node);
		if (depth > 4) {
			accesses.push({ line: access_location.line, depth });
		}
	}

	/** Responsibilities: _node metadata extraction_. **/
	private append_symbol_metadata(
		node: ts.Node,
		flags: number,
		line: number,
		state: TreeMetadataState,
	): void {
		this._declaration_metadata.append_node_metadata(node, flags, line, state);
		const is_import_symbol = (flags & TYPESCRIPT_TREE_METADATA_FLAGS.import_symbol) !== 0;
		const is_named_symbol = (flags & TYPESCRIPT_TREE_METADATA_FLAGS.named_symbol) !== 0;
		if (is_named_symbol && !is_import_symbol) {
			state.named_symbols.push(...this._symbol_declaration.declaration_symbols(node));
		}
	}

	/** Responsibilities: _literal metadata extraction_. **/
	private append_literal_metadata(
		node: ts.Node,
		line: number,
		collection_options: TypeScriptMetadataCollectionOptions,
	): void {
		this._literal_metadata.append_node(
			node,
			line,
			collection_options.literal_references,
			collection_options.literal_constants,
		);
	}

	/** Responsibilities: _node metadata extraction_. **/
	private append_metadata_node(request: TypeScriptMetadataNodeAppendRequest): void {
		const { node, flags, collection_options } = request;
		let requires_line = (flags & TYPESCRIPT_TREE_METADATA_FLAGS.source_line) !== 0;
		const is_identifier = (flags & TYPESCRIPT_TREE_METADATA_FLAGS.identifier) !== 0;
		if (!requires_line && is_identifier) {
			requires_line = this._declaration_metadata.requires_identifier_line(node);
		}
		let location = this._empty_location;
		if (requires_line) {
			location = { line: collection_options.line_for(node.getStart(this._source_file)) };
		}
		this.append_symbol_metadata(node, flags, location.line, collection_options.state);
		this.append_attribute_access(node, location, collection_options.state.attribute_accesses);
		if ((flags & TYPESCRIPT_TREE_METADATA_FLAGS.literal) !== 0) {
			this.append_literal_metadata(node, location.line, collection_options);
		}
	}

	/** Responsibilities: _tree metadata state_. **/
	private metadata_state(): TreeMetadataState {
		return {
			attribute_accesses: [],
			named_symbols: [],
			symbol_references: [],
			type_declarations: [],
			import_issues: [],
		};
	}

	/** Responsibilities: _tree metadata assembly_. **/
	private metadata_result(
		state: TreeMetadataState,
		literal_references: AstLiteralReference[],
		literal_constants: AstLiteralConstant[],
	): TypeScriptTreeMetadata {
		return {
			attribute_accesses: state.attribute_accesses,
			symbol_references: state.symbol_references,
			literal_references,
			literal_constants,
			import_issues: state.import_issues,
			named_symbols: state.named_symbols,
			type_declarations: state.type_declarations,
		};
	}

	/** Responsibilities: _metadata flag traversal_. **/
	private append_flagged_node(request: TypeScriptFlaggedMetadataNodeAppendRequest): void {
		const { traversal_node, on_reference, collection_options } = request;
		const { node, owner } = traversal_node;
		const flags = this._metadata_node_index.flags_by_kind.get(node.kind) ?? 0;
		if (flags !== 0) {
			const metadata_flags = flags & ~TYPESCRIPT_TREE_METADATA_FLAGS.call_reference;
			if (metadata_flags !== 0) {
				this.append_metadata_node({ node, flags: metadata_flags, collection_options });
			}
			if ((flags & TYPESCRIPT_TREE_METADATA_FLAGS.call_reference) !== 0) {
				on_reference(node, owner);
			}
		}
	}

	/** Responsibilities: _tree metadata ownership_. **/
	public constructor(options: TypeScriptTreeMetadataCollectorOptions) {
		const { source_file, require_aliases, declaration_names, traversal, registry_constructor, ast_adapters } = options;
		this._source_file = source_file;
		this._traversal = traversal;
		this._import_issues = new TypeScriptImportIssues(source_file, require_aliases, ast_adapters);
		this._declaration_metadata = new TypeScriptDeclarationMetadata(
			source_file,
			this._import_issues,
			declaration_names,
			ast_adapters,
		);
		this._symbol_declaration = new TypeScriptSymbolDeclaration(source_file, ast_adapters);
		this._literal_metadata = new TypeScriptLiteralMetadata(source_file, ast_adapters);
		this._metadata_node_index = TYPE_SCRIPT_METADATA_NODE_INDEX_CONFIGURATION;
		this._empty_location = { line: 0 };
		this._registry_constructor = registry_constructor;
		this._expression_shape = ast_adapters.expressions.shape;
	}

	/** Responsibilities: _AST metadata collection_. **/
	public collect(
		line_for: CallableSourceLineResolver,
		on_reference: CallableCallReferenceVisitor,
		class_metadata: TypeScriptClassMetadataCollection,
		stage_timer: LintStageTimerContract,
	): TypeScriptTreeMetadata {
		const state = this.metadata_state();
		state.import_issues.push(...this._import_issues.late_import_issues(this._source_file, line_for));
		const literal_references: AstLiteralReference[] = [];
		const literal_constants: AstLiteralConstant[] = [];
		const options = { state, literal_references, literal_constants, line_for };
		const dispatcher = new this._registry_constructor<void>();
			dispatcher.register(
				TypeScriptAstDispatchPhase.SourceMetadata,
				this._metadata_node_index.node_kinds,
				(traversal_node) => this.append_flagged_node({ traversal_node, on_reference, collection_options: options }),
			);
		dispatcher.register(TypeScriptAstDispatchPhase.SourceMetadata, TYPESCRIPT_CLASS_METADATA_NODE_KINDS, ({ node }) =>
			stage_timer.measure("startup.project-context.source-records.record-construction.classes", () =>
				class_metadata.node_factory.append_node(node, class_metadata.nodes),
			),
		);
		dispatcher.dispatch(TypeScriptAstDispatchPhase.SourceMetadata, this._traversal, this._source_file, undefined);
		return this.metadata_result(state, literal_references, literal_constants);
	}
}
