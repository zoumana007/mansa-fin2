import { cpSync, mkdirSync } from "node:fs";

// tsc emits code only; mirror the same versioned asset that Nest copies for production.
const target = new URL("../.pilot-dist/src/financial-document/assets/", import.meta.url);
mkdirSync(target, { recursive: true });
cpSync(new URL("../src/financial-document/assets/", import.meta.url), target, { recursive: true });
