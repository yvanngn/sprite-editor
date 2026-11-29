import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

// Le moteur est inséré tel quel dans la page : on l'évalue ici de la même façon.
const read = (p) => readFileSync(new URL("../../src/" + p, import.meta.url), "utf8");
const api = new Function("module", read("core.js") + read("marche.js") + ";return module.exports;")({ exports: {} });

// Bonhomme de profil en pleine foulée : tête, buste, deux jambes écartées.
function bonhomme() {
  const w = 20, h = 40, d = new Uint8ClampedArray(w * h * 4);
  const rect = (x0, y0, x1, y1, c) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) d.set([...c, 255], (y * w + x) * 4); };
  rect(5, 0, 15, 16, [120, 70, 40]); rect(4, 5, 5, 9, [230, 170, 130]);
  rect(6, 16, 14, 33, [90, 100, 110]);
  for (let y = 31; y < 40; y++) { const e = Math.floor((y - 31) * 0.7); rect(7 - e, y, 10 - e, y + 1, [120, 100, 70]); rect(10 + e, y, 13 + e, y + 1, [70, 55, 40]); }
  return { w, h, d };
}

test("marche : la tête reste identique dans toutes les images (jamais retournée)", () => {
  const { w, h, d } = bonhomme(), T = api.TEMPLATES.marche, P = {};
  for (const [k, v] of Object.entries(T.anims.marche.params)) P[k] = v[0];
  const joints = api.fitRig(T, w, h, d), owner = T.skin(T.bones, w, h, d, joints, null), pad = 6;
  for (const n of [4, 8]) {
    const images = [];
    for (let i = 0; i <= n; i++) {
      const r = T.render({ bones: T.bones, W: w, H: h, d, joints, owner }, i, n, P, pad);
      const top = api.opaqueBox(r.w, r.h, r.data)[1];
      images.push(Buffer.from(r.data).toString("base64"));
      for (let y = 0; y < 14; y++) for (let x = 0; x < w; x++) {
        const a = ((top + y) * r.w + x + pad) * 4, b = (y * w + x) * 4;
        assert.deepEqual([...r.data.slice(a, a + 4)], [...d.slice(b, b + 4)], `image ${i}/${n}, pixel ${x},${y}`);
      }
    }
    assert.ok(new Set(images).size >= (n === 8 ? 6 : 3), "les images doivent différer");
  }
});

test("import : image agrandie sur fond magenta → grille retrouvée et personnage découpé", () => {
  const s = bonhomme(), z = 8, M = 4, W = (s.w + 2 * M) * z, H = (s.h + 2 * M) * z, d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const X = Math.floor(x / z) - M, Y = Math.floor(y / z) - M, i = (Y * s.w + X) * 4;
    d.set(X >= 0 && Y >= 0 && X < s.w && Y < s.h && s.d[i + 3] ? s.d.slice(i, i + 4) : [255, 0, 255, 255], (y * W + x) * 4);
  }
  const res = api.importSheet(W, H, d);
  assert.ok(Math.abs(res.pitch - z) < 0.05, "pas de grille " + res.pitch);
  assert.equal(res.rows.flat().length, 1);
  const [p] = res.rows[0];
  assert.ok(Math.abs(p.h - s.h) <= 1, "hauteur " + p.h);
});
