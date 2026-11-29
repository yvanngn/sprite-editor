// Assemble index.html à partir du gabarit et du cœur.
// Usage : node tools/build-index.mjs   (écrit index.html à la racine du dépôt)
//
// - src/trotteur.tpl.html : gabarit (marqueurs __CORE__, __CHEVAL__, __HUMAIN__, __HUMAINOBJET__, __CAISSE__, __ROUE__)
// - src/core.js           : moteur, inséré tel quel
// - src/marche.js         : marche de profil à partir d'une image, et import des planches
// - src/assets/           : images de la diligence (caisse.png, roue.png) et squelettes d'exemple (samples/*.png)

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const dataUrl = (p) => `data:image/png;base64,${readFileSync(join(root, p)).toString("base64")}`;

export function build() {
  let html = read("src/trotteur.tpl.html");
  const subs = {
    __CORE__: read("src/core.js"),
    __MARCHE__: read("src/marche.js"),
    __SAMPLEMARCHE__: dataUrl("src/assets/samples/marche.png"),
    __CHEVAL__: dataUrl("src/assets/samples/cheval.png"),
    __HUMAIN__: dataUrl("src/assets/samples/humain.png"),
    __HUMAINOBJET__: dataUrl("src/assets/samples/humainObjet.png"),
    __CAISSE__: dataUrl("src/assets/caisse.png"),
    __ROUE__: dataUrl("src/assets/roue.png"),
  };
  // split/join plutôt que replace : évite l'interprétation des « $ » dans le code inséré
  for (const [marker, value] of Object.entries(subs)) html = html.split(marker).join(value);
  const left = html.match(/__[A-Z]+__/g);
  if (left) throw new Error(`marqueurs non remplacés : ${[...new Set(left)].join(", ")}`);
  return html;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(join(root, "index.html"), build());
  console.log("index.html écrit");
}
