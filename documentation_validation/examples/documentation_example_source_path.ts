/** Responsibilities: _example source path validation_, _CLI file recognition_. **/
export class DocumentationExampleSourcePath {
	private readonly _value: string;

	/** Responsibilities: _relative path validation_. **/
	private valid(): boolean {
		if (this._value.length === 0 || this._value.includes("\\")) {
			return false;
		}
		if (this._value.startsWith("/") || /^[A-Za-z]:\//u.test(this._value)) {
			return false;
		}
		return !this._value.split(/[\\/]/u).includes("..");
	}

	/** Responsibilities: _duplicate path normalization_. **/
	private normalized_path(): string {
		const trailing_separator = this._value.endsWith("/");
		const segments = this._value.split("/").filter((segment) => segment.length > 0 && segment !== ".");
		const normalized = segments.join("/");
		if (trailing_separator && normalized.length > 0) {
			return `${normalized}/`;
		}
		if (normalized.length > 0) {
			return normalized;
		}
		return trailing_separator ? "./" : ".";
	}

	/** Responsibilities: _source path initialization_. **/
	public constructor(value: string) {
		this._value = value;
	}

	/** Responsibilities: _CLI file recognition_. **/
	public cli_file(): boolean {
		const segments = this._value.split("/");
		const file_name = segments.at(-1);
		return file_name === "cli.ts" || file_name === "cli.py";
	}

	/** Responsibilities: _source path issue collection_. **/
	public append_issues(issues: string[], seen: Set<string>): void {
		const normalized_path = this.normalized_path();
		if (!this.valid()) {
			issues.push(`${this._value} must be a relative path inside the example project`);
			return;
		}
		if (seen.has(normalized_path)) {
			issues.push(`${this._value} is declared more than once in this Markdown block`);
			return;
		}
		seen.add(normalized_path);
	}
}
