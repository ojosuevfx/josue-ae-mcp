# Upstream and provenance

This package is based on [kumo.productions/mcp-aftereffects](https://github.com/kumoproductions/mcp-aftereffects), version 0.2.0 at commit `11f6ca4`. Its MIT license and copyright notice remain in LICENSE. The upstream author's identity is retained as attribution, not a claim of authorship of FNF changes.

FNF changes add offline AE skill delivery, a bundled skill corpus, local setup diagnostics, installation support and validation. `skills/manifest.json` identifies the source repository, skill path and SHA-256 of every served document. Source instructions originate in the private FNF bridge project and are maintained under `skills/` in this repository (originally `fnf-creative-apps-skills`). They are not covered by the upstream runtime's MIT grant; no additional redistribution license is granted here.

Existing operation and transport documentation and historical release notes describe upstream behavior unless explicitly updated here.

## josue-ae-mcp changes

This repository replaces the script-launch transport with an always-on CEP panel (`panel/`) reached over local HTTP. It does **not** include the FNF skills corpus described above.
