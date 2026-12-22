import type {
	AstCallableNode,
	AstCallableReference,
	AstClassNode,
	AstImportIssue,
	AstLanguage,
	AstLiteralConstant,
	AstLiteralReference,
	AstParseIssue,
	AstReferenceAlias,
	AstTypeMembers,
	LineDepth,
	NamedLine,
	NamedSymbol,
} from "src/types";

export type AstModelSourceData = {
	language: AstLanguage;
	classes: AstClassNode[];
	functions: AstCallableNode[];
	parse_issues: AstParseIssue[];
	import_issues: AstImportIssue[];
};

export type AstModelAttributeAccessData = {
	attribute_accesses: LineDepth[];
};

export type AstModelReferenceData = {
	symbol_references: NamedLine[];
	literal_references: AstLiteralReference[];
	literal_constants: AstLiteralConstant[];
	call_references: AstCallableReference[];
	type_members: AstTypeMembers;
	named_symbols: NamedSymbol[];
	type_declarations: NamedLine[];
	reference_aliases: AstReferenceAlias[];
};

export type AstModelEmptySourceFields = {
	source: AstModelSourceData;
	references: AstModelAttributeAccessData;
};

export type AstModelEmptyReferenceFields = {
	references: AstModelReferenceData;
};
