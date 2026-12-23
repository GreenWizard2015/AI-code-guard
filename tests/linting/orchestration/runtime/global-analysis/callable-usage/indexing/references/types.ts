/** Responsibilities: _owner reference state_, _reference line access_. **/
export class CallableOwnerReferenceState {
	private readonly _owner_found: boolean;
	private readonly _reference_count: number;
	private readonly _first_reference_line: number;
	private readonly _second_reference_line: number;
	private readonly _third_reference_line: number;

	/** Responsibilities: _owner reference state initialization_. **/
	public constructor(
		owner_found: boolean,
		reference_count: number,
		first_reference_line: number,
		second_reference_line: number,
		third_reference_line: number,
	) {
		this._owner_found = owner_found;
		this._reference_count = reference_count;
		this._first_reference_line = first_reference_line;
		this._second_reference_line = second_reference_line;
		this._third_reference_line = third_reference_line;
	}

	/** Responsibilities: _owner presence_. **/
	public owner_found(): boolean {
		return this._owner_found;
	}

	/** Responsibilities: _reference count_. **/
	public reference_count(): number {
		return this._reference_count;
	}

	/** Responsibilities: _first reference line_. **/
	public first_reference_line(): number {
		return this._first_reference_line;
	}

	/** Responsibilities: _second reference line_. **/
	public second_reference_line(): number {
		return this._second_reference_line;
	}

	/** Responsibilities: _third reference line_. **/
	public third_reference_line(): number {
		return this._third_reference_line;
	}
}
