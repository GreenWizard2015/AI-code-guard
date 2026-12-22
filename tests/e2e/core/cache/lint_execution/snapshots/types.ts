/** Responsibilities: _process outcome kinds_. **/
type CliProcessOutcomeKind = "exit" | "signal" | "spawn-error";
/** Responsibilities: _process state lookup_. **/
type CliProcessOutcomeByKind = {
	readonly exit: { readonly kind: "exit"; readonly status: number };
	readonly signal: { readonly kind: "signal"; readonly signal: NodeJS.Signals };
	readonly "spawn-error": { readonly kind: "spawn-error"; readonly error: Error };
};

/** Responsibilities: _CLI process state variants_. **/
export type CliProcessOutcome = CliProcessOutcomeByKind[CliProcessOutcomeKind];

/** Responsibilities: _missing cache record outcome_. **/
export type CliCacheMissingRecordOutcome = { readonly kind: "missing" };

/** Responsibilities: _cache record kinds_. **/
type CliCacheRecordKind = "missing" | "present";
/** Responsibilities: _cache state lookup_. **/
type CliCacheRecordByKind = {
	readonly missing: CliCacheMissingRecordOutcome;
	readonly present: {
		readonly kind: "present";
		readonly result_text: string;
		readonly violation_count: number;
		readonly valid: boolean;
	};
};

/** Responsibilities: _CLI cache record state variants_. **/
export type CliCacheRecordOutcome = CliCacheRecordByKind[CliCacheRecordKind];

/** Responsibilities: _CLI cache command result_. **/
export type CliCacheCommandOutcome = {
	readonly process: CliProcessOutcome;
	readonly output: string;
	readonly cache: CliCacheRecordOutcome;
};

/** Responsibilities: _CLI command result_. **/
export type CliCommandOutcome = { readonly process: CliProcessOutcome; readonly output: string };
