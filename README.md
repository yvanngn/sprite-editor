# Trotteur — éditeur d'animation de sprites (sans IA)

Outil dans le navigateur : on place un squelette sur un sprite, l'outil découpe l'image en pièces rigides (chaque pixel appartient au segment pondéré le plus proche, contrainte « below » pour les jambes, nettoyage des îlots, sous-couche dilatée de 2 px pour combler les articulations) et génère les planches d'animation par rotation 2D autour des articulations. Aucun appel à une IA à l'exécution.

- `index.html` : l'application complète, autonome (ouvrir dans un navigateur, ou GitHub Pages).
- `src/core.js` : le moteur (squelette, poids, rendu des images).
- `src/trotteur.tpl.html` : gabarit de la page ; `index.html` en est la version assemblée (le cœur et les exemples y sont insérés à la place des `__CORE__`, `__CHEVAL__`, `__HUMAIN__`, `__HUMAINOBJET__`…).
- `presets/` : squelettes d'exemple (cheval de profil, humain, humain avec objet).

Utilisé dans Farmwest pour le trot des chevaux de la diligence.

## Marche d'un personnage à partir d'une seule image

Squelette « Personnage · marche (1 image) », calé sur la marche de profil du héros de Farmwest (`src/marche.js`).

1. « Charger mon sprite » : un sprite seul ou une planche entière (agrandie, fond uni ou transparent). La grille de pixels est retrouvée, le fond retiré, les personnages découpés.
2. Toucher la première image de profil : tournée vers la gauche, **jambes écartées**, mains visibles.
3. L'application place les six points (cou, hanche, épaule, mains, pieds) et produit le cycle (4 ou 8 images, plus une pose debout). Corriger au besoin en glissant les points ou en peignant les zones.

La tête et le buste sont recopiés de l'image de départ ; les jambes sont décalées rangée par rangée les mains déplacées d'un bloc et le bras redessiné de l'épaule à la main.

## Galerie (sauvegarde sur le serveur)

Une animation peut être enregistrée dans la galerie de la page : squelette, articulations, peinture, réglages, sprite et planche. Tout le monde peut voir la galerie ; enregistrer ou supprimer demande le mot de passe défini sur le serveur (`SPRITE_PASSWORD`). Cliquer sur une vignette recharge l'animation dans l'éditeur.

- `server/` : API Node sans dépendance (`node:http`). Stockage dans `DATA_DIR` : un `<id>.meta.json` (résumé), un `<id>.json` (état complet) et un `<id>.png` (planche) par animation.
- Tests : `cd server && npm test`.
- Lancement local : `cd server && SPRITE_PASSWORD=monmotdepasse DATA_DIR=./data PORT=3100 node index.mjs`. Pour tester la page avec la galerie, servez `index.html` derrière un proxy qui envoie `/sprite/api/` vers ce port.

## Développement

`index.html` est généré : ne modifiez pas à la main. Éditez `src/trotteur.tpl.html`, `src/core.js` ou `src/marche.js`, puis lancez `node tools/build-index.mjs` et committez `index.html`. La CI refuse un `index.html` qui ne correspond pas aux sources.

Les squelettes d'exemple embarqués viennent de `src/assets/samples/*.png`. Les fichiers `presets/*.json` ne sont pas utilisés par le build : leurs pixels diffèrent légèrement de ces PNG.

## Déploiement (zedtk.com/sprite)

À chaque push sur `main`, `.github/workflows/deploy-sprite.yml` lance les tests, assemble `index.html`, le copie dans `/var/www/zedtk/sprite/` et met à jour l'API dans `/srv/sprite-server/` (redémarrage du service `sprite`). Secrets GitHub nécessaires : `VPS_HOST` et `VPS_SSH_KEY`.

Installation unique sur le VPS : `sudo bash deploy/setup-server.sh` (crée le service, le dossier de données et le mot de passe), puis ajouter `deploy/nginx-sprite.conf` au bloc `zedtk.com` et recharger nginx.
