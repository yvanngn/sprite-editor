# Trotteur — éditeur d'animation de sprites (sans IA)

Outil dans le navigateur : on place un squelette sur un sprite, l'outil découpe l'image en pièces rigides (chaque pixel appartient au segment pondéré le plus proche, contrainte « below » pour les jambes, nettoyage des îlots, sous-couche dilatée de 2 px pour combler les articulations) et génère les planches d'animation par rotation 2D autour des articulations. Aucun appel à une IA à l'exécution.

- `index.html` : l'application complète, autonome (ouvrir dans un navigateur, ou GitHub Pages).
- `src/core.js` : le moteur (squelette, poids, rendu des images).
- `src/trotteur.tpl.html` : gabarit de la page ; `index.html` en est la version assemblée (le cœur et les exemples y sont insérés à la place des `__CORE__`, `__CHEVAL__`, `__HUMAIN__`, `__HUMAINOBJET__`…).
- `presets/` : squelettes d'exemple (cheval de profil, humain, humain avec objet).

Utilisé dans Farmwest pour le trot des chevaux de la diligence.
