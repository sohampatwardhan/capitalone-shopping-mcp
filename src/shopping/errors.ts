/**
 * Errors from the catalog client and from local argument checks.
 */

/**
 * Stable reason for a {@link ShoppingError}.
 *
 * - `not_found` means the store or directory page does not exist.
 * - `rate_limited` means the origin returned HTTP 429 after retries.
 * - `upstream` means a network failure, an unexpected status, or a body we could not decode.
 * - `invalid` means the caller's arguments failed a local check, or a URL was outside the public catalog.
 */
export type ShoppingErrorCode = "not_found" | "rate_limited" | "upstream" | "invalid";

/**
 * Failure from the shopping client or from a tool argument check.
 *
 * @remarks
 * Tool handlers turn this into an MCP tool error. The `retryable` flag tells
 * the client whether another attempt is appropriate. Refusals and not-found
 * responses are not retried.
 */
export class ShoppingError extends Error {
  /**
   * Machine-readable reason.
   */
  readonly code: ShoppingErrorCode;

  /**
   * HTTP status from the origin when the failure came from a response.
   */
  readonly status?: number;

  /**
   * Whether the client may try the same catalog document again.
   */
  readonly retryable: boolean;

  /**
   * @param message - Text safe to show to an MCP client. It must not include a reward token.
   * @param code - Reason code.
   * @param status - HTTP status from the origin, when there was one.
   * @param retryable - Whether a later attempt might succeed. Defaults to false.
   */
  constructor(message: string, code: ShoppingErrorCode, status?: number, retryable = false) {
    super(message);
    this.name = "ShoppingError";
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}

/**
 * Failure while decoding a turbo-stream body.
 *
 * @remarks
 * A decode failure is an upstream problem. The catalog client wraps it in
 * {@link ShoppingError} so tool handlers only have one error type to catch.
 */
export class TurboStreamError extends Error {
  /**
   * @param message - What was wrong with the body. The message must not echo a token.
   */
  constructor(message: string) {
    super(message);
    this.name = "TurboStreamError";
  }
}
