import type { MathAdapterProtocol } from "src/node_adapter_protocols";

/** Responsibilities: _numeric bounds_, _numeric rounding_, _random values_. **/
export class MathAdapter implements MathAdapterProtocol {
	/** Responsibilities: _floor rounding_. **/
	public floor(value: number): number {
		return Math.floor(value);
	}

	/** Responsibilities: _maximum value_. **/
	public max(...values: number[]): number {
		return Math.max(...values);
	}

	/** Responsibilities: _ceiling rounding_. **/
	public ceil(value: number): number {
		return Math.ceil(value);
	}

	/** Responsibilities: _random value_. **/
	public random(): number {
		return Math.random();
	}

	/** Responsibilities: _minimum value_. **/
	public min(...values: number[]): number {
		return Math.min(...values);
	}
}
