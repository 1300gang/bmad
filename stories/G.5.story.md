# Story G.5 - Niveaux reçus : ouvrir un fichier, jouer le niveau d'un proche

**Epic:** G - Phase 3 « Créer ses niveaux, puis Partager »  
**Priority:** P0 (Bloquant)  
**Estimate:** 3 hours

## User Story
En tant que joueur qui a reçu un niveau, je veux l'ouvrir dans le jeu et le jouer sur mon visage, avec les maux dessinés par celui qui me l'a envoyé et son récit, même si je viens de commencer.

## Acceptance Criteria
- [x] AC1: **Jouer** a une partie **Niveaux reçus** avec **📥 Ouvrir un niveau reçu** (toujours visible : on peut recevoir un niveau sans avoir rien débloqué)
- [x] AC2: Le fichier est **vérifié** avant tout : format, bornes du niveau (E.5), dessins (images PNG/JPEG/WebP lisibles, taille bornée), nombre de maux. Fichier abîmé ou étranger : un message clair, rien n'est gardé
- [x] AC3: Le niveau reçu est gardé sur l'appareil avec ses maux, **à part** : ses maux n'entrent pas dans mon bestiaire et ne se mélangent pas aux miens (identifiants refaits à l'import)
- [x] AC4: Liste : titre, signature, vagues, ✓ si gagné. Toucher un niveau le lance ; 🗑 le retire (avec confirmation)
- [x] AC5: Un niveau reçu se joue hors progression ; victoire : « Rejouer » et « Retour aux niveaux »
- [x] AC6: Le même fichier ouvert deux fois : « déjà dans tes niveaux reçus », pas de doublon
- [x] AC7: Les textes reçus ne sont jamais interprétés comme du HTML

## Tasks
- [x] `levelPackage.js` : `readPackage(texte)` (vérification + identifiants refaits)
- [x] `maux.js` : `resolveMau` connaît les maux des niveaux reçus
- [x] `ShareUI.js` : import, liste des niveaux reçus dans Jouer

## Dev Notes
- Les archétypes des maux reçus sont **recalculés** à partir de leurs options (on ne croit pas le fichier sur parole).
- Identifiants : niveau `r-<…>`, ses maux `r-<…>~1`, `~2`…

### Réalisé
- **`readPackage(texte)`** : taille ≤ 8 Mo, `ftd: 'level'`, versions, ≤ 40 maux, ids uniques et différents des archétypes, dessins `data:image/(png|jpeg|webp);base64` ≤ 1 000 000 caractères et décodables (≤ 2048 px), niveau validé (E.5) avec seulement les maux du jeu ou du fichier, champs inconnus écartés, nom et phrase bornés, archétypes recalculés, ids refaits (`r-…`, `r-…~1`), `origin` = empreinte du fichier.
- **`resolveMau`** consulte aussi les maux des niveaux reçus ; `Object.hasOwn` : un niveau qui citerait « constructor » ne trouve rien (avant, `DEFAULT_MAUX['constructor']` renvoyait une fonction).
- **Jouer → Niveaux reçus** : titre, « de Lou », vagues, ✓ si gagné, 🗑 ; le niveau ouvert ou joué reste mis en avant.
- Vérifié (banc d'essai) : fichier ouvert → « Niveau reçu : « Le test des nuits », de Lou, avec 1 mal dessiné » ; même fichier → « déjà dans tes niveaux reçus » ; texte quelconque, dessin SVG, dessin illisible, mal « constructor », version 3 : refusés avec un message clair ; niveau reçu joué et gagné avec le dessin de l'expéditeur (pattes procédurales) → ✓, retour à la liste.

## Definition of Done
- [x] Fichier envoyé (G.4) ouvert, niveau joué et gagné sur le banc d'essai ; fichier abîmé refusé
- [ ] Testé sur appareil : fichier reçu par AirDrop ou Messages
