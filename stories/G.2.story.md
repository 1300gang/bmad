# Story G.2 - Récit du niveau : ouverture, chapitres, fin, signature

**Epic:** G - Phase 3 « Créer ses niveaux, puis Partager »  
**Priority:** P1  
**Estimate:** 2 hours

## User Story
En tant que créateur, je veux raconter quelque chose avec mon niveau : un texte d'ouverture, des textes entre les vagues, un texte de fin révélé seulement à la victoire, et le signer, pour que celui qui le reçoit lise mon histoire en jouant.

## Acceptance Criteria
- [x] AC1: L'éditeur se lit comme le niveau se joue : **Ouverture** → Vague 1 → *texte* → Vague 2 → … → **Fin (révélée à la victoire)**
- [x] AC2: Chaque texte est facultatif ; vide, rien ne s'affiche en jeu
- [x] AC3: Les textes entre les vagues restent **à leur place** quand on réordonne les vagues ; supprimer une vague retire le texte qui la précède (la confirmation le dit s'il n'est pas vide)
- [x] AC4: **Signature** facultative (« Un niveau de … »), montrée avec le titre dans la liste des niveaux reçus
- [x] AC5: Textes en texte brut (jamais de HTML), une ligne vide sépare deux paragraphes, bornes du format E.5

## Tasks
- [x] `levelFormat.js` : champ facultatif `author` (40 caractères), validé
- [x] `editorModel.js` : déplacement / duplication / suppression de vagues avec les chapitres
- [x] `LevelEditorUI.js` : zones de texte entre les cartes de vague

## Dev Notes
- Format inchangé (version 1) : `story.intro`, `story.chapters[n]` (avant la vague n ≥ 2), `story.outro`. Les textes vides ne sont pas enregistrés.

### Réalisé
- **`levelFormat.js`** : `author` facultatif (40 caractères), validé.
- **Éditeur** : 📖 Ouverture → Vague 1 → 📖 Entre la vague 1 et la vague 2 → … → 🏁 Fin · révélée à la victoire. Textes en italique tant qu'on n'écrit pas dedans.
- **Textes et vagues** : ↑ ↓ ne touchent pas aux textes ; ⧉ décale les textes qui suivent ; 🗑 retire le texte qui précède la vague (pour la première, celui qui la suit), la confirmation le cite.
- Vérifié (banc d'essai) : partie gagnée de bout en bout, les 4 textes affichés aux bons moments (« Le test des nuits | Ouverture du test. », « Vague 2 / 3 | Avant la 2. », « Vague 3 / 3 | Avant la 3. », « Fin | La fin. ») ; chapitres `{2, 3}` → dupliquer la 2 → `{2, 4}` → supprimer la 3 → `{2, 3}`.

## Definition of Done
- [x] Niveau avec ouverture, un chapitre et une fin : les trois s'affichent en jeu, aux bons moments (banc d'essai)
- [ ] Testé sur appareil
