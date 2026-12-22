import type { DuplicateTypeShape, NamedLine, NamedShape } from "src/types";
import type ts from "typescript";

import type { DuplicateTypeShapesContract } from "src/analysis_protocols";
import type { TypeScriptIndexedShapeCollection, TypeScriptShapeCollection } from "src/linting/types";
import { TypeScriptTypeShapeCollector } from "src/rules/typescript/syntax-rules/types/shapes/type_script_type_shape_collector";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { AstClassNode } from "src/types";

/** Responsibilities: _type shape normalization_, _cross-language duplicate grouping_. **/
export class DuplicateTypeShapes implements DuplicateTypeShapesContract {
	private readonly _typescript_cache: WeakMap<ts.SourceFile, readonly DuplicateTypeShape[]>;
	private readonly _python_cache: WeakMap<readonly AstClassNode[], readonly DuplicateTypeShape[]>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _duplicate shape identity_. **/
	private shape_key(fields: readonly string[], base_names: readonly string[]): string {
		const sorted_fields = [...fields];
		sorted_fields.sort((left, right) => left.localeCompare(right));
		const sorted_base_names = [...base_names];
		sorted_base_names.sort((left, right) => left.localeCompare(right));
		const serialized_base_names = sorted_base_names.map((base) => `base:${base}`);
		const serialized_parts = [...serialized_base_names, ...sorted_fields];
		const serialized = serialized_parts.join("\n");
		return serialized;
	}

	/** Responsibilities: _named shape its addition_. **/
	private add_shape(groups: Map<string, NamedLine[]>, shape: NamedShape): void {
		if (shape.fields.length === 0) {
			return;
		}
		const shape_key = this.shape_key(shape.fields, shape.base_names);
		let matches = groups.get(shape_key);
		if (matches === undefined) {
			matches = [];
			groups.set(shape_key, matches);
		}
		matches.push({ name: shape.name, line: shape.line });
	}

	/** Responsibilities: _identification groups containing duplicate_. **/
	private duplicate_groups(shapes: readonly NamedShape[]): DuplicateTypeShape[] {
		const groups = new Map<string, NamedLine[]>();
		for (const shape of shapes) {
			this.add_shape(groups, shape);
		}
		const duplicates: DuplicateTypeShape[] = [];
		for (const matches of groups.values()) {
			if (matches.length < 2) {
				continue;
			}
			for (const first of matches) {
				duplicates.push({ line: first.line, names: matches.map((match) => match.name) });
				break;
			}
		}
		return duplicates;
	}

	/** Responsibilities: _normalization Python classes conversion_. **/
	private python_shapes(classes: readonly AstClassNode[]): NamedShape[] {
		return classes.map((class_node) => ({
			name: class_node.identity.name,
			line: class_node.identity.start + 1,
			fields: class_node.field_analysis.fields.map((field) => `${field.name}:${field.type}`),
			base_names: class_node.structure.base_class_names,
		}));
	}

	/** Responsibilities: _duplicate TypeScript shape collection_. **/
	private typescript_shapes(input: TypeScriptShapeCollection): readonly DuplicateTypeShape[] {
		const cached = this._typescript_cache.get(input.source_file);
		if (cached !== undefined) {
			return cached;
		}
		const groups = this.duplicate_groups(input.shapes);
		const duplicates = Object.freeze(
			groups.map((shape) => Object.freeze({ line: shape.line, names: Object.freeze([...shape.names]) })),
		);
		this._typescript_cache.set(input.source_file, duplicates);
		return duplicates;
	}

	/** Responsibilities: _shape analysis cache initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._typescript_cache = new WeakMap<ts.SourceFile, readonly DuplicateTypeShape[]>();
		this._python_cache = new WeakMap<readonly AstClassNode[], readonly DuplicateTypeShape[]>();
		this._typescript = typescript;
	}

	/** Responsibilities: _reporting duplicate TypeScript type_. **/
	public typescript(source_file: ts.SourceFile): readonly DuplicateTypeShape[] {
		const cached = this._typescript_cache.get(source_file);
		if (cached !== undefined) {
			return cached;
		}
		const collector = new TypeScriptTypeShapeCollector(source_file, this._typescript);
		return this.typescript_shapes({ source_file, shapes: collector.collect() });
	}

	/** Responsibilities: _indexed TypeScript shape collection_. **/
	public duplicate_typescript_shapes(input: TypeScriptIndexedShapeCollection): readonly DuplicateTypeShape[] {
		const cached = this._typescript_cache.get(input.source_file);
		if (cached !== undefined) {
			return cached;
		}
		const collector = new TypeScriptTypeShapeCollector(input.source_file, this._typescript);
		const shapes: NamedShape[] = [];
		for (const shape_node of input.shape_nodes) {
			shapes.push(...collector.collect_type(shape_node));
		}
		return this.typescript_shapes({
			source_file: input.source_file,
			shapes,
		});
	}

	/** Responsibilities: _reporting duplicate Python class_. **/
	public python(classes: readonly AstClassNode[]): readonly DuplicateTypeShape[] {
		const cached = this._python_cache.get(classes);
		if (cached !== undefined) {
			return cached;
		}
		const groups = this.duplicate_groups(this.python_shapes(classes));
		const duplicates = Object.freeze(
			groups.map((shape) => Object.freeze({ line: shape.line, names: Object.freeze([...shape.names]) })),
		);
		this._python_cache.set(classes, duplicates);
		return duplicates;
	}
}
