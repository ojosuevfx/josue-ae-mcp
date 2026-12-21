import { z } from "zod";
export declare const renderFrameTool: import("./define-tool.js").ToolSpec<{
    compNameOrId: z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>;
    time: z.ZodNumber;
    outPath: z.ZodString;
    useDisplayStartTime: z.ZodOptional<z.ZodBoolean>;
    colorManaged: z.ZodOptional<z.ZodEnum<{
        auto: "auto";
        off: "off";
    }>>;
}>;
//# sourceMappingURL=render-frame.d.ts.map