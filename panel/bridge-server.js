/* Josué AE Bridge — always-on HTTP bridge between the MCP server and After Effects.
 *
 * Runs in the invisible background extension (starts with AE). Listens on
 * 127.0.0.1:47821, requires the token in ~/.josue-ae-bridge/token, and runs
 * one job at a time through CSInterface.evalScript -> __JAE_run (bridge.jsx).
 *
 * Endpoints (all need header x-jae-token):
 *   GET  /health  -> bridge state, never touches AE (answers even if AE is stuck)
 *   GET  /ping    -> tiny round trip through AE (5 s timeout)
 *   POST /eval    -> { id, label, code, payload, undoGroup, suppressDialogs, timeoutMs }
 *   POST /reload  -> reload bridge.jsx into AE
 */
(function () {
  "use strict";
  var nodeRequire = (typeof require === "function") ? require : window.cep_node.require;
  var fs = nodeRequire("fs");
  var path = nodeRequire("path");
  var os = nodeRequire("os");
  var http = nodeRequire("http");
  var crypto = nodeRequire("crypto");

  var VERSION = "1.0.0";
  var PORT = 47821;
  var HOME = path.join(os.homedir(), ".josue-ae-bridge");
  var REQ_DIR = path.join(HOME, "req");
  var LOG = path.join(HOME, "bridge.log");
  var TOKEN_FILE = path.join(HOME, "token");

  var cs = new CSInterface();
  var EXT_DIR = cs.getSystemPath(SystemPath.EXTENSION);
  var JSX = path.join(EXT_DIR, "jsx", "bridge.jsx");

  // ---------- setup ----------
  fs.mkdirSync(REQ_DIR, { recursive: true, mode: 448 });
  try { fs.chmodSync(HOME, 448); } catch (e) { /* ignore */ }
  var TOKEN;
  try { TOKEN = fs.readFileSync(TOKEN_FILE, "utf8").trim(); } catch (e) { TOKEN = ""; }
  if (!TOKEN) {
    TOKEN = crypto.randomBytes(24).toString("hex");
    fs.writeFileSync(TOKEN_FILE, TOKEN, { mode: 384 });
  }
  // Leftover request files from a crashed session.
  try { fs.readdirSync(REQ_DIR).forEach(function (f) { try { fs.unlinkSync(path.join(REQ_DIR, f)); } catch (e) {} }); } catch (e) {}

  function log(msg) {
    try {
      try { if (fs.statSync(LOG).size > 1024 * 1024) fs.renameSync(LOG, LOG + ".1"); } catch (e) {}
      fs.appendFileSync(LOG, "[" + new Date().toISOString() + "] " + msg + "\n");
    } catch (e) { /* ignore */ }
  }

  // ---------- state ----------
  var state = {
    startedAt: Date.now(),
    bridgeLoaded: false,
    aeVersion: null,
    current: null,        // { id, label, startedAt }
    queue: [],            // pending jobs
    done: 0, failed: 0, timeouts: 0,
    lastError: null,
    lastOkAt: null
  };

  function evalScript(src) {
    return new Promise(function (resolve) { cs.evalScript(src, function (r) { resolve(r); }); });
  }

  function loadBridge() {
    return evalScript("(function(){try{$.evalFile(new File(" + JSON.stringify(JSX) + "));return (typeof __JAE_run==='function')?'loaded':'missing';}catch(e){return 'error: '+e.message+' line '+e.line;}})()")
      .then(function (r) {
        state.bridgeLoaded = (r === "loaded");
        if (!state.bridgeLoaded) { state.lastError = "bridge.jsx não carregou: " + r; log(state.lastError); }
        else log("bridge.jsx loaded");
        return state.bridgeLoaded;
      });
  }

  function aePing(timeoutMs) {
    return Promise.race([
      evalScript("(typeof __JAE_ping==='function')?__JAE_ping():'{\"ok\":false,\"error\":\"bridge not loaded\"}'").then(function (r) {
        try { return JSON.parse(r); } catch (e) { return { ok: false, error: "resposta inválida: " + r }; }
      }),
      new Promise(function (res) { setTimeout(function () { res({ ok: false, error: "After não respondeu em " + timeoutMs + " ms" + busyHint() }); }, timeoutMs); })
    ]);
  }

  function busyHint() {
    if (!state.current) return "";
    var s = Math.round((Date.now() - state.current.startedAt) / 1000);
    return " (ocupado com '" + state.current.label + "' há " + s + " s — pode haver uma janela do After esperando clique, um render ou outro script rodando)";
  }

  // ---------- job queue ----------
  function enqueue(req) {
    return new Promise(function (resolve) {
      var job = {
        req: req,
        resolve: resolve,
        answered: false,
        enqueuedAt: Date.now(),
        deadline: Date.now() + (req.timeoutMs || 60000)
      };
      job.timer = setTimeout(function () {
        if (job.answered) return;
        job.answered = true;
        state.timeouts++;
        var started = (state.current && state.current.id === req.id);
        resolve({
          id: req.id, ok: false, phase: "dispatch", errorCode: "TIMEOUT", result: null, stack: null, logs: [],
          error: started
            ? "O After não terminou '" + (req.label || "action") + "' em " + (req.timeoutMs || 60000) + " ms; ele ainda pode concluir. Confira o estado antes de repetir."
            : "Comando não chegou a rodar: o After está ocupado" + busyHint() + ". Nada foi alterado."
        });
        log("TIMEOUT " + req.label + (started ? " (running)" : " (never started)"));
      }, req.timeoutMs || 60000);
      state.queue.push(job);
      pump();
    });
  }

  var pumping = false;
  function pump() {
    if (pumping) return;
    var job;
    while ((job = state.queue.shift())) {
      if (!job.answered) break;   // timed out while waiting: never run it
    }
    if (!job) return;
    pumping = true;
    runJob(job).then(function () { pumping = false; pump(); }, function () { pumping = false; pump(); });
  }

  // troca, fora das strings, NaN / Infinity / -Infinity / undefined por null e escapa caracteres de controle dentro delas
  function limparJson(t) {
    var out = [], i = 0, n = t.length, inStr = false;
    while (i < n) {
      var c = t.charAt(i);
      if (inStr) {
        if (c === "\\") { out.push(c, t.charAt(i + 1)); i += 2; continue; }
        if (c === '"') inStr = false;
        var code = t.charCodeAt(i);
        if (code < 0x20) { out.push("\\u" + ("000" + code.toString(16)).slice(-4)); i++; continue; }
        if (code >= 0xd800 && code <= 0xdfff) {
          var nx = t.charCodeAt(i + 1);
          if (code <= 0xdbff && nx >= 0xdc00 && nx <= 0xdfff) { out.push(c, t.charAt(i + 1)); i += 2; continue; }
          out.push("\ufffd"); i++; continue;
        }
        out.push(c); i++; continue;
      }
      if (c === '"') { inStr = true; out.push(c); i++; continue; }
      var m = /^(-?Infinity|NaN|undefined)/.exec(t.substr(i, 10));
      if (m) { out.push("null"); i += m[0].length; continue; }
      out.push(c); i++;
    }
    return out.join("");
  }

  function runJob(job) {
    var req = job.req;
    state.current = { id: req.id, label: req.label || "action", startedAt: Date.now() };
    var file = path.join(REQ_DIR, "request-" + req.id + ".json");
    var body = JSON.stringify({
      id: req.id, label: req.label, code: req.code, payload: req.payload,
      undoGroup: req.undoGroup, suppressDialogs: req.suppressDialogs
    }).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    fs.writeFileSync(file, body, { encoding: "utf8", mode: 384 });

    var call = "__JAE_run(" + JSON.stringify(file) + ")";
    var attempt = function (retry) {
      return evalScript("(typeof __JAE_run==='function')?" + call + ":'__JAE_MISSING__'").then(function (r) {
        if ((r === "__JAE_MISSING__" || r === "EvalScript error.") && retry) {
          log("bridge missing or eval error, reloading (" + r + ")");
          return loadBridge().then(function () {
            if (!fs.existsSync(file)) fs.writeFileSync(file, body, { encoding: "utf8", mode: 384 });
            return attempt(false);
          });
        }
        return r;
      });
    };

    return attempt(true).then(function (raw) {
      try { fs.unlinkSync(file); } catch (e) {}
      var res;
      try { res = JSON.parse(raw); }
      catch (e) {
        // ExtendScript pode devolver NaN/Infinity soltos e caracteres que o JSON não aceita: tenta uma leitura tolerante
        var erro1 = String(e && e.message || e);
        try { res = JSON.parse(limparJson(String(raw))); log("resposta corrigida (" + erro1 + ") em " + (req.label || "action")); }
        catch (e2) {
          var dump = path.join(HOME, "resposta-invalida.json");
          try { fs.writeFileSync(dump, String(raw), { encoding: "utf8", mode: 384 }); } catch (e3) {}
          res = { id: req.id, ok: false, phase: "dispatch", result: null, error: "resposta inválida do After (" + erro1 + "; inteira em " + dump + "): " + String(raw).slice(0, 300), stack: null, logs: [] };
        }
      }
      if (res.ok) { state.done++; state.lastOkAt = Date.now(); } else { state.failed++; state.lastError = res.error; }
      state.current = null;
      if (!job.answered) { job.answered = true; clearTimeout(job.timer); job.resolve(res); }
      else log("late result for " + req.label + " (ok=" + res.ok + ")");
    });
  }

  // ---------- HTTP ----------
  function send(res, code, obj) {
    var s = JSON.stringify(obj);
    res.writeHead(code, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(s) });
    res.end(s);
  }

  function health() {
    return {
      ok: true, version: VERSION, aeVersion: state.aeVersion, bridgeLoaded: state.bridgeLoaded,
      uptimeS: Math.round((Date.now() - state.startedAt) / 1000),
      busy: !!state.current,
      current: state.current ? { label: state.current.label, forS: Math.round((Date.now() - state.current.startedAt) / 1000) } : null,
      queued: state.queue.filter(function (j) { return !j.answered; }).length,
      done: state.done, failed: state.failed, timeouts: state.timeouts,
      lastError: state.lastError, lastOkAt: state.lastOkAt
    };
  }

  var server = http.createServer(function (req, res) {
    if (req.headers["x-jae-token"] !== TOKEN) return send(res, 401, { ok: false, error: "token inválido" });
    var url = req.url.split("?")[0];
    if (req.method === "GET" && url === "/health") return send(res, 200, health());
    if (req.method === "GET" && url === "/ping") {
      return aePing(5000).then(function (r) { if (r.aeVersion) state.aeVersion = r.aeVersion; send(res, 200, r); });
    }
    if (req.method === "POST" && url === "/reload") {
      return loadBridge().then(function (ok) { send(res, 200, { ok: ok, error: ok ? null : state.lastError }); });
    }
    if (req.method === "POST" && url === "/eval") {
      var chunks = [];
      req.on("data", function (c) { chunks.push(c); });
      req.on("end", function () {
        var r;
        try { r = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch (e) { return send(res, 400, { ok: false, error: "JSON inválido" }); }
        if (!r || typeof r.code !== "string") return send(res, 400, { ok: false, error: "falta `code`" });
        if (!r.id) r.id = crypto.randomUUID();
        enqueue(r).then(function (out) { send(res, 200, out); });
      });
      return;
    }
    send(res, 404, { ok: false, error: "rota desconhecida" });
  });
  server.keepAliveTimeout = 65000;
  server.requestTimeout = 0;   // long renders: the job timer answers, not the socket
  server.headersTimeout = 70000;

  function listen() {
    server.listen(PORT, "127.0.0.1");
  }
  server.on("listening", function () { log("listening on 127.0.0.1:" + PORT + " (v" + VERSION + ")"); });
  server.on("error", function (e) {
    log("server error: " + e.message + " — retrying in 3 s");
    setTimeout(function () { try { server.close(); } catch (x) {} listen(); }, 3000);
  });

  // Write the port so clients can find us; start.
  fs.writeFileSync(path.join(HOME, "port"), String(PORT));
  loadBridge().then(function () { return aePing(10000); }).then(function (r) {
    if (r.aeVersion) state.aeVersion = r.aeVersion;
    log("AE " + (r.aeVersion || "?") + " ready");
  });
  listen();
})();
