export declare const PACKAGE_ROOT: string;
export declare const DISPATCHER_JSX: string;
export declare function defaultRuntimeRoot(homeDir?: string): string;
export declare const RUNTIME_ROOT: string;
export declare const DEFAULT_RUNTIME_DIR: string;
/**
 * Mode for the mailbox directory: owner only.
 *
 * The mailbox is the transport's trust boundary. `dispatcher.jsx` executes the
 * `code` string of any request it finds there, with no signature to check and
 * no access to the capability policy — so write access to this directory is
 * equivalent to arbitrary code execution inside After Effects. The default root
 * is already per-user on both supported platforms; this narrows our own
 * subdirectory the rest of the way on POSIX. Ignored on Windows, where the
 * inherited ACL on the user's home directory is what carries the property.
 */
export declare const RUNTIME_DIR_MODE = 448;
export declare const RUNTIME_DIR: string;
/** True when AE_MCP_RUNTIME_DIR moved the mailbox off the discoverable default. */
export declare const RUNTIME_DIR_IS_CUSTOM: boolean;
export declare const REQUEST_PREFIX = "request-";
export declare const RESPONSE_PREFIX = "response-";
export declare function requestPathFor(id: string): string;
export declare function responsePathFor(id: string): string;
/**
 * Age past which an orphaned request/response file is swept on startup. Long
 * enough that it can never race a legitimately slow call (the longest built-in
 * timeout is the 10-minute project import).
 */
export declare const STALE_RUNTIME_FILE_MS: number;
/**
 * Reject a caller-supplied output path that lands inside the mailbox.
 *
 * `ae_render_frame` and `ae_project_export_json` write wherever they are told,
 * and both survive read-only mode. Neither has any business writing into the
 * IPC directory: a file dropped there is at best mistaken for mail and swept,
 * at worst shaped into a request the dispatcher executes. This closes the one
 * write target that feeds back into the transport itself. Returns an error
 * message, or null when the path is fine.
 */
export declare function rejectedOutputPath(outPath: string): string | null;
/** Validate parents before creating children so another user cannot redirect the mailbox. */
export declare function prepareMailbox(dir: string): void;
/**
 * Say plainly that a custom mailbox is unverified on Windows.
 *
 * There the safety of the mailbox rests on the ACL of the directory it sits in,
 * which Node cannot read — so the mode checks above return null and print
 * nothing, which would otherwise read as "checked, and fine". The default under
 * the user's home directory is per-user; `AE_MCP_RUNTIME_DIR` is the case
 * nothing verifies, so it gets one line at startup.
 */
export declare function uncheckedMailboxAclWarning(platform?: NodeJS.Platform): string | null;
/**
 * Locate After Effects — AfterFX.exe on Windows, the .app bundle on macOS.
 * Honors AE_MCP_EXE (and the legacy AE_EXE name) first so the user can
 * override without editing source, then probes the default install paths for
 * AE 2026 → 2025 → 2024.
 */
export declare function resolveAfterFxPath(platform?: NodeJS.Platform): string;
/** Default per-call timeout (ms) for JSX execution before we give up polling. */
export declare const DEFAULT_TIMEOUT_MS = 60000;
/** Poll interval (ms) while waiting for our response file to appear. */
export declare const POLL_INTERVAL_MS = 80;
/** Lock file marking a dispatcher call in flight. Lives in the shared mailbox. */
export declare const BUSY_LOCK_PATH: string;
/**
 * Age past which a busy lock is considered orphaned. Its owner refreshes the
 * mtime every BUSY_LOCK_REFRESH_MS while alive, so this can be far shorter
 * than any legitimate call duration.
 */
export declare const BUSY_LOCK_STALE_MS = 90000;
/** How often the lock owner refreshes the lock's mtime while polling. */
export declare const BUSY_LOCK_REFRESH_MS = 15000;
/**
 * With the request still unconsumed this long after a launch, launch the
 * dispatcher again (linear backoff: xN for the Nth attempt).
 */
export declare const RELAUNCH_UNCONSUMED_AFTER_MS = 2500;
/** Total dispatcher launches per call, first attempt included. */
export declare const MAX_LAUNCH_ATTEMPTS = 3;
//# sourceMappingURL=config.d.ts.map