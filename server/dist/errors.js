// Unified error envelope.
//
// Failures reach the model from four different layers — the Node transport,
// the dispatcher, the ExtendScript we generated, and the operation's own
// `{ ok: false }` return — and used to arrive in four different shapes. Every
// tool now reports failure as:
//
//   { ok: false, error: { code, message, retryable, ... } }
//
// so the model can branch on `code` instead of pattern-matching prose: retry
// (TIMEOUT), fix the arguments (INVALID_ARGS), pick another operation
// (UNKNOWN_OPERATION), or stop and tell the user (AE_NOT_FOUND, FORBIDDEN).
/**
 * Codes where retrying the identical call can plausibly succeed. Everything
 * else needs the model (or the user) to change something first.
 */
const RETRYABLE = new Set(["TIMEOUT", "TRANSPORT"]);
export function isRetryable(code) {
    return RETRYABLE.has(code);
}
export function errorEnvelope(code, message, extra = {}) {
    const error = {
        code,
        message,
        retryable: isRetryable(code),
    };
    if (extra.hint !== undefined)
        error.hint = extra.hint;
    if (extra.details !== undefined)
        error.details = extra.details;
    if (extra.stack !== undefined && extra.stack !== null)
        error.stack = extra.stack;
    if (extra.logs !== undefined && extra.logs.length > 0)
        error.logs = extra.logs;
    if (extra.durationMs !== undefined)
        error.durationMs = extra.durationMs;
    return { ok: false, error };
}
/** Build a complete MCP ToolResult for a failure. */
export function errorResult(code, message, extra = {}) {
    const envelope = errorEnvelope(code, message, extra);
    const lines = [`[${code}] ${message}`];
    if (envelope.error.hint)
        lines.push(`hint: ${envelope.error.hint}`);
    if (envelope.error.details)
        lines.push(JSON.stringify(envelope.error.details, null, 2));
    if (envelope.error.stack)
        lines.push(envelope.error.stack);
    return {
        content: [{ type: "text", text: lines.join("\n") }],
        structuredContent: envelope,
        isError: true,
    };
}
//# sourceMappingURL=errors.js.map