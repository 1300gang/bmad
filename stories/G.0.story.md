# Story G.0 - Mes niveaux : stockage, onglet Niveaux de Créer

**Epic:** G - Phase 3 « Créer ses niveaux, puis Partager »  
**Priority:** P0 (Bloquant)  
**Estimate:** 3 hours

## User Story
En tant que joueur qui a des maux dans son bestiaire, je veux un deuxième onglet dans **Créer**, « Mes niveaux », qui garde sur mon appareil les niveaux que je compose, pour les retrouver, les modifier et les jouer.

## Acceptance Criteria
- [x] AC1: **Créer** a deux onglets : **🐜 Mes maux** (le bestiaire, F.0) et **📜 Mes niveaux**
- [x] AC2: Mes niveaux : bouton **＋ Nouveau niveau**, puis la liste (titre, nombre de vagues, ✓ traversé / à traverser). Liste vide : un texte explique le parcours (composer, raconter, traverser, partager)
- [x] AC3: Un niveau créé est gardé **sur l'appareil** (IndexedDB) et survit à un rechargement ; stockage indisponible : ça marche jusqu'au rechargement, une ligne le dit
- [x] AC4: Un niveau créé est un niveau au **format E.5** (aucun format à part) ; son enregistrement ajoute seulement l'état de validation (G.3)
- [x] AC5: Le stockage est commun au bestiaire, à mes niveaux et aux niveaux reçus (G.5) : une seule base `ftd`, un magasin par collection
- [x] AC6: L'accueil résume Créer : « 3 maux · 1 niveau »

## Tasks
- [x] `src/core/Store.js` : base IndexedDB `ftd` (version 2 : magasins `maux`, `levels`, `received`), `makeStore(nom)` = copie en mémoire + écritures en arrière-plan
- [x] `Bestiary.js` réécrit sur `makeStore('maux')` (même interface)
- [x] `src/core/LevelStores.js` : `MyLevels`, `Received`
- [x] `index.html` / `style.css` : onglets, vue `#menu-mylevels`

## Dev Notes
- Base passée en version 2 : `onupgradeneeded` crée les magasins manquants, le bestiaire existant est gardé.
- Identifiant d'un niveau créé : `n-<temps base 36>-<4 caractères>` (préfixe = genre du niveau, voir G.3).

### Réalisé
- **`Store.js`** : `makeStore(nom)` = copie en mémoire (lectures synchrones), écritures IndexedDB en arrière-plan, `persistent`, `subscribe`. Une seule ouverture de la base `ftd` (version 2) pour les trois magasins ; le bestiaire de la version 1 est gardé tel quel.
- **`Bestiary.js`** : réécrit sur `makeStore('maux')`, même interface (`inGame` en plus).
- **`LevelStores.js`** : `MyLevels` `{ id, level, validated }`, `Received` `{ id, level, maux, origin, won }` avec un index des maux reçus (`Received.getMau`).
- **Créer** : onglets 🐜 Mes maux / 📜 Mes niveaux (deux vues, même barre d'onglets) ; vue `#menu-mylevels` (＋ Nouveau niveau, liste ✓ traversé / ✏️ à traverser, texte du parcours si vide). Titre neuf : « Mon niveau », « Mon niveau 2 »…
- Accueil : « 6 maux · 1 niveau ».
- Vérifié (banc d'essai) : base passée de la version 1 à 2 avec les 6 maux existants gardés ; niveau créé, modifié, rechargé : identique.

## References
- [Feuille de route — phase 3](../docs/roadmap.md)
- `src/core/Bestiary.js` (F.0), `src/levels/levelFormat.js` (E.5)

## Definition of Done
- [x] Deux niveaux créés, rechargement : toujours là (banc d'essai)
- [ ] Testé sur appareil
