/**
 * Decoder for React Router single-fetch bodies.
 *
 * Those responses are turbo-stream v2: one JSON array, then optional deferred
 * lines. Object keys that start with `_` are indexes of the property name, and
 * the numbers stored in objects and arrays are indexes of the property value.
 * The layout matches `packages/react-router/vendor/turbo-stream-v2`.
 */

import { TurboStreamError } from "./errors.js";

const HOLE = -1;
const NAN_SENTINEL = -2;
const NEGATIVE_INFINITY = -3;
const NEGATIVE_ZERO = -4;
const NULL_SENTINEL = -5;
const POSITIVE_INFINITY = -6;
const UNDEFINED = -7;

/**
 * A promise created while decoding a `P` tag, resolved by a later line.
 */
interface Deferred {
  /**
   * Resolves the promise with a decoded value.
   */
  resolve: (value: unknown) => void;

  /**
   * Rejects the promise with a decoded value.
   */
  reject: (reason: unknown) => void;

  /**
   * Promise returned to the caller.
   */
  promise: Promise<unknown>;
}

/**
 * Decode state shared by the first line and any deferred lines.
 */
class TurboDecoder {
  /**
   * Flat values, in stream order. Deferred lines append to this list.
   */
  private readonly values: unknown[] = [];

  /**
   * Values already turned into objects, keyed by flat-array index.
   */
  private readonly hydrated: unknown[] = [];

  /**
   * Indexes whose hydration has started. This is separate from {@link hydrated}
   * so a stored `0`, `false`, or `""` is not decoded twice as if it were missing.
   */
  private readonly seen: boolean[] = [];

  /**
   * Promises waiting for a `P` or `E` line, keyed by the id in that line.
   */
  private readonly deferred = new Map<number, Deferred>();

