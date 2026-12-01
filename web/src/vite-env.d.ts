/// <reference types="vite/client" />

// The self-hosted Geist fonts (@fontsource-variable/geist, geist-mono) ship their own type
// declarations, so their side-effect imports in main.tsx need nothing declared here.

/** The gateway package's version (root package.json), substituted by `define` in vite.config.ts. */
declare const __NEXUS_VERSION__: string;
