// Serveur de stockage de Trotteur : galerie d'animations enregistrées.
// Pas de dépendance (node:http uniquement). Le site statique est servi par nginx ;
// ce serveur ne répond qu'à /api/ (nginx fait le proxy : /sprite/api/ -> ici).
//
// Variables d'environnement :
//   PORT              port d'écoute (défaut 3100, en 127.0.0.1)
//   DATA_DIR          dossier de stockage (défaut ./data)
//   SPRITE_PASSWORD   mot de passe demandé pour enregistrer / supprimer (obligatoire pour écrire)
//
// Stockage, par élément <id> :
//   <id>.meta.json  résumé (liste de la galerie), écrit en dernier : un élément n'est listé que s'il est complet
//   <id>.json       état complet (sprite, squelette, articulations, peinture, réglages)
//   <id>.png        planche d'animation

import { createServer } from "node:http";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createGate } from "./gate.mjs";

const PNG_PREFIX = "data:image/png;base64,";
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ID_RE = /^[a-z0-9-]{1,64}$/;
const MAX_NAME = 80;
const MAX_SPRITE_BYTES = 2 * 1024 * 1024;
const MAX_SHEET_BYTES = 8 * 1024 * 1024;
const MAX_BODY = 12 * 1024 * 1024;
const MAX_FAILED_AUTH = 20; // tentatives ratées par adresse
const AUTH_WINDOW_MS = 15 * 60 * 1000;

const sha256 = (s) => createHash("sha256").update(s, "utf8").digest();

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Décode une data URL PNG et vérifie la signature. Renvoie le Buffer. */
export function decodePngDataUrl(url, maxBytes, label) {
  if (typeof url !== "string" || !url.startsWith(PNG_PREFIX)) {
    throw new HttpError(400, `${label} : PNG attendu (data URL base64)`);
  }
  const b64 = url.slice(PNG_PREFIX.length);
  if (!/^[A-Za-z0-9+/=]*$/.test(b64)) throw new HttpError(400, `${label} : base64 invalide`);
  const buf = Buffer.from(b64, "base64");
  if (buf.length === 0 || buf.length > maxBytes) throw new HttpError(413, `${label} : taille hors limites`);
  if (!buf.subarray(0, 8).equals(PNG_SIGNATURE)) throw new HttpError(400, `${label} : ce n'est pas un PNG`);
  return buf;
}

/** Valide le corps d'un enregistrement et renvoie { meta, state, sheet, sprite }. */
export function validateItem(body) {
  if (!body || typeof body !== "object") throw new HttpError(400, "corps JSON attendu");
  const name = typeof body.name === "string" ? body.name.trim().slice(0, MAX_NAME) : "";
  if (!name) throw new HttpError(400, "nom requis");
  const s = body.state;
  if (!s || typeof s !== "object") throw new HttpError(400, "state requis");
  const w = Number(s.w), h = Number(s.h), frames = Number(s.frames);
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || w > 2048 || h > 2048) {
    throw new HttpError(400, "dimensions du sprite invalides");
  }
  if (typeof s.template !== "string" || !/^[a-zA-Z0-9]{1,30}$/.test(s.template)) {
    throw new HttpError(400, "squelette invalide");
  }
  if (typeof s.anim !== "string" || s.anim.length > 30) throw new HttpError(400, "animation invalide");
  if (!s.joints || typeof s.joints !== "object" || Array.isArray(s.joints)) throw new HttpError(400, "articulations invalides");
  if (!s.params || typeof s.params !== "object" || Array.isArray(s.params)) throw new HttpError(400, "réglages invalides");
  if (typeof s.paint !== "string" || s.paint.length > 4 * w * h) throw new HttpError(400, "peinture invalide");
  const sprite = decodePngDataUrl(s.sprite, MAX_SPRITE_BYTES, "sprite");
  const sheet = decodePngDataUrl(body.sheet, MAX_SHEET_BYTES, "planche");
  return {
    meta: { name, template: s.template, anim: s.anim, frames: Number.isInteger(frames) ? frames : null, w, h },
    state: { ...s, name },
    sheet,
  };
}

function json(res, status, data, extra = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra });
  res.end(body);
}

