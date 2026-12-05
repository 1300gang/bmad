# Story H.3 - Conseil dynamique

**Epic:** H - Phase 4 « Approfondir » : talismans combinatoires et conseil  
**Priority:** P1  
**Estimate:** 3 hours

## User Story
En tant que joueur, je veux une suggestion facultative qui lit la vague à venir (« beaucoup de mouches → une plume de faucon ? »), pour découvrir les perles et les plumes sans lire de règles.

## Acceptance Criteria
- [x] AC1: Des **règles simples** lisent la prochaine vague (volants, carapaces, nuées, fourmis nombreuses) et l'état de la défense (talismans posés, perles, plumes, organes faibles)
- [x] AC2: Pendant la préparation, **un seul conseil** à la fois au-dessus de la vague à venir : « 💡 9 volants arrivent : une Plume de faucon sur ton Épine ? »
- [x] AC3: Toucher le conseil ouvre le fil du talisman visé avec la perle ou la plume déjà choisie ; s'il manque un talisman, ouvre son placement
- [x] AC4: Dans le fil, l'objet conseillé porte un 💡 et la raison en une ligne
- [x] AC5: Facultatif : ✕ écarte le conseil pour cette vague ; un bouton 💡 dans le HUD coupe ou rallume les conseils (mémorisé)
- [x] AC6: Un conseil suivi disparaît (il ne se répète pas)

## Tasks
- [x] `src/config/advice.js` : lecture de la vague + règles, sans dépendance au rendu
- [x] `index.html` / `style.css` : `#advice-chip`, bouton `#btn-advice`
- [x] `main.js` : affichage en préparation, ouverture du fil, badge dans le fil, réglage mémorisé

## Dev Notes
- Les règles sont dans l'ordre de priorité : organe faible (le plus urgent), volants, carapaces, nuée, fourmis rapides. La première qui s'applique gagne.
- Un niveau créé ou reçu est lu comme un niveau du jeu : seul l'archétype des maux compte.


### Réalisé
- **`src/config/advice.js`** : `readWave` / `readWaves` (volants, lourds, fourmis, nuée), `advise` (règles dans l'ordre : organe faible, volants, carapaces, nuée, fourmis), `ADVICE_RULES` (seuils). Chaque conseil vise un talisman posé et une perle / plume, ou un talisman à poser.
- Le **Faucon** n'est conseillé que si les volants restent nombreux jusqu'à la fin du niveau (`rest`) : sinon la perle d'Azur, sans contrepartie. Trouvé en essai : un robot qui suivait le conseil gardait une Épine au Faucon qui ignorait ensuite une nuée de 12 fourmis.
- **`main.js`** : `setupAdviceUI` — bulle au-dessus de la vague à venir (prix, atténuée si l'or manque), toucher = fil du talisman avec l'objet choisi, ou placement du talisman conseillé ; ✕ = écarté pour cette vague ; bouton 💡 (mémorisé, `ftd.advice.off`). Badge 💡 et raison dans le fil.
- Vérifié (banc d'essai) : niveau 2, rien en vague 1 ; vague 2 « 4 volants arrivent » ; toucher → fil de l'Épine, Faucon choisi, « Attacher la plume · 80g » ; après achat la bulle disparaît. Nez à 23 % → « pose une Égide à côté ? » → placement de l'Égide. Les 12 vagues des 3 niveaux lues avec deux défenses différentes : conseils cohérents (nuée → Hirondelle ou Ancre, scarabées → Pic ou Aigle).

## References
- [Feuille de route phase 4](../docs/roadmap.md#phase-4--approfondir), story [H.2](H.2.story.md)

## Definition of Done
- [x] Niveau 2 (mouches) et niveau 3 (scarabées) : le bon conseil au bon moment, suivi en deux touchers (banc d'essai)
- [x] Testé sur appareil (téléphone)
