# Story G.4 - Partager : envoyer un niveau dans un fichier

**Epic:** G - Phase 3 « Créer ses niveaux, puis Partager »  
**Priority:** P0 (Bloquant)  
**Estimate:** 3 hours

## User Story
En tant que créateur d'un niveau traversé, je veux l'envoyer à un proche par Messages, AirDrop ou mail, en un seul fichier qui contient tout (règles, textes, dessins de mes maux), sans serveur et sans jamais envoyer mon visage.

## Acceptance Criteria
- [x] AC1: **Partager** (débloqué en G.3) liste mes niveaux : traversés → **📤 Envoyer** ; pas traversés → grisés, « à traverser d'abord »
- [x] AC2: Envoyer fabrique **un fichier** `titre-du-niveau.ftd.json` : le niveau (format E.5) + les maux du bestiaire qu'il cite (dessin, nom, phrase, options). Rien d'autre (pas de progression, pas d'image du visage)
- [x] AC3: Sur téléphone, la feuille de partage du système s'ouvre (Messages, AirDrop, mail…) ; sans elle (ordinateur), le fichier est téléchargé
- [x] AC4: Après l'envoi, une ligne dit la taille du fichier et comment l'ouvrir de l'autre côté (Jouer → « Ouvrir un niveau reçu »)
- [x] AC5: Un niveau pas traversé ne peut pas être envoyé (règle fondatrice) ; l'éditeur d'un niveau traversé a aussi un bouton **📤 Envoyer ce niveau**
- [x] AC6: Partager propose aussi **📥 Ouvrir un niveau reçu** (G.5)

## Tasks
- [x] `src/levels/levelPackage.js` : `buildPackage(level)`, `packageFile(level)`
- [x] `src/ui/ShareUI.js` : vue Partager, envoi (Web Share API avec fichier, sinon téléchargement)

## Dev Notes
- Fichier : `{ ftd: 'level', version: 1, level, maux: [{ id, options, drawing, name, story }], sent }`. Les dessins sont déjà des PNG compressés (20 à 60 Ko) : un niveau avec 4 maux pèse ~200 Ko.
- iOS : `navigator.share({ files })` doit partir du geste du joueur : le fichier est fabriqué sans attente (tout est en mémoire).
- JSON lisible (préférence du projet : tout doit pouvoir s'ouvrir et se lire).

### Réalisé
- **`levelPackage.js`** : `buildPackage`, `packageText` (JSON indenté), `packageFileName` (« le-test-des-nuits.ftd.json »), `packageFile`.
- **`ShareUI.js`** : vue `#menu-send` ; lignes 📤 Envoyer / ✏️ À traverser d'abord (toucher ouvre l'éditeur) ; `navigator.share({ files })` si `navigator.canShare` l'accepte, sinon téléchargement ; envoi annulé → « Envoi annulé. » ; ligne d'état avec le nom, la taille et le chemin de l'autre côté.
- Vérifié (banc d'essai, partage remplacé par une capture du téléchargement) : niveau de 3 vagues avec 1 mal dessiné → 57 Ko, relu tel quel par l'import.

## Definition of Done
- [x] Fichier fabriqué, relu par l'import (G.5) sur le banc d'essai
- [ ] Testé sur appareil : envoi par AirDrop ou Messages
