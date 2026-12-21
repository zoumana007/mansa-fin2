import { getDefaultConfig } from "expo/metro-config.js";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const config = getDefaultConfig(dirname(fileURLToPath(import.meta.url)));
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
config.watchFolders = [...new Set([...config.watchFolders, root])];
config.resolver.blockList = [...config.resolver.blockList, /[/\\]\.kilo[/\\]/, /[/\\]\.git[/\\]/];

export default config;
