import { bridgeStatusTool } from "./bridge-status.js";
import { catalogTool } from "./catalog.js";
import { compInfoTool } from "./comp-info.js";
import { contextTool } from "./context.js";
import { doTool } from "./do.js";
import { layerInfoTool } from "./layer-info.js";
import { projectExportTool } from "./project-export.js";
import { projectImportTool } from "./project-import.js";
import { projectInfoTool } from "./project-info.js";
import { renderFrameTool } from "./render-frame.js";
import { saveProjectTool } from "./save-project.js";
import { versionInfoTool } from "./version-info.js";
/** Every MCP tool this server exposes, in registration order. */
export const ALL_TOOLS = [
    bridgeStatusTool,
    projectInfoTool,
    compInfoTool,
    layerInfoTool,
    renderFrameTool,
    saveProjectTool,
    projectExportTool,
    projectImportTool,
    versionInfoTool,
    catalogTool,
    doTool,
    contextTool,
];
//# sourceMappingURL=index.js.map