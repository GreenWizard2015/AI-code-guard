# `hidden-constructor-dependency`

The constructor hides a project dependency.
Description: Do not create a project-owned class with no arguments inside a constructor. Pass the project object through an explicit constructor dependency. Standard-library and third-party classes, including `Map` and `Set`, are outside this rule. The rule checks zero-argument syntax and does not infer whether constructor arguments are dependencies.

## Bad

```ts
// File: src/protocols.ts
export interface ClockContract {
	now(step: number): number;
	elapsed_since(previous: number, current: number): number;
	normalize(value: number): number;
	maximum(first: number, second: number): number;
}
// File: src/clock.ts
import type { ClockContract } from "src/protocols";
export class Clock implements ClockContract {
	private readonly _offset: number;
	public constructor(offset: number = 0) { this._offset = offset; }
	public now(step: number): number { return this._offset + step; }
	public elapsed_since(previous: number, current: number): number {
		if (current <= previous) { return 0; }
		return current - previous;
	}
	public normalize(value: number): number {
		if (value < 0) { return 0; }
		return value;
	}
	public maximum(first: number, second: number): number {
		if (first > second) { return first; }
		return second;
	}
	public minimum(first: number, second: number): number {
		if (first < second) { return first; }
		return second;
	}
}
// File: src/scheduler.ts
import { Clock } from "src/clock";
export class Scheduler {
	private readonly _clock: Clock;
	public constructor() { this._clock = new Clock(); } // <- error
	public schedule(amount: number): number { return this._clock.now(this._clock.normalize(amount)); }
	public run_batch(amounts: readonly number[]): number {
		let latest = 0;
		for (const amount of amounts) {
			const scheduled = this.schedule(amount);
			latest = this._clock.maximum(latest, scheduled);
		}
		return latest;
	}
	public within_window(candidate: number, lower: number, upper: number): boolean {
		const normalized = this._clock.normalize(candidate);
		const earliest = this._clock.minimum(lower, upper);
		const latest = this._clock.maximum(lower, upper);
		if (normalized < earliest) { return false; }
		return normalized <= latest;
	}
	public status(previous: number, current: number): string {
		return `${this._clock.elapsed_since(previous, current)}:${this.schedule(current)}`;
	}
	public report(delay: number): void {
		const scheduled = this.run_batch([delay]);
		const current_status = this.status(0, delay);
		const allowed = this.within_window(delay, 0, scheduled);
		console.log(`scheduled:${scheduled}:${current_status}:within=${allowed}`);
	}
}
// File: cli.ts
import { Scheduler } from "src/scheduler";
(() => {
	const scheduler = new Scheduler();
	scheduler.report(3);
})();
```

## Good

```ts
// File: src/protocols.ts
export interface ClockContract {
	now(step: number): number;
	elapsed_since(previous: number, current: number): number;
	normalize(value: number): number;
	maximum(first: number, second: number): number;
	minimum(first: number, second: number): number;
}
// File: src/clock.ts
import type { ClockContract } from "src/protocols";
export class Clock implements ClockContract {
	private readonly _offset: number;
	public constructor(offset: number = 0) { this._offset = offset; }
	public now(step: number): number { return this._offset + step; }
	public elapsed_since(previous: number, current: number): number {
		if (current <= previous) { return 0; }
		return current - previous;
	}
	public normalize(value: number): number {
		if (value < 0) { return 0; }
		return value;
	}
	public maximum(first: number, second: number): number {
		if (first > second) { return first; }
		return second;
	}
	public minimum(first: number, second: number): number {
		if (first < second) { return first; }
		return second;
	}
}
// File: src/scheduler.ts
import type { ClockContract } from "src/protocols";
export class Scheduler {
	private readonly _clock: ClockContract;
	public constructor(clock: ClockContract) { this._clock = clock; }
	public schedule(amount: number): number { return this._clock.now(this._clock.normalize(amount)); }
	public run_batch(amounts: readonly number[]): number {
		let latest = 0;
		for (const amount of amounts) {
			const scheduled = this.schedule(amount);
			latest = this._clock.maximum(latest, scheduled);
		}
		return latest;
	}
	public within_window(candidate: number, lower: number, upper: number): boolean {
		const normalized = this._clock.normalize(candidate);
		const earliest = this._clock.minimum(lower, upper);
		const latest = this._clock.maximum(lower, upper);
		if (normalized < earliest) { return false; }
		return normalized <= latest;
	}
	public status(previous: number, current: number): string {
		return `${this._clock.elapsed_since(previous, current)}:${this.schedule(current)}`;
	}
	public report(delay: number): void {
		const scheduled = this.run_batch([delay]);
		const current_status = this.status(0, delay);
		const allowed = this.within_window(delay, 0, scheduled);
		console.log(`scheduled:${scheduled}:${current_status}:within=${allowed}`);
	}
}
// File: cli.ts
import { Clock } from "src/clock";
import { Scheduler } from "src/scheduler";
(() => {
	const scheduler = new Scheduler(new Clock(5));
	scheduler.report(3);
})();
```
