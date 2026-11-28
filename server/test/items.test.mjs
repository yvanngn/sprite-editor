import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../index.mjs";

// PNG 1×1 valide
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const PASSWORD = "secret-de-test";

async function start(opts = {}) {
  const dir = await mkdtemp(join(tmpdir(), "trotteur-"));
  let clock = 1_700_000_000_000;
  const server = createApp({ dataDir: dir, password: "password" in opts ? opts.password : PASSWORD, now: () => clock++ });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base,
    dir,
    close: async () => {
      await new Promise((r) => server.close(r));
      await rm(dir, { recursive: true, force: true });
    },
  };
}

const validBody = (over = {}) => ({
  name: "Cheval trot",
  sheet: PNG,
  state: {
    template: "cheval",
    anim: "trot",
    w: 1,
    h: 1,
    frames: 8,
    params: { foulee: 22 },
    joints: { garrot: [1, 1] },
    paint: "",
    sprite: PNG,
    ...over,
  },
});

const post = (base, body, headers = {}) =>
  fetch(`${base}/api/items`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Sprite-Password": PASSWORD, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

test("la galerie commence vide", async (t) => {
  const s = await start();
  t.after(s.close);
  const r = await fetch(`${s.base}/api/items`);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), []);
});

test("enregistrer, lister, relire et voir la planche", async (t) => {
  const s = await start();
  t.after(s.close);
  const r = await post(s.base, validBody());
  assert.equal(r.status, 201);
  const meta = await r.json();
  assert.match(meta.id, /^[a-z0-9-]+$/);
  assert.equal(meta.name, "Cheval trot");
  assert.equal(meta.template, "cheval");

  const list = await (await fetch(`${s.base}/api/items`)).json();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, meta.id);

  const state = await (await fetch(`${s.base}/api/items/${meta.id}`)).json();
  assert.equal(state.anim, "trot");
  assert.deepEqual(state.joints, { garrot: [1, 1] });
  assert.equal(state.sprite, PNG);

  const img = await fetch(`${s.base}/api/items/${meta.id}.png`);
  assert.equal(img.headers.get("content-type"), "image/png");
  const bytes = Buffer.from(await img.arrayBuffer());
  assert.equal(bytes[0], 0x89);
  assert.equal(bytes.subarray(1, 4).toString("ascii"), "PNG");
});

test("écriture refusée sans mot de passe ou avec un mauvais mot de passe", async (t) => {
  const s = await start();
  t.after(s.close);
  const none = await fetch(`${s.base}/api/items`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  assert.equal(none.status, 401);
  const bad = await post(s.base, validBody(), { "X-Sprite-Password": "faux" });
  assert.equal(bad.status, 401);
  const check = await fetch(`${s.base}/api/auth`, { headers: { "X-Sprite-Password": PASSWORD } });
  assert.equal(check.status, 200);
});

test("sans SPRITE_PASSWORD côté serveur, l'écriture est désactivée (503)", async (t) => {
  const s = await start({ password: "" });
  t.after(s.close);
  const r = await post(s.base, validBody());
  assert.equal(r.status, 503);
  assert.equal((await (await fetch(`${s.base}/api/items`)).json()).length, 0);
});

test("refuse les données invalides", async (t) => {
  const s = await start();
  t.after(s.close);
  const notPng = await post(s.base, validBody({ sprite: "data:image/png;base64," + Buffer.from("pas une image").toString("base64") }));
  assert.equal(notPng.status, 400);
  const badBase64 = await post(s.base, { ...validBody(), sheet: "data:image/png;base64,@@@" });
  assert.equal(badBase64.status, 400);
  const badSize = await post(s.base, validBody({ w: 0 }));
  assert.equal(badSize.status, 400);
  const badTpl = await post(s.base, validBody({ template: "../../etc" }));
  assert.equal(badTpl.status, 400);
  const badJson = await post(s.base, "{pas du json");
  assert.equal(badJson.status, 400);
  const noName = await post(s.base, { ...validBody(), name: "   " });
  assert.equal(noName.status, 400);
});

test("refuse les requêtes trop volumineuses (413)", async (t) => {
  const s = await start();
  t.after(s.close);
  const r = await post(s.base, { ...validBody(), name: "x".repeat(13 * 1024 * 1024) }).catch((e) => e);
  // selon la vitesse de coupure, fetch peut lever une erreur réseau : les deux cas sont acceptables
  if (r instanceof Error) return;
  assert.equal(r.status, 413);
});

test("ids malveillants : 404, pas d'accès hors du dossier", async (t) => {
  const s = await start();
  t.after(s.close);
  for (const id of ["..%2Fsecret", "a.b", "%2e%2e", "x y"]) {
    const r = await fetch(`${s.base}/api/items/${id}`);
    assert.equal(r.status, 404, id);
  }
});

test("supprimer retire l'élément de la galerie et des fichiers", async (t) => {
  const s = await start();
  t.after(s.close);
  const { id } = await (await post(s.base, validBody())).json();
  const noAuth = await fetch(`${s.base}/api/items/${id}`, { method: "DELETE" });
  assert.equal(noAuth.status, 401);
  const ok = await fetch(`${s.base}/api/items/${id}`, { method: "DELETE", headers: { "X-Sprite-Password": PASSWORD } });
  assert.equal(ok.status, 200);
  assert.deepEqual(await (await fetch(`${s.base}/api/items`)).json(), []);
  assert.equal((await fetch(`${s.base}/api/items/${id}`)).status, 404);
  assert.equal((await fetch(`${s.base}/api/items/${id}.png`)).status, 404);
});

test("limite les tentatives de mot de passe", async (t) => {
  const s = await start();
  t.after(s.close);
  let last;
  for (let i = 0; i < 21; i++) last = await fetch(`${s.base}/api/auth`, { headers: { "X-Sprite-Password": "faux" } });
  assert.equal(last.status, 429);
});

test("routes inconnues et hors /api/ : 404", async (t) => {
  const s = await start();
  t.after(s.close);
  assert.equal((await fetch(`${s.base}/`)).status, 404);
  assert.equal((await fetch(`${s.base}/api/inconnu`)).status, 404);
});
