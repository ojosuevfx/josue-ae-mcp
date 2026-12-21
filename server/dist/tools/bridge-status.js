import { defineTool, jsonResult } from "./define-tool.js";
import { errorResult } from "../errors.js";
export const bridgeStatusTool = defineTool({
    name: "ae_bridge_status",
    title: "Bridge status",
    description: "Estado da ponte com o After Effects (Josué AE Bridge): conectada, ocupada com o quê e há quanto tempo, fila, último erro. " +
        "Não toca no projeto e responde mesmo com o After travado. Use quando um comando falhar ou demorar.",
    group: "inspect",
    category: "project",
    blockedInReadOnly: false,
    effect: "read",
    inputShape: {},
    handler: async (_args, transport) => {
        const h = await transport.health(3000);
        if (!h)
            return errorResult("TRANSPORT", "A ponte não está respondendo: o After está fechado ou a extensão Josué AE Bridge não iniciou.");
        let ping = null;
        if (!h.busy) {
            try { ping = await transport.request("GET", "/ping", undefined, 7000); } catch (e) { ping = { ok: false, error: String(e) }; }
        }
        return jsonResult({ bridge: h, aePing: ping });
    },
});
