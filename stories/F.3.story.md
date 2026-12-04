# Story F.3 - Fiche du mal : Déplacement, Corps, Taille, nom et récit

**Epic:** F - Phase 2 « Créer ses maux »  
**Priority:** P0 (Bloquant)  
**Estimate:** 4 hours

## User Story
En tant que joueur, je veux régler comment mon mal se déplace et se comporte avec des menus simples, lui donner un nom et dire ce qu'il représente, pour qu'il soit vraiment le mien.

## Acceptance Criteria
- [x] AC1: La fiche montre le dessin **animé** avec son appendice (F.4), sur un fond couleur peau
- [x] AC2: Menu **Déplacement**, en deux groupes : *Au sol* (pattes, roues, chenilles, rien d'ajouté) et *En l'air* (ailes de mouche, hélice, rien d'ajouté)
- [x] AC3: Réglage des **pattes** (seulement si Déplacement = pattes) : **longueur** (courtes, moyennes, longues). *Révisé : 4 pattes procédurales (F.4), le nombre de paires et le style sont retirés*
- [x] AC4: Menu **Corps** : léger et rapide / lourd et résistant
- [x] AC5: Menu **Taille** : petit, moyen, grand (apparence seulement, bornée)
- [x] AC6: Une ligne dit **comment il se comporte** : l'archétype obtenu et ce que ça change (« Fourmi : rapide, fragile »)
- [x] AC7: **Nom** (40 caractères) et **« Ce que ce mal représente »** (200 caractères), affichés en texte brut partout
- [x] AC8: Case **En jeu dans les niveaux** (F.5)
- [x] AC9: Tout changement est **enregistré tout seul**. **Supprimer** demande une confirmation
- [x] AC10: Bouton **▶ Essayer sur mon visage** (F.5)

## Tasks
- [x] Vue `#menu-mau` dans `index.html`, logique dans `src/ui/CreateUI.js` (avec le bestiaire et le scan)
- [x] Aperçu : `canvas` 2D qui joue les images de l'appendice (F.4) avec l'animation de l'archétype (trottine, se balance, vibre) ; pattes : le même `LegRig` qu'en jeu, sur un sol plat

## Dev Notes
- Le dessin reste purement cosmétique (décision 2). Seuls Déplacement (sol / air) et Corps changent les règles, via l'archétype.
- Taille : × 0,8 / × 1 / × 1,25 sur la taille de l'archétype. Plus tard, elle viendra de la taille du dessin sur la feuille.
- Le frelon (en l'air + lourd) n'existe pas dans les niveaux livrés : on le joue en essai, et dans les niveaux créés (phase 3).

### Réalisé
- Menus remplis depuis `maux.js` (Déplacement en deux `optgroup`), Taille et Pattes (longueur) sur une ligne ; Pattes caché si Déplacement ≠ pattes.
- Enregistrement : tout de suite pour les menus et la case, 400 ms après la frappe (et en quittant le champ) pour le nom et le récit. Changer un menu → nouvelle version du mal (`updated`) → nouvelle composition et nouvel aperçu.
- Case « En jeu » : « remplace le dessin des fourmis / scarabées / mouches dans les niveaux » ; frelon : case désactivée, « essaie-le sur ton visage ».
- **Aperçu** (`#mau-preview`, rond couleur peau) : appendices animés ; avec des pattes, le mal se promène vu de dessus un peu incliné (virages, arrêts où il piétine), taches de peau qui défilent, ombre, pattes en tubes épais avec un reflet.
- Vérifié (banc d'essai) : chaque menu change l'aperçu et l'archétype (sol + lourd → Scarabée…), retrouvé après rechargement ; suppression avec confirmation.

## References
- [Feuille de route — décisions 2, 8 et 9](../docs/roadmap.md)

## Definition of Done
- [x] Changer un menu change l'aperçu tout de suite, et le choix est retrouvé après rechargement
- [ ] Testé sur appareil
