// Tiny static server for a built site folder (serveFolder of browser.mjs): tries path, path.html, path/index.html;
// serves 404.html otherwise. Only files inside --root are served.
// Usage: node serve-static.mjs --root <out folder> --port <port> [--root-redirect /el]
import { readArguments, serveFolder } from "./browser.mjs";

const options = readArguments(process.argv.slice(2), "root port root-redirect");
if (!options.root || !options.port) { console.error("usage: --root <folder> --port <port> [--root-redirect /el]"); process.exit(2); }

try {
  const server = await serveFolder(options.root, { port: options.port, rootRedirect: options["root-redirect"] });
  console.log(`serving ${server.rootPath} on http://127.0.0.1:${options.port}`);
} catch (error) {
  console.error(`serve-static: ${error.code ?? error.message} on port ${options.port}`);
  process.exit(1);
}
