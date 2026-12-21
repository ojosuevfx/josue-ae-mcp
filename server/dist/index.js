#!/usr/bin/env node
import { createRequire } from "node:module";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { errorResult } from "./errors.js";
import { denyTool, policySummary, readOnlyMode } from "./policy.js";
import { PanelHttpTransport } from "./transport/PanelHttpTransport.js";
// Load all operations into the registry (must run before catalog/do handle calls).
import "./operations/index.js";
import { ALL_TOOLS } from "./tools/index.js";
// Read the real package version at runtime so the server never self-reports a
// stale literal. dist/index.js sits one level below package.json in both the
// repo and the published tarball.
const require = createRequire(import.meta.url);
const { version } = require("../package.json");
const transport = new PanelHttpTransport();
const server = new McpServer({
    name: "josue-after-effects",
    title: "Josué After Effects",
    version,
}, {
    instructions: "Controla o Adobe After Effects por uma ponte sempre conectada (extensão Josué AE Bridge, que inicia com o After). Descubra operações com ae_catalog, inspecione antes de mudar (ae_context, ae_project_info, ae_comp_info, ae_layer_info), execute com ae_do e confira com ae_render_frame. Se algo falhar ou demorar, chame ae_bridge_status: ele diz se o After está ocupado e com o quê. Um TIMEOUT de comando que já começou pode ter sido aplicado: confira o estado antes de repetir. Lotes (batch) não são transacionais.",
});
/**
 * MCP behaviour hints, derived from each tool's declared `effect` rather than
 * from a name list that has to be kept in sync by hand. `ae_do` declares
 * itself destructive: its real effect depends on the operation it dispatches,
 * and clients that see no annotation at all tend to treat a tool as safe.
 */
function annotationsFor(tool) {
    switch (tool.effect) {
        case "read":
            return { readOnlyHint: true };
        case "destructive":
            return { destructiveHint: true };
        case "write":
            return { destructiveHint: false };
    }
}
function register(tool) {
    server.registerTool(tool.name, {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputShape,
        annotations: annotationsFor(tool),
    }, async (args) => {
        try {
            return await tool.handler(args, transport);
        }
        catch (err) {
            // A handler throwing is a bug in this server, not a modelling error —
            // report it under its own code so it is never mistaken for a
            // retryable AE hiccup.
            return errorResult("TRANSPORT", err instanceof Error ? err.message : String(err), {
                details: { tool: tool.name },
                stack: err instanceof Error ? (err.stack ?? null) : null,
            });
        }
    });
}
const skipped = [];
for (const tool of ALL_TOOLS) {
    const denial = denyTool(tool);
    if (denial) {
        skipped.push(tool.name);
        continue;
    }
    register(tool);
}
async function main() {
    console.error(`[josue-ae-mcp] policy: ${policySummary()}`);
    console.error("[josue-ae-mcp] transport: Josué AE Bridge (127.0.0.1)");
    if (readOnlyMode()) {
        console.error(`[josue-ae-mcp] read-only mode — ${skipped.length > 0 ? `tools withheld: ${skipped.join(", ")}; ` : ""}` +
            "ae_do accepts only operations that cannot modify the project.");
    }
    else {
        console.error("[josue-ae-mcp] WRITE ACCESS IS ON — tools can create, mutate and delete project content. " +
            "Set AE_MCP_READONLY=1 for inspection-only sessions.");
    }
    const stdio = new StdioServerTransport();
    await server.connect(stdio);
}
main().catch((err) => {
    process.stderr.write(`josue-ae-mcp fatal: ${err && err.stack ? err.stack : String(err)}\n`);
    process.exit(1);
});
//# sourceMappingURL=index.js.map