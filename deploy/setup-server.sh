#!/usr/bin/env bash
# Installation UNIQUE de l'API de la galerie Trotteur sur le VPS (à lancer une fois, en root ou avec sudo).
# Le déploiement ensuite est automatique (GitHub Action) : ce script ne sert pas à mettre à jour le code.
#
#   sudo bash deploy/setup-server.sh
#
# Prérequis : Node 20+ installé, utilisateur « deploy » existant (celui de Farmwest), nginx déjà en place.
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then echo "Lance ce script avec sudo."; exit 1; fi
HERE="$(cd "$(dirname "$0")" && pwd)"
command -v node > /dev/null || { echo "Node introuvable : installe Node 20+ d'abord."; exit 1; }
id deploy > /dev/null 2>&1 || { echo "L'utilisateur deploy n'existe pas (il doit déjà exister pour Farmwest)."; exit 1; }

if ss -ltn 2>/dev/null | grep -q ':3100 '; then
  echo "Le port 3100 est déjà utilisé. Change PORT dans deploy/sprite.service et proxy_pass dans deploy/nginx-sprite.conf."
  exit 1
fi

install -d -o deploy -g deploy -m 755 /srv/sprite-server /srv/sprite-data /var/www/zedtk/sprite

if [ ! -f /etc/sprite.env ]; then
  read -r -s -p "Mot de passe pour enregistrer dans la galerie : " PWD; echo
  [ -n "$PWD" ] || { echo "Mot de passe vide."; exit 1; }
  install -m 600 /dev/null /etc/sprite.env
  printf 'SPRITE_PASSWORD=%s\n' "$PWD" > /etc/sprite.env
  unset PWD
  echo "Mot de passe enregistré dans /etc/sprite.env (droits 600)."
else
  echo "/etc/sprite.env existe déjà : mot de passe conservé."
fi

# Le déploiement GitHub redémarre le service sans mot de passe : on autorise uniquement cette commande.
install -m 440 /dev/null /etc/sudoers.d/sprite-deploy
echo "deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart sprite" > /etc/sudoers.d/sprite-deploy
visudo -cf /etc/sudoers.d/sprite-deploy > /dev/null

install -m 644 "$HERE/sprite.service" /etc/systemd/system/sprite.service
systemctl daemon-reload
systemctl enable sprite > /dev/null

echo
echo "Installation terminée. Dernière étape à faire à la main :"
echo "  1. Copier le contenu de $HERE/nginx-sprite.conf dans le bloc server de zedtk.com."
echo "  2. sudo nginx -t && sudo systemctl reload nginx"
echo "Le service sprite démarrera au premier déploiement GitHub (le code n'est pas encore sur le VPS)."
