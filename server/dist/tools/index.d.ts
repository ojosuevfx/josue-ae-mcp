import type { z } from "zod";
import type { ToolEffect } from "../policy.js";
import type { AeTransport } from "../transport/AeTransport.js";
import type { ToolGroup } from "./define-tool.js";
import type { ToolResult } from "./types.js";
export type AnyTool = {
    name: string;
    title: string;
    description: string;
    group: ToolGroup;
    /** null for local metadata and dispatchers that check each operation. */
    category: string | null;
    blockedInReadOnly: boolean;
    effect: ToolEffect;
    inputShape: z.ZodRawShape;
    handler: (args: any, transport: AeTransport) => Promise<ToolResult>;
};
/** Every MCP tool this server exposes, in registration order. */
export declare const ALL_TOOLS: AnyTool[];
//# sourceMappingURL=index.d.ts.map