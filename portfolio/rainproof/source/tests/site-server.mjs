/** Serves the website from the repository for the tests of the page, on the computer only.
 *
 *     node tests/site-server.mjs
 *
 * While a file of the page is not there yet, a stand-in takes its place: a bare page like the website's, a core for the
 * proof file, and an engine that passes every question on to the original program. The last is also used when the
 * variable RAINPROOF_STANDIN is set. */
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { missing, startOriginal } from "./original.mjs";

export const site = fileURLToPath(new URL("../../../../", import.meta.url));
const page = join(site, "portfolio/rainproof");
const source = join(page, "source");

/** The built engine answers every question of the page, so it can be tested itself. */
export const realEngine =
  !process.env.RAINPROOF_STANDIN &&
  existsSync(join(page, "engine.js")) &&
  existsSync(join(source, "engine/answer.ts")) &&
  /\bproof\b/.test(readFileSync(join(source, "engine/answer.ts"), "utf8"));
/** Why the page cannot be tested here, or `false`. */
export const noEngine = realEngine ? false : missing;

const kinds = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".lean": "text/plain; charset=utf-8",
};

const pages = { "index.html": "en-GB", "index.pt.html": "pt-PT", "index.fr.html": "fr-FR", "index.es.html": "es-ES", "index.it.html": "it-IT", "index.de.html": "de-DE", "index.he.html": "he-IL", "index.ar.html": "ar", "index.zh.html": "zh-CN", "index.ja.html": "ja-JP" };

/** A page like the one of a project of the website. */
export const barePage = (lang) => `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Rainproof</title>
<link rel="icon" href="../../assets/images/favicon.png" type="image/png">
<script>document.documentElement.dataset.theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";</script>
<link rel="stylesheet" href="../../assets/css/style.css">
${existsSync(join(site, "assets/css/project.css")) ? '<link rel="stylesheet" href="../../assets/css/project.css">' : ""}
<link rel="stylesheet" href="app.css">
</head>
<body>
<div class="page-wrapper" style="max-width:min(1240px,100%);margin-inline:auto">
<header class="site-header"><nav class="site-nav" aria-label="Site"><a class="nav-brand" href="../../">José Manuel Rodríguez Caballero</a></nav></header>
<main class="content-container" id="main-content" style="max-width:100%">
<article class="profile-card project-page"><h1>Rainproof</h1><div id="rainproof"></div></article>
</main>
</div>
<script src="app.js" defer></script>
</body>
</html>
`;

const standIn = `(() => {
  if (typeof document === "undefined") {
    addEventListener("message", async ({ data: { id, question, body } }) => {
      const response = await fetch("/__original/" + question, { method: "POST", body });
      postMessage({ id, result: await response.json() });
    });
  } else {
    window.rainproofEngine = { answer(question, body) {
      const asking = new XMLHttpRequest();
      asking.open("POST", "/__original/" + question, false);
      asking.send(body);
      return JSON.parse(asking.responseText);
    } };
  }
})();
`;

async function answer(original, question, body) {
  if (question === "complete") {
    const { ok } = await original.ask("check", body);
    return { ok: true, answer: { complete: ok } };
  }
  const result = await original.ask(question, body);
  // The page's own engine puts the plan into the last line of the file.
  if (question === "proof" && result.ok && result.answer.file !== null) {
    result.answer.file += `-- rainproof-plan ${Buffer.from(body).toString("base64")}\n`;
  }
  return result;
}

export async function start() {
  const original = !realEngine && !missing ? await startOriginal() : null;
  const server = createServer(async (request, response) => {
    const send = (status, kind, body) => {
      response.writeHead(status, { "Content-Type": kind, "Cache-Control": "no-store" });
      response.end(body);
    };
    try {
      let path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
      if (original && path.startsWith("/__original/")) {
        const parts = [];
        for await (const part of request) parts.push(part);
        const result = await answer(original, path.slice("/__original/".length), Buffer.concat(parts).toString("utf8"));
        return send(200, kinds[".json"], JSON.stringify(result));
      }
      if (path.endsWith("/")) path += "index.html";
      const file = join(site, normalize(path));
      const [, name] = /^\/portfolio\/rainproof\/(.*)$/.exec(path) ?? [];
      if (name === "engine.js" && original) return send(200, kinds[".js"], standIn);
      if (file.startsWith(site) && existsSync(file) && statSync(file).isFile()) {
        return send(200, kinds[extname(file)] ?? "application/octet-stream", readFileSync(file));
      }
      if (name in pages) return send(200, kinds[".html"], barePage(pages[name]));
      if (name === "lean/core.js") return send(200, kinds[".js"], 'window.rainproofCore = "-- a stand-in for the core\\n";\n');
      send(404, "text/plain", "not found");
    } catch (error) {
      console.error(error);
      send(500, "text/plain", String(error));
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  return {
    origin,
    url: `${origin}/portfolio/rainproof/`,
    stop: () => {
      server.closeAllConnections();
      server.close();
      original?.stop();
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log((await start()).url);
}
