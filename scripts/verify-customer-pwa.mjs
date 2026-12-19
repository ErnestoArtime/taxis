import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";

const root = process.argv[2];
assert.ok(root, "Indica la raíz del paquete extraído");
const relative = (url) => {
  assert.match(url, /^\/(?!\/)[\w./-]+$/);
  assert.ok(!url.split("/").includes(".."));
  return resolve(root, "." + url);
};
const read = (url) => readFile(relative(url), "utf8");
const index = await read("/index.html");
assert.match(index, /<base\b[^>]*href=["']\/["']/i);
assert.match(index, /href=["']\/?manifest\.webmanifest["']/);
const manifest = JSON.parse(await read("/manifest.webmanifest"));
assert.equal(manifest.id, "/");
assert.equal(manifest.start_url, "/");
assert.equal(manifest.scope, "/");
assert.ok(manifest.icons.some((icon) => icon.sizes === "192x192"));
assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512" && icon.purpose === "maskable"));
for (const icon of manifest.icons) {
  assert.ok((await stat(relative(icon.src))).size > 0, icon.src);
}

const offline = await read("/offline.html");
assert.notEqual(offline, index, "La página sin conexión no debe ser el fallback de la SPA");
assert.match(offline, /sin conexi[oó]n/i);
const handlers = new Map();
const cache = new Map();
runInNewContext(await read("/service-worker.js"), {
  self: { addEventListener: (name, fn) => handlers.set(name, fn), skipWaiting() {} },
  caches: {
    open: async () => ({
      addAll: async (paths) => {
        for (const path of paths) cache.set(path, await read(path));
      },
    }),
    match: async (path) => cache.get(path),
  },
  fetch: async () => { throw Error("offline"); },
});
let installed;
handlers.get("install")({ waitUntil: (value) => { installed = value; } });
assert.ok(installed);
await installed;
let navigation;
handlers.get("fetch")({
  request: { mode: "navigate" },
  respondWith: (value) => { navigation = value; },
});
assert.equal(await navigation, offline);
let apiHandled = false;
handlers.get("fetch")({ request: { mode: "cors" }, respondWith: () => { apiHandled = true; } });
assert.equal(apiHandled, false);
