// Josué AE Bridge transport: talks to the always-on CEP panel inside After
// Effects over 127.0.0.1 HTTP instead of launching a script per call.
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import * as os from "node:os";
import * as path from "node:path";

const HOME = path.join(os.homedir(), ".josue-ae-bridge");
const DEFAULT_TIMEOUT_MS = 60_000;
/** How long to keep retrying while the panel is not up yet (AE launching). */
const CONNECT_GRACE_MS = 20_000;

function readText(file) {
    try { return readFileSync(file, "utf8").trim(); } catch { return ""; }
}
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function failure(errorCode, message, durationMs = 0) {
    return { ok: false, result: null, error: message, errorCode, stack: null, logs: [], durationMs };
}

const NOT_RUNNING =
    "A ponte do After (Josué AE Bridge) não está respondendo. Abra o After Effects: a ponte inicia sozinha. " +
    "Se o After já está aberto, abra Janela > Extensões > Josué AE Bridge e clique em Recarregar ponte.";

export class PanelHttpTransport {
    inflight = Promise.resolve();

    base() {
        const port = Number(readText(path.join(HOME, "port"))) || 47821;
        return `http://127.0.0.1:${port}`;
    }
    headers() {
        return { "content-type": "application/json", "x-jae-token": readText(path.join(HOME, "token")) };
    }

    async request(method, route, body, timeoutMs) {
        const res = await fetch(this.base() + route, {
            method,
            headers: this.headers(),
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: AbortSignal.timeout(timeoutMs),
        });
        const text = await res.text();
        let json;
        try { json = JSON.parse(text); } catch { throw new Error(`resposta inválida da ponte (${res.status}): ${text.slice(0, 200)}`); }
        if (res.status === 401) throw Object.assign(new Error("token da ponte não confere; reinicie o After"), { code: "AUTH" });
        return json;
    }

    async health(timeoutMs = 3000) {
        try { return await this.request("GET", "/health", undefined, timeoutMs); } catch { return null; }
    }

    async execute(req) {
        const prev = this.inflight;
        let release;
        this.inflight = new Promise((r) => { release = r; });
        try {
            await prev;
            return await this.executeOne(req);
        } catch (err) {
            return failure("TRANSPORT", `erro na ponte: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
            release();
        }
    }

    async executeOne(req) {
        const started = Date.now();
        const timeoutMs = req.timeoutMs ?? DEFAULT_TIMEOUT_MS;

        // Wait for the panel only while it is genuinely absent (AE still starting).
        let h = await this.health();
        while (!h && Date.now() - started < CONNECT_GRACE_MS) {
            await sleep(1000);
            h = await this.health();
        }
        if (!h) return failure("TRANSPORT", NOT_RUNNING, Date.now() - started);

        const id = randomUUID();
        let parsed;
        try {
            parsed = await this.request("POST", "/eval", {
                id,
                label: req.label ?? "action",
                code: req.code,
                payload: req.payload,
                undoGroup: req.undoGroup,
                suppressDialogs: req.suppressDialogs,
                timeoutMs,
            }, timeoutMs + 10_000);
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            if (err?.name === "TimeoutError")
                return failure("TIMEOUT", `sem resposta da ponte em ${timeoutMs} ms`, Date.now() - started);
            return failure("TRANSPORT", `${NOT_RUNNING} (${msg})`, Date.now() - started);
        }
        const durationMs = Date.now() - started;
        if (parsed.ok) {
            return { ok: true, result: parsed.result, error: null, errorCode: null, stack: null, logs: parsed.logs ?? [], durationMs };
        }
        if (parsed.errorCode === "TIMEOUT") return failure("TIMEOUT", parsed.error, durationMs);
        const dispatchFailure = parsed.phase === "dispatch";
        return {
            ok: false,
            result: null,
            error: dispatchFailure ? `erro na ponte: ${parsed.error}` : parsed.error,
            errorCode: dispatchFailure ? "DISPATCHER" : "JSX_THROW",
            stack: parsed.stack ?? null,
            logs: parsed.logs ?? [],
            durationMs,
        };
    }
}