  /**
   * Decodes one JSON value from the stream.
   *
   * A number is a sentinel or an index into the values already buffered.
   * An array is appended, and the first new index is the root of that chunk.
   *
   * @param parsed - `JSON.parse` of one line.
   * @returns The hydrated value.
   * @throws {@link TurboStreamError} when the line is not a non-empty array or a sentinel number.
   */
  decodeLine(parsed: unknown): unknown {
    if (typeof parsed === "number") return this.hydrate(parsed);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new TurboStreamError("Turbo-stream line was not a JSON array.");
    }
    const start = this.values.length;
    for (const value of parsed) this.values.push(value);
    return this.hydrate(start);
  }

  /**
   * Resolves or rejects a promise created by a `P` tag.
   *
   * @param id - Deferred id from the line prefix.
   * @param value - Decoded payload.
   * @param reject - When true, the promise is rejected instead of resolved.
   * @throws {@link TurboStreamError} when no promise was registered under `id`.
   */
  settle(id: number, value: unknown, reject: boolean): void {
    const deferred = this.deferred.get(id);
    if (!deferred) {
      throw new TurboStreamError("Turbo-stream deferred line did not match a promise.");
    }
    if (reject) deferred.reject(value);
    else deferred.resolve(value);
  }

  /**
   * Hydrates one index, reusing the object when the index was seen before.
   *
   * @param index - Sentinel or index into {@link values}.
   * @returns The JavaScript value.
   * @throws {@link TurboStreamError} when the index is not in the buffer or a type tag is unknown.
   */
  private hydrate(index: number): unknown {
    switch (index) {
      case UNDEFINED:
        return undefined;
      case NULL_SENTINEL:
        return null;
      case NAN_SENTINEL:
        return Number.NaN;
      case POSITIVE_INFINITY:
        return Number.POSITIVE_INFINITY;
      case NEGATIVE_INFINITY:
        return Number.NEGATIVE_INFINITY;
      case NEGATIVE_ZERO:
        return -0;
      default:
        break;
    }
    if (!Number.isInteger(index) || index < 0 || index >= this.values.length) {
      throw new TurboStreamError("Turbo-stream reference was outside the payload.");
    }
    if (this.seen[index]) return this.hydrated[index];
    const value = this.values[index];
    if (value === null || typeof value !== "object") {
      this.seen[index] = true;
      this.hydrated[index] = value;
      return value;
    }
    if (Array.isArray(value)) return this.hydrateArray(index, value);
    return this.hydrateObject(index, value as Record<string, unknown>);
  }

  /**
   * Hydrates an array, or a typed turbo-stream value when the first element is a string tag.
   *
   * @param index - Index of this array in {@link values}.
   * @param value - The raw array.
   * @returns The hydrated array or typed value.
   * @throws {@link TurboStreamError} when the tag is not one this decoder knows.
   */
  private hydrateArray(index: number, value: unknown[]): unknown {
    if (typeof value[0] === "string") return this.hydrateTyped(index, value);
    const array: unknown[] = [];
    this.seen[index] = true;
    this.hydrated[index] = array;
    for (let slot = 0; slot < value.length; slot += 1) {
      const reference = value[slot];
      if (typeof reference !== "number") {
        throw new TurboStreamError("Turbo-stream array element was not an index.");
      }
      if (reference === HOLE) continue;
      array[slot] = this.hydrate(reference);
    }
    return array;
  }

  /**
   * Hydrates a plain object. Keys are decoded from `_N` indexes so repeated names share one slot.
   *
   * @param index - Index of this object in {@link values}.
   * @param value - Raw object whose keys are `_` plus an index.
   * @returns The hydrated object. Property order follows the encoded key order.
   * @throws {@link TurboStreamError} when a key is not an index reference.
   */
  private hydrateObject(index: number, value: Record<string, unknown>): Record<string, unknown> {
    const object: Record<string, unknown> = {};
    this.seen[index] = true;
    this.hydrated[index] = object;
    for (const key of Object.keys(value)) {
      if (!/^_-?\d+$/.test(key)) {
        throw new TurboStreamError("Turbo-stream object key was not an index.");
      }
      const name = this.hydrate(Number(key.slice(1)));
      const reference = value[key];
      if (typeof reference !== "number") {
        throw new TurboStreamError("Turbo-stream object value was not an index.");
      }
      object[String(name)] = this.hydrate(reference);
    }
    return object;
  }

  /**
   * Hydrates a tagged array such as a Date, Set, or Promise.
   *
   * @param index - Index of the tagged array.
   * @param value - Raw tagged array. The tag is `value[0]`.
   * @returns The typed value.
   * @throws {@link TurboStreamError} when the tag is unknown or a nested reference is not a number.
   */
  private hydrateTyped(index: number, value: unknown[]): unknown {
    const tag = value[0];
    const second = value[1];
    const third = value[2];
    switch (tag) {
      case "D": {
        const date = second === "invalid" || typeof second !== "number" ? null : new Date(second);
        const resolved = date && !Number.isNaN(date.getTime()) ? date : null;
        this.remember(index, resolved);
        return resolved;
      }
      case "U": {
        const href = typeof second === "string" ? second : "";
        const url = new URL(href);
        this.remember(index, url);
        return url;
      }
      case "B": {
        const bigint = BigInt(typeof second === "string" || typeof second === "number" ? second : "0");
        this.remember(index, bigint);
        return bigint;
      }
      case "R": {
        const regexp = new RegExp(typeof second === "string" ? second : "", typeof third === "string" ? third : "");
        this.remember(index, regexp);
        return regexp;
      }
      case "Y": {
        const symbol = Symbol.for(typeof second === "string" ? second : "");
        this.remember(index, symbol);
        return symbol;
      }
      case "E": {
        const message = typeof second === "string" ? second : "";
        const name = typeof third === "string" ? third : "Error";
        const error = name === "TypeError" ? new TypeError(message) : new Error(message);
        error.name = name;
        this.remember(index, error);
        return error;
      }
      case "Z": {
        if (typeof second !== "number") {
          throw new TurboStreamError("Turbo-stream previous-resolved tag was missing an index.");
        }
        const previous = this.hydrate(second);
        this.remember(index, previous);
        return previous;
      }
      case "P": {
        if (typeof second !== "number") {
          throw new TurboStreamError("Turbo-stream promise tag was missing an id.");
        }
        const existing = this.deferred.get(second);
        if (existing) {
          this.remember(index, existing.promise);
          return existing.promise;
        }
        let resolve!: (resolved: unknown) => void;
        let reject!: (reason: unknown) => void;
        const promise = new Promise<unknown>((resolvePromise, rejectPromise) => {
          resolve = resolvePromise;
          reject = rejectPromise;
        });
        this.deferred.set(second, { resolve, reject, promise });
        this.remember(index, promise);
        return promise;
      }
      case "S": {
        const set = new Set<unknown>();
        this.remember(index, set);
        for (let slot = 1; slot < value.length; slot += 1) {
          const reference = value[slot];
          if (typeof reference !== "number") {
            throw new TurboStreamError("Turbo-stream set element was not an index.");
          }
          set.add(this.hydrate(reference));
        }
        return set;
      }
      case "M": {
        const map = new Map<unknown, unknown>();
        this.remember(index, map);
        for (let slot = 1; slot < value.length; slot += 2) {
          const keyRef = value[slot];
          const valueRef = value[slot + 1];
          if (typeof keyRef !== "number" || typeof valueRef !== "number") {
            throw new TurboStreamError("Turbo-stream map entry was not a pair of indexes.");
          }
          map.set(this.hydrate(keyRef), this.hydrate(valueRef));
        }
        return map;
      }
      case "N": {
        const object = Object.create(null) as Record<string, unknown>;
        this.remember(index, object);
        if (!second || typeof second !== "object" || Array.isArray(second)) return object;
        for (const key of Object.keys(second as Record<string, unknown>)) {
          if (!/^_-?\d+$/.test(key)) {
            throw new TurboStreamError("Turbo-stream null-object key was not an index.");
          }
          const reference = (second as Record<string, unknown>)[key];
          if (typeof reference !== "number") {
            throw new TurboStreamError("Turbo-stream null-object value was not an index.");
          }
          object[String(this.hydrate(Number(key.slice(1))))] = this.hydrate(reference);
        }
        return object;
      }
      default:
        throw new TurboStreamError("Turbo-stream type tag was not recognized.");
    }
  }

  /**
   * Records a hydrated value so later references reuse it.
   *
   * @param index - Flat-array index.
   * @param value - Value to reuse.
   */
  private remember(index: number, value: unknown): void {
    this.seen[index] = true;
    this.hydrated[index] = value;
  }
}

/**
 * Decodes a buffered single-fetch body.
 *
 * The first line is the root value. Following lines that start with `P` or `E`
 * settle promises from that root. The body is fully buffered, so settlement
 * happens before this function returns. A promise with no matching line stays pending.
 *
 * @param text - Response body. A trailing newline is ignored. Blank lines are ignored.
 * @returns The root value of the first line.
 * @throws {@link TurboStreamError} when the body is empty, a line is not JSON, or a reference does not resolve.
 *
 * @example
 *
 * ```ts
 * decodeTurboStream('[{"_1":2},"name","Ada"]');
 * // { name: "Ada" }
 * ```
 */
export function decodeTurboStream(text: string): unknown {
  const lines = text.split("\n").filter((line) => line.length > 0);
  const first = lines[0];
  if (!first) throw new TurboStreamError("Turbo-stream body was empty.");
  const decoder = new TurboDecoder();
  const root = decoder.decodeLine(parseLine(first));
  for (const line of lines.slice(1)) {
    const kind = line[0];
    const colon = line.indexOf(":");
    if ((kind !== "P" && kind !== "E") || colon < 2) {
      throw new TurboStreamError("Turbo-stream deferred line was not a promise or an error.");
    }
    const id = Number(line.slice(1, colon));
    if (!Number.isInteger(id)) {
      throw new TurboStreamError("Turbo-stream deferred id was not an integer.");
    }
    decoder.settle(id, decoder.decodeLine(parseLine(line.slice(colon + 1))), kind === "E");
  }
  return root;
}

/**
 * Parses one turbo-stream line as JSON.
 *
 * @param line - One line, without the trailing newline.
 * @returns The parsed JSON value.
 * @throws {@link TurboStreamError} when the line is not JSON.
 */
function parseLine(line: string): unknown {
  try {
    return JSON.parse(line) as unknown;
  } catch {
    throw new TurboStreamError("Turbo-stream line was not JSON.");
  }
}

/**
 * Encodes a JSON-compatible value as a single turbo-stream line.
 *
 * @param value - Plain data: objects, arrays, strings, numbers, booleans, null, or undefined.
 * Dates, maps, and other typed values are not encoded. Use a hand-built array in tests for those tags.
 * @returns One JSON array line. The root occupies index 0 unless `value` is a sentinel such as null.
 * @throws {@link TurboStreamError} when `value` contains a function, symbol, bigint, or other unsupported type.
 *
 * @remarks
 * Index assignment is preorder. The official encoder uses a different order.
 * Both are valid: the decoder follows indexes, not byte position. Identical
 * strings and numbers are stored once.
 */
export function encodeTurboStream(value: unknown): string {
  const slots: unknown[] = [];
  const objects = new Map<object, number>();
  const primitives = new Map<string, number>();

  const put = (input: unknown): number => {
    if (input === undefined) return UNDEFINED;
    if (input === null) return NULL_SENTINEL;
    if (typeof input === "number") {
      if (Number.isNaN(input)) return NAN_SENTINEL;
      if (input === Number.POSITIVE_INFINITY) return POSITIVE_INFINITY;
      if (input === Number.NEGATIVE_INFINITY) return NEGATIVE_INFINITY;
      if (Object.is(input, -0)) return NEGATIVE_ZERO;
      return intern(`n:${String(input)}`, input);
    }
    if (typeof input === "string") return intern(`s:${input}`, input);
    if (typeof input === "boolean") return intern(`b:${String(input)}`, input);
    if (typeof input !== "object") {
      throw new TurboStreamError("Turbo-stream encoder received a value that is not JSON data.");
    }
    const existing = objects.get(input);
    if (existing !== undefined) return existing;
    const index = slots.length;
    slots.push(null);
    objects.set(input, index);
    if (Array.isArray(input)) {
      const encoded: number[] = [];
      for (let slot = 0; slot < input.length; slot += 1) {
        encoded.push(Object.prototype.hasOwnProperty.call(input, slot) ? put(input[slot]) : HOLE);
      }
      slots[index] = encoded;
      return index;
    }
    const encoded: Record<string, number> = {};
    for (const key of Object.keys(input as Record<string, unknown>)) {
      encoded[`_${put(key)}`] = put((input as Record<string, unknown>)[key]);
    }
    slots[index] = encoded;
    return index;
  };

  const intern = (key: string, primitive: unknown): number => {
    const existing = primitives.get(key);
    if (existing !== undefined) return existing;
    const index = slots.length;
    slots.push(primitive);
    primitives.set(key, index);
    return index;
  };

  const root = put(value);
  if (root < 0) return String(root);
  return JSON.stringify(slots);
}
