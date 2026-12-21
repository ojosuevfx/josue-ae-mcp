// Josué AE Bridge — executor loaded ONCE into After Effects by the CEP panel.
//
// Instead of launching a new script per call (osascript/DoScript, which AE
// refuses while any other script runs), the always-on panel calls
// __JAE_run(requestPath) through CSInterface.evalScript. The request is a JSON
// file { id, label, code, payload, undoGroup, suppressDialogs }; the return
// value is the JSON response string { id, ok, phase, result, error, stack, logs }.
//
// Execution semantics (undo group, dialog suppression, `new Function(app, log,
// payload)`) are kept from the MIT-licensed mcp-aftereffects dispatcher.jsx.

#include "json2.jsx"
#include "helpers.jsx"
#include "export.jsx"
#include "import.jsx"

(function () {
    function describeError(e) {
        try {
            if (e === null || e === undefined) return "unknown error";
            if (typeof e === "string") return e;
            var msg = (e.message === undefined || e.message === null) ? "" : String(e.message);
            if (msg.length === 0) msg = "error";
            if (e.line !== undefined && e.line !== null) msg += " (line " + String(e.line) + ")";
            return msg;
        } catch (eFmt) { return "unformattable error"; }
    }
    function errStack(e) {
        try { return (e && e.stack) ? String(e.stack) : null; } catch (eSt) { return null; }
    }
    function asciiSafe(s) {
        var t = String(s), out = "";
        for (var i = 0; i < t.length; i++) {
            var c = t.charAt(i), code = t.charCodeAt(i);
            out += (code >= 0x20 && code < 0x7f && c !== "\"" && c !== "\\") ? c : " ";
        }
        return out;
    }

    $.global.__JAE_VERSION = "1.0.0";

    $.global.__JAE_ping = function () {
        try {
            return JSON.stringify({ ok: true, aeVersion: app.version, project: app.project && app.project.file ? app.project.file.fsName : null });
        } catch (e) {
            return "{\"ok\":false,\"error\":\"" + asciiSafe(describeError(e)) + "\"}";
        }
    };

    $.global.__JAE_run = function (requestPath) {
        var response = { id: null, ok: false, phase: "dispatch", result: null, error: null, stack: null, logs: [] };
        function out() {
            try { return JSON.stringify(response); }
            catch (eSer) {
                return "{\"id\":\"" + asciiSafe(response.id) + "\",\"ok\":false,\"phase\":\"" + (response.phase === "execute" ? "execute" : "dispatch") +
                    "\",\"result\":null,\"error\":\"" + asciiSafe("could not serialize response: " + describeError(eSer)) + "\",\"stack\":null,\"logs\":[]}";
            }
        }

        var request;
        try {
            var f = new File(requestPath);
            f.encoding = "UTF-8";
            if (!f.open("r")) { response.error = "cannot open request: " + f.error; return out(); }
            var raw = f.read();
            f.close();
            try { f.remove(); } catch (eRm) { /* ignore */ }
            request = JSON.parse(raw);
        } catch (eReq) {
            response.error = "failed to read request: " + describeError(eReq);
            response.stack = errStack(eReq);
            return out();
        }
        if (!request || typeof request.code !== "string") {
            response.error = "request missing `code` field";
            return out();
        }
        response.id = request.id || null;

        var undoLabel = "Josué AE MCP: " + (request.label || "action");
        var wantUndoGroup = (request.undoGroup !== false);
        var wantSuppress = (typeof request.suppressDialogs === "boolean") ? request.suppressDialogs : wantUndoGroup;
        var undoOpen = false, dialogsSuppressed = false;
        response.phase = "execute";
        try {
            if (wantSuppress) {
                try { app.beginSuppressDialogs(); dialogsSuppressed = true; } catch (eSup) { /* unavailable */ }
            }
            if (wantUndoGroup) { app.beginUndoGroup(undoLabel); undoOpen = true; }
            var logs = response.logs;
            var fn = new Function("app", "log", "payload", request.code);
            var result = fn(app, function (msg) { logs.push(String(msg)); },
                (typeof request.payload === "undefined") ? null : request.payload);
            response.result = (typeof result === "undefined") ? null : result;
            response.ok = true;
        } catch (eExec) {
            response.ok = false;
            response.error = describeError(eExec);
            response.stack = errStack(eExec);
        } finally {
            if (undoOpen) { try { app.endUndoGroup(); } catch (eEnd) { /* ignore */ } }
            if (dialogsSuppressed) { try { app.endSuppressDialogs(false); } catch (eEs) { /* ignore */ } }
        }
        return out();
    };
})();