function readBody(req, limit) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        reject(new HttpError(413, "requête trop volumineuse"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolveBody(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function writeAtomic(path, data) {
  const tmp = `${path}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(tmp, data);
  await rename(tmp, path);
}

export function createApp({ dataDir, password, gate = null, now = () => Date.now() }) {
  const itemsDir = join(resolve(dataDir), "items");
  const expected = password ? sha256(password) : null;
  const failures = new Map(); // ip -> { count, since }

  const clientIp = (req) => req.socket.remoteAddress || "?";

  function checkAuth(req) {
    if (!expected) throw new HttpError(503, "écriture désactivée : SPRITE_PASSWORD non défini sur le serveur");
    const ip = clientIp(req);
    const f = failures.get(ip);
    if (f && now() - f.since < AUTH_WINDOW_MS && f.count >= MAX_FAILED_AUTH) {
      throw new HttpError(429, "trop de tentatives, réessayez plus tard");
    }
    const given = req.headers["x-sprite-password"];
    const ok = typeof given === "string" && timingSafeEqual(sha256(given), expected);
    if (!ok) {
      const cur = failures.get(ip);
      if (!cur || now() - cur.since >= AUTH_WINDOW_MS) failures.set(ip, { count: 1, since: now() });
      else cur.count++;
      throw new HttpError(401, "mot de passe incorrect");
    }
    failures.delete(ip);
  }

  async function listItems() {
    let names = [];
    try {
      names = await readdir(itemsDir);
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
    }
    const metas = [];
    for (const n of names) {
      if (!n.endsWith(".meta.json")) continue;
      try {
        metas.push(JSON.parse(await readFile(join(itemsDir, n), "utf8")));
      } catch {
        // élément corrompu ou en cours d'écriture : ignoré
      }
    }
    metas.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    return metas;
  }

  function itemPath(id, ext) {
    if (!ID_RE.test(id)) throw new HttpError(404, "introuvable");
    return join(itemsDir, `${id}${ext}`);
  }

  async function route(req, res, url) {
    const path = url.pathname;
    const method = req.method;

    if (gate && path.startsWith("/api/gate/") && (await gate(req, res, url))) return;

    if (path === "/api/auth" && method === "GET") {
      checkAuth(req);
      return json(res, 200, { ok: true });
    }

    if (path === "/api/items" && method === "GET") {
      return json(res, 200, await listItems());
    }

    if (path === "/api/items" && method === "POST") {
      checkAuth(req);
      const raw = await readBody(req, MAX_BODY);
      let body;
      try {
        body = JSON.parse(raw.toString("utf8"));
      } catch {
        throw new HttpError(400, "JSON invalide");
      }
      const item = validateItem(body);
      const id = `${now().toString(36)}-${randomBytes(4).toString("hex")}`;
      const meta = { id, ...item.meta, createdAt: new Date(now()).toISOString() };
      await mkdir(itemsDir, { recursive: true });
      await writeAtomic(itemPath(id, ".png"), item.sheet);
      await writeAtomic(itemPath(id, ".json"), JSON.stringify(item.state));
      await writeAtomic(itemPath(id, ".meta.json"), JSON.stringify(meta)); // en dernier
      return json(res, 201, meta);
    }

    const m = path.match(/^\/api\/items\/([^/]+?)(\.png)?$/);
    if (m) {
      const [, id, asPng] = m;
      if (method === "GET" && asPng) {
        const data = await readFile(itemPath(id, ".png")).catch(() => null);
        if (!data) throw new HttpError(404, "introuvable");
        res.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" });
        return res.end(data);
      }
      if (method === "GET") {
        const data = await readFile(itemPath(id, ".json"), "utf8").catch(() => null);
        if (!data) throw new HttpError(404, "introuvable");
        return json(res, 200, JSON.parse(data), { "Cache-Control": "public, max-age=3600" });
      }
      if (method === "DELETE" && !asPng) {
        checkAuth(req);
        if (!ID_RE.test(id)) throw new HttpError(404, "introuvable");
        // on retire d'abord le résumé : l'élément disparaît de la galerie
        await rm(itemPath(id, ".meta.json"), { force: true });
        await rm(itemPath(id, ".json"), { force: true });
        await rm(itemPath(id, ".png"), { force: true });
        return json(res, 200, { ok: true });
      }
    }

    throw new HttpError(404, "introuvable");
  }

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://local");
      if (!url.pathname.startsWith("/api/")) throw new HttpError(404, "introuvable");
      await route(req, res, url);
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e);
      if (res.headersSent) return res.end();
      json(res, status, { error: status === 500 ? "erreur serveur" : e.message });
    }
  });
}

// Lancement direct : node server/index.mjs
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const port = Number(process.env.PORT || 3100);
  const dataDir = process.env.DATA_DIR || join(process.cwd(), "data");
  const password = process.env.SPRITE_PASSWORD || "";
  if (!password) console.warn("SPRITE_PASSWORD absent : la galerie est en lecture seule.");
  const gate = createGate({
    mots: {
      noel: process.env.GATE_NOEL_PASSWORD,
      witchrok: process.env.GATE_WITCHROK_PASSWORD,
      cocotte: process.env.GATE_COCOTTE_PASSWORD,
    },
    secret: process.env.GATE_SECRET,
  });
  createApp({ dataDir, password, gate }).listen(port, "127.0.0.1", () => {
    console.log(`Trotteur API sur 127.0.0.1:${port}, données dans ${dataDir}`);
  });
}
