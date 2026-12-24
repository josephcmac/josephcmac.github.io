/** Builds the scripts and the style sheet of the page from their sources.
 *
 *     node tools/build.mjs
 *
 * `../app.js` and `../app.css` come from `interface/main.tsx`, and `../engine.js` from `engine/engine.ts`. All are
 * classic scripts, so that the page also works when it is opened from the disk. `../THIRD-PARTY.txt` has the licence of
 * every package that is part of `app.js` or `app.css`. */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { build } from "vite";

const source = fileURLToPath(new URL("..", import.meta.url));
const page = join(source, "..");

/** The folders of the packages whose code ended up in what was built. */
const packages = new Set();
const note = {
  name: "note-packages",
  generateBundle(_, bundle) {
    const used = new Set(Object.values(bundle).flatMap((file) => file.moduleIds ?? []));
    // Style sheets are not among the modules of a chunk.
    for (const id of this.getModuleIds()) if (id.endsWith(".css")) used.add(id);
    for (const id of used) {
      const parts = id.split("?")[0].split(sep);
      const at = parts.lastIndexOf("node_modules");
      if (at < 0) continue;
      const length = parts[at + 1].startsWith("@") ? at + 3 : at + 2;
      packages.add(parts.slice(0, length).join(sep));
    }
  },
};

const script = (entry, file, more = {}) =>
  build({
    configFile: false,
    root: source,
    publicDir: false,
    // Vite warns that the folder of the page holds the sources. Nothing in it is emptied.
    logLevel: "error",
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    plugins: more.plugins ?? [],
    build: {
      outDir: page,
      emptyOutDir: false,
      target: "es2022",
      // These know light-dark(), which follows the color-scheme that the website sets for its theme.
      cssTarget: ["chrome123", "edge123", "firefox128", "safari17.5"],
      sourcemap: false,
      minify: true,
      reportCompressedSize: false,
      chunkSizeWarningLimit: 4000,
      lib: { entry: join(source, entry), formats: ["iife"], name: "rainproofScript", fileName: () => file, cssFileName: "app" },
      rolldownOptions: {
        onwarn(warning, warn) {
          // "use no memo" in React Flow is a hint for React's compiler, which has already run.
          if (warning.code !== "MODULE_LEVEL_DIRECTIVE") warn(warning);
        },
      },
    },
  });

function licences() {
  const entries = [...packages].map((folder) => {
    const about = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
    const files = readdirSync(folder).filter((name) => /^(licen[sc]e|copying|notice)/i.test(name));
    const author = typeof about.author === "string" ? about.author : about.author?.name;
    let words = files.map((name) => readFileSync(join(folder, name), "utf8").trim()).join("\n\n");
    // Meta publishes the compiler's runtime without the licence file that is in React's repository.
    if (!words && about.name === "react-compiler-runtime") {
      words = readFileSync(join(folder, "../react/LICENSE"), "utf8").trim();
    }
    if (!words) throw new Error(`${about.name} has no licence file (${about.license}, ${author})`);
    return { name: about.name, text: `${about.name} ${about.version} (${about.license})\n\n${words}` };
  });
  entries.sort((a, b) => a.name.localeCompare(b.name, "en"));
  const line = `\n\n${"-".repeat(78)}\n\n`;
  const head =
    "app.js and app.css hold code of these packages, under these licences. The rest of them is Rainproof's own, under " +
    "the Apache License 2.0.";
  writeFileSync(join(page, "THIRD-PARTY.txt"), `${[head, ...entries.map((e) => e.text)].join(line)}\n`);
  return entries.map((e) => e.name);
}

await script("interface/main.tsx", "app.js", { plugins: [react(), note] });
console.log(`app.js and app.css, with ${licences().join(", ")}`);
if (existsSync(join(source, "engine/engine.ts"))) {
  await script("engine/engine.ts", "engine.js");
  console.log("engine.js");
} else console.log("engine.js is left out: engine/engine.ts does not exist yet");
