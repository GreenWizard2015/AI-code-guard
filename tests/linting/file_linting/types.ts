export type TypeScriptViolationSnapshot = {
	file: string;
	line: number;
	message: string;
	rule_id: string;
	scope_category: "file" | "folder" | "project";
};
