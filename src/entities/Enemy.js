// ============================================================
// Enemy — entité représentant un ennemi en jeu
//
// Story B.1 : HP, dispose, takeDamage, mesh primitif
// Story B.2 : movement — steering vers organe cible + surface clamping
// Story E.1 : redirection vers un autre organe (setTarget)
// Story E.0 : - rampants : glissent SUR la peau (pas tangent + reprojection
//               le long de la normale lissée), plus de ligne droite à travers
//               la tête
//             - volants : spirale AUTOUR de la tête (sur une coquille au-dessus
//               de la surface), plus de traversée du visage
//             - pas de mouvement en fonctions statiques pures, réutilisées par
//               le debug des routes pour prédire le trajet
// Story E.2 : chaque mau est un DESSIN (image transparente) :
//             - rampant : plan posé à plat sur la peau, tête du dessin = sens de marche
//             - volant  : sprite toujours face à la caméra
//             - animation procédurale par archétype (trot / sway / buzz),
//               appliquée au dessin enfant : n'importe quel dessin s'anime
//             - rampant, 2 rendus au choix (DRAWING_STYLE, touche B) :
//               'billboard' = face caméra, tête tournée vers le sens de marche
//               À L'ÉCRAN, décollé de la peau (visible sur les bords du visage)
//               'flat' = posé à plat sur la peau
// Story E.3 : effets des talismans
//             - slowFactor : multiplicateur de vitesse posé par l'Ancre à chaque
//               frame, consommé puis remis à 1 (teinte bleue quand ralenti)
// Story E.4 : slideFactor, même principe : accélération d'un rampant qui
//             marche dans la coulée du nez (toboggan)
//             - pushBack() : recul loin de l'organe visé (rampant : glisse en
//               arrière sur la peau ; volant : la spirale s'élargit)
// Story F.4 : dessin du joueur + appendice animé (roues, chenilles,
//             ailes, hélice) : une texture par image de l'animation
//             (MauLook), changée selon le temps d'animation ; taille
//             du CORPS = taille de l'archétype × Taille de la fiche
//             Pattes et roues : en 3D, procédurales (LegRig : 4 tubes
//             coudés, pieds posés sur la peau ; WheelRig : 4 roues qui
//             tournent selon la distance parcourue), dessinées par
//             EnemySystem (RigRenderer)
// Story E.8 : pouvoirs des yeux et du nez
//             - setFrozen() : teinte glacée pendant le Temps suspendu (le
//               mouvement est arrêté par EnemySystem)
//             - pushAlong() : chassé dans une direction par la Bourrasque
//               (rampant : glisse sur la peau jusqu'au bord de la tête ;
//               volant : sa spirale repart d'une position déplacée)
// ============================================================

import * as THREE from 'three';
import { getSprite } from '../core/SpriteLibrary.js';
import { mauDrawing, SIZE_SCALE } from '../config/maux.js';
import { DRAWING_STYLE } from '../config/archetypes.js';
import { getMauLook } from '../core/MauLook.js';
import { makeRig } from './Rigs.js';

const _to    = new THREE.Vector3();
const _tan   = new THREE.Vector3();
const _cand  = new THREE.Vector3();
const _u     = new THREE.Vector3();
const _e1    = new THREE.Vector3();
const _e2    = new THREE.Vector3();
const _ut    = new THREE.Vector3();
const _x     = new THREE.Vector3();
const _z     = new THREE.Vector3();
const _shell = new THREE.Vector3();
const _basis = new THREE.Matrix4();
const _quat  = new THREE.Quaternion();
const _UP    = new THREE.Vector3(0, 1, 0);
const _RIGHT = new THREE.Vector3(1, 0, 0);
const _hit   = { point: new THREE.Vector3(), normal: new THREE.Vector3() };
const _v0    = new THREE.Vector3();
const _v1    = new THREE.Vector3();
const _dirW  = new THREE.Vector3();
/** Décalages vers la cible quand la position d'apparition ne se projette pas sur la peau. */
const CRAWL_NUDGES = [0.01, 0.03, 0.1, 0.25];

/** Longueur max d'un sous-pas de rampant (unités locales). */
const CRAWL_SUBSTEP = 0.012;
/** Altitude minimale d'une mouche au-dessus de la peau. */
const FLY_MIN_ALT   = 0.03;
/** Vitesse du recul d'un rampant repoussé (unités/s) : glisse rapide, pas de saut. */
const KNOCK_SPEED   = 0.45;
/** Teinte d'un mau ralenti (multiplie le dessin). */
const SLOW_TINT     = [0.55, 0.78, 1.45];
/** H.0 : teinte d'un mau qui brûle (Égide au Paon). */
const BURN_TINT     = [1.7, 0.85, 0.5];
/** E.8 : teinte d'un mau figé par le Temps suspendu. */
const FROZEN_TINT   = [0.72, 0.95, 1.7];
/** E.8 : vitesse de la glissade d'un rampant chassé par la Bourrasque (unités/s). */
const GUST_SPEED    = 0.9;

export class Enemy {
  /**
   * @param {object}   typeDef        Archétype (ARCHETYPES)
   * @param {THREE.Vector3} position  Position de spawn (local face anchor)
   * @param {Function} getTarget      fn() → { point, normal } : organe cible posé sur la surface
   * @param {number}   stopDistance   Distance d'arrêt près de l'organe (= damageRadius)
   * @param {string|null} targetOrganId  ID de l'organe visé (pour la redirection E.1)
   * @param {import('../utils/HeadSurface.js').HeadSurface} surface
   * @param {import('../config/maux.js').Mau|null} mau  Dessin + options (E.2)
   */
  constructor(typeDef, position, getTarget, stopDistance = 0.06, targetOrganId = null, surface = null, mau = null) {
    this.type          = typeDef.id;
    this.config        = typeDef;
    this.mau           = mau;
    this.maxHp         = typeDef.hp;
    this.hp            = typeDef.hp;
    this.speed         = typeDef.speed;
    this.alive         = true;
    this.targetOrganId = targetOrganId;
    this.getTarget     = getTarget;
    // Distance à laquelle l'ennemi s'arrête près de l'organe (= damageRadius).
    this.stopDistance  = stopDistance;
    this.surface       = surface;
    this.isFlyer       = typeDef.locomotion === 'air';

    // Paramètres de spirale (balance.js) avec une variation aléatoire.
    //   orbitStartRadius = altitude de départ au-dessus de la peau
    //   spiralRate       = descente par seconde
    const baseRadius     = typeDef.orbitStartRadius ?? 0.22;
    const baseSpiralRate = typeDef.spiralRate        ?? 0.006;
    this._orbitStartRadius = baseRadius     + Math.random() * 0.06;
    this._spiralRate       = baseSpiralRate + Math.random() * 0.003;
    this._orbitSpeedBase   = (Math.PI * 2) / (6 + Math.random() * 3); // 1 tour en 6–9 s

    /** État de déplacement (cloné par le debug pour prédire la route). */
    this.motion = null;

    /** E.3 : multiplicateur de vitesse de cette frame (Ancre), remis à 1 après usage. */
    this.slowFactor = 1;
    /** E.4 : accélération de cette frame (coulée du nez), remise à 1 après usage. */
    this.slideFactor = 1;
    this._slowed    = false;
    /** H.0 : brûlé cette frame par une Égide au Paon (posé par TalismanSystem, consommé ici) */
    this.burnFrame  = false;
    this._burning   = false;
    this._knock     = 0; // recul restant à parcourir (rampant)
    this._knockDir  = null; // E.8 : direction imposée du recul (Bourrasque), sinon loin de l'organe
    this._frozen    = false; // E.8 : Temps suspendu

    // E.2 : racine (position + orientation de déplacement) + dessin enfant (animé)
    this.mesh   = new THREE.Group();
    this.mesh.position.copy(position);
    this.mesh.userData.enemy = this;
    this._animT = Math.random() * 10; // phase aléatoire : les maux ne bougent pas en rythme
    this._spin  = 0;                  // rotation d'animation à l'écran (dessins face caméra)
    this.rebuildVisual();
  }

  /** Style de rendu du dessin : les mouches sont toujours face caméra. */
  get drawingStyle() {
    return this.isFlyer ? 'billboard' : (DRAWING_STYLE.crawlers === 'flat' ? 'flat' : 'billboard');
  }

  /**
   * (Re)construit le dessin selon DRAWING_STYLE. Appelé au spawn et quand
   * le joueur change de rendu en cours de partie.
   */
  rebuildVisual() {
    const style = this.drawingStyle;
    if (this.sprite && this.sprite.userData.style === style) return;
    if (this.sprite) {
      this.mesh.remove(this.sprite);
      if (!this.sprite.isSprite) this.sprite.geometry.dispose(); // géométrie des sprites partagée
      this.sprite.material.dispose();
    }
    this.sprite = Enemy._buildVisual(this.config, this.mau, style);
    this.mesh.add(this.sprite);
    this._applyTint();

    // F.4 : pattes ou roues en 3D (rampant dont la fiche dit « Pattes » ou « Roues »)
    const spec = this.sprite.userData.look?.rig;
    if (spec && !this.isFlyer) {
      this.rig ??= makeRig(spec, (this.config.size ?? 0.08) * (SIZE_SCALE[this.mau?.options?.size] ?? 1));
      this.rigColor = spec.color;
      // Face caméra : corps décollé d'une demi-taille, accroches un peu sous son centre ;
      // à plat : accroches au ras du dessin
      if (this.rig) this.rig.hipDrop = style === 'billboard' ? 0.12 : 0;
    }

    // Rampant face caméra : la tête du dessin suit le sens de marche à l'écran
    if (style === 'billboard' && !this.isFlyer) {
      this._heading = null;
      this.sprite.onBeforeRender = (renderer, scene, camera) => this._faceHeading(camera);
    }
    if (this.motion && !this.isFlyer) this._placeCrawler(1);
  }

  /** Décollement de la racine au-dessus de la peau (rampant). */
  get _lift() {
    return this.sprite?.userData.lift ?? this.config.surfaceOffset ?? 0;
  }

  /** Point au sol (sur la peau) pour un rampant, position réelle pour un volant. */
  get groundPos() {
    return (!this.isFlyer && this.motion) ? this.motion.pos : this.mesh.position;
  }

  /**
   * E.1 : change d'organe cible en cours de route (organe précédent détruit).
   * Le volant repart en spirale depuis sa position actuelle, sans téléportation.
   */
  setTarget(organId, getTarget, stopDistance) {
    this.targetOrganId = organId;
    this.getTarget     = getTarget;
    this.stopDistance  = stopDistance;
    if (this.isFlyer && this.motion && this.surface) {
      Enemy.retargetFlyer(this.motion, this.mesh.position, getTarget(), this.surface);
    }
  }

  /** Reçoit des dégâts. Marque comme mort si HP tombe à 0. */
  takeDamage(amount) {
    if (!this.alive) return;
    this.hp -= amount;
    this._flashHit();
    if (this.hp <= 0) { this.hp = 0; this.alive = false; }
  }

  /**
   * H.0 : brûlure (Égide au Paon) — PV perdus en continu, sans flash blanc à
   * chaque frame : le mau prend une teinte orangée tant qu'il brûle.
   */
  burn(amount) {
    if (!this.alive) return;
    this.hp -= amount;
    this.burnFrame = true;
    if (this.hp <= 0) { this.hp = 0; this.alive = false; }
  }

  /** Flash blanc sur le dessin au moment de l'impact — effet juice. */
  _flashHit() {
    const mat = this.sprite?.material;
    if (!mat) return;
    mat.color.setRGB(2.6, 2.6, 2.6); // > 1 : éclaircit le dessin
    this._flashing = true;
    clearTimeout(this._hitFlashTimer);
    this._hitFlashTimer = setTimeout(() => { this._flashing = false; this._applyTint(); }, 85);
  }

  /** Couleur normale du dessin : blanc (aucune teinte), glacé si figé, bleuté si ralenti. */
  _applyTint() {
    const mat = this.sprite?.material;
    if (!mat || this._flashing) return;
    if (this._frozen)       mat.color.setRGB(...FROZEN_TINT);
    else if (this._burning) mat.color.setRGB(...BURN_TINT);
    else if (this._slowed)  mat.color.setRGB(...SLOW_TINT);
    else              mat.color.setRGB(1, 1, 1);
  }

  /**
   * E.3 : repoussé par un Éventail, loin de l'organe visé.
   * Plusieurs impulsions simultanées ne se cumulent pas.
   */
  pushBack(distance) {
    if (!this.alive || !this.motion) return;
    if (this.isFlyer) {
      // La spirale repart vers l'extérieur (altitude + angle), lissée par le lerp d'affichage
      this.motion.r = Math.min(this.motion.r0, this.motion.r + distance);
    } else {
      this._knock = Math.max(this._knock, distance);
    }
  }

  /** E.8 : figé par le Temps suspendu (teinte seulement : EnemySystem arrête le mouvement). */
  setFrozen(on) {
    if (this._frozen === on) return;
    this._frozen = on;
    this._applyTint();
  }

  /**
   * E.8 : chassé par la Bourrasque dans la direction locale `dir` (unitaire).
   * Rampant : glisse de `distance` sur la peau, s'arrête au bord de la tête.
   * Volant : sa spirale repart d'une position déplacée de `distance`.
   */
  pushAlong(dir, distance) {
    if (!this.alive || !this.motion) return;
    if (this.isFlyer) {
      const target = this.getTarget?.();
      if (!target || !this.surface) return;
      _v0.copy(this.mesh.position).addScaledVector(dir, distance);
      Enemy.retargetFlyer(this.motion, _v0, target, this.surface);
    } else {
      this._knock = Math.max(this._knock, distance);
      (this._knockDir ??= new THREE.Vector3()).copy(dir);
    }
  }

  /**
   * Update du mouvement (appelé par EnemySystem chaque frame).
   * @param {number} dt  Delta-time (secondes)
   */
  updateMovement(dt) {
    if (!this.alive || !this.getTarget || !this.surface) return;
    const target = this.getTarget();
    if (!target) return;

    // E.3 : ralentissement posé par les talismans à la frame précédente
    // E.4 : accélération dans la coulée du nez
    const slow = this.slowFactor, k = slow * this.slideFactor;
    this.slowFactor = 1;
    this.slideFactor = 1;
    const slowed = slow < 0.999;
    if (slowed !== this._slowed) { this._slowed = slowed; this._applyTint(); }
    const burning = this.burnFrame;
    this.burnFrame = false;
    if (burning !== this._burning) { this._burning = burning; this._applyTint(); }

    if (this.isFlyer) this._updateFlyer(dt * k, target);
    else              this._updateCrawler(dt * k, target, dt);
    this._animate(dt * k);
    if (this.rig && this.motion) this._updateRig(dt * k);
  }

  /** F.4 : pattes (pieds posés, pas en trot) ou roues (tournent selon la distance). */
  _updateRig(dt) {
    const m = this.motion;
    this.rig.update(dt, {
      root: this.mesh.position, quat: this.mesh.quaternion,
      ground: m.pos, n: m.n, arrived: m.arrived && this._knock <= 0, eye: this.eye,
    }, (p, n, out) => this.surface.projectAlongNormal(p, n, out));
    // Le dessin suit le rebond du corps (axe y de la racine = normale de la peau)
    this.sprite.position.y = this.rig.bob;
  }

  // -------------------------------------------------------
  // E.2 : animation procédurale du dessin (par archétype)
  // -------------------------------------------------------
  _animate(dt) {
    // Plus nerveux quand il attaque l'organe
    this._animT += dt * (this.motion?.arrived || (this.isFlyer && this.motion?.r < 0.005) ? 1.7 : 1);
    const t = this._animT;

    // Pose abstraite, appliquée ensuite selon le rendu (plan à plat ou face caméra)
    //   wide = largeur, long = longueur (axe tête-queue), yaw = zigzag, roll = roulis
    let wide = 1, long = 1, yaw = 0, roll = 0;
    const s = this.sprite;
    // F.4 : avec des pattes ou des roues en 3D, ce sont elles qui avancent → corps plus calme
    const calm = this.rig?.calm ?? 1;
    switch (this.config.anim) {
      case 'trot': // fourmi : trottinement rapide + zigzag
        wide = 1 + 0.06 * calm * Math.sin(t * 18 + 1.5);
        long = 1 + 0.09 * calm * Math.sin(t * 18);
        yaw  = 0.16 * calm * Math.sin(t * 9);
        break;
      case 'sway': // scarabée : roulis lourd + léger écrasement
        roll = 0.12 * calm * Math.sin(t * 4);
        yaw  = 0.05 * Math.sin(t * 2);
        wide = 1 + 0.05 * calm * Math.sin(t * 8);
        long = 1 - 0.03 * calm * Math.sin(t * 8);
        break;
      case 'buzz': { // mouche : battement d'ailes + vibration
        const flap = Math.abs(Math.sin(t * 40));
        // F.4 : ailes ou hélice dessinées et animées → l'écrasement reste discret
        wide = 1 + (s.userData.look?.fps ? 0.04 : 0.22) * flap;
        long = 1 - 0.05 * flap;
        yaw  = 0.18 * Math.sin(t * 3);
        s.position.set(0.005 * Math.sin(t * 23), 0.005 * Math.sin(t * 31 + 1), 0.005 * Math.sin(t * 17 + 2));
        break;
      }
    }

    // F.4 : image de l'animation de l'appendice
    const look = s.userData.look;
    if (look?.fps) {
      const f = Math.floor(t * look.fps) % look.textures.length;
      if (s.material.map !== look.textures[f]) s.material.map = look.textures[f];
    }

    const base = s.userData.baseScale;
    if (s.isSprite) {
      // Face caméra : écrasement dans le plan de l'écran, zigzag et roulis = rotation à l'écran
      s.scale.set(base.x * wide, base.y * long, 1);
      this._spin = yaw + roll;
      if (this.isFlyer) s.material.rotation = this._spin; // rampant : voir _faceHeading
    } else {
      // À plat : plan dans XZ (largeur = X, longueur = Z, normale = Y)
      s.scale.set(base.x * wide, base.y, base.z * long);
      s.rotation.y = yaw;
      s.rotation.z = roll;
    }
  }

  /**
   * Rampant face caméra, juste avant le rendu : tourne le dessin pour que sa tête
   * pointe dans le sens de marche projeté à l'écran. Si le mau marche vers la
   * caméra ou s'en éloigne (projection trop courte), on garde le cap précédent.
   */
  _faceHeading(camera) {
    const m = this.motion;
    const parent = this.mesh.parent;
    if (!m || !parent) return;

    this.mesh.getWorldPosition(_v0);
    _dirW.copy(m.fwd).transformDirection(parent.matrixWorld);
    _v1.copy(_v0).addScaledVector(_dirW, 0.05);
    _v0.applyMatrix4(camera.matrixWorldInverse);
    _v1.applyMatrix4(camera.matrixWorldInverse);
    if (_v0.z > -1e-4 || _v1.z > -1e-4) return; // derrière la caméra

    // Coordonnées écran (division perspective), même repère que SpriteMaterial.rotation
    const dx = _v1.x / -_v1.z - _v0.x / -_v0.z;
    const dy = _v1.y / -_v1.z - _v0.y / -_v0.z;
    if (dx * dx + dy * dy > 1e-8) {
      const target = Math.atan2(dy, dx) - Math.PI / 2; // haut du dessin (+Y) → sens de marche
      if (this._heading == null) this._heading = target;
      else {
        const diff = Math.atan2(Math.sin(target - this._heading), Math.cos(target - this._heading));
        this._heading += diff * 0.25; // lissage : pas de saccade dans les virages
      }
    }
    this.sprite.material.rotation = (this._heading ?? 0) + this._spin;
  }

  // -------------------------------------------------------
  // Rampant : glisse sur la peau
  // -------------------------------------------------------
  _updateCrawler(dt, target, realDt = dt) {
    if (!this.motion) {
      this.motion = Enemy.initCrawler(this.mesh.position, target, this.surface);
      if (!this.motion) return; // tête pas encore prête
      this._placeCrawler(1);
    }

    if (this._knock > 0) {
      // E.3 : recul en cours (vitesse propre, non ralentie), le mau garde son cap
      // E.8 : Bourrasque = direction imposée, glissade plus rapide
      const d = Math.min(this._knock, (this._knockDir ? GUST_SPEED : KNOCK_SPEED) * realDt);
      if (this._knockDir) {
        if (!Enemy.slideCrawler(this.motion, this._knockDir, d, this.surface)) this._knock = d;
      } else {
        Enemy.pushCrawler(this.motion, target.point, d, this.surface);
      }
      this._knock -= d;
      if (this._knock <= 0) this._knockDir = null;
    } else {
      Enemy.stepCrawler(this.motion, target.point, this.stopDistance, this.speed * dt, this.surface);
    }
    this._placeCrawler(0.3);
  }

  /**
   * Affichage du rampant : racine décollée de la peau le long de la normale
   * (un peu pour le plan à plat, d'une demi-taille pour le dessin face caméra),
   * « haut » = normale, « avant » = sens de marche.
   */
  _placeCrawler(slerp) {
    const m = this.motion;
    this.mesh.position.copy(m.pos).addScaledVector(m.n, this._lift);
    _x.crossVectors(m.n, m.fwd);
    if (_x.lengthSq() < 1e-10) return;
    _x.normalize();
    _z.crossVectors(_x, m.n); // « avant » rendu orthogonal à la normale
    _basis.makeBasis(_x, m.n, _z);
    _quat.setFromRotationMatrix(_basis);
    this.mesh.quaternion.slerp(_quat, slerp);
  }

  /** État initial d'un rampant : posé sur la surface au point de spawn. */
  static initCrawler(position, target, surface) {
    let hit = surface.project(position);
    // Rayon qui passe pile entre deux triangles (milieu du front ou du menton, x = 0) :
    // on décale à peine le point vers la cible, sinon le mau ne partirait jamais
    // (et la vague ne finirait pas)
    for (let i = 0; !hit && i < CRAWL_NUDGES.length; i++) {
      _v1.copy(position).lerp(target.point, CRAWL_NUDGES[i]);
      _v1.x += (i % 2 ? 1 : -1) * 0.002;
      hit = surface.project(_v1);
    }
    if (!hit) return null;
    const m = { pos: hit.point.clone(), n: hit.normal.clone(), fwd: new THREE.Vector3(), arrived: false };
    _to.subVectors(target.point, m.pos);
    m.fwd.copy(_to).addScaledVector(m.n, -_to.dot(m.n));
    if (m.fwd.lengthSq() < 1e-12) m.fwd.set(0, 1, 0);
    m.fwd.normalize();
    return m;
  }

  /**
   * Un pas de rampant de longueur `dist`, découpé en sous-pas :
   *   1. direction = cible projetée dans le plan tangent (on suit la peau)
   *   2. on avance d'un sous-pas
   *   3. on se recolle à la surface le long de la normale courante
   *   4. la normale est lissée (pas de saut d'un polygone à l'autre)
   */
  static stepCrawler(m, targetPoint, stopDistance, dist, surface) {
    const n = Math.max(1, Math.ceil(dist / CRAWL_SUBSTEP));
    const step = dist / n;
    for (let i = 0; i < n; i++) {
      _to.subVectors(targetPoint, m.pos);
      if (_to.length() < stopDistance) { m.arrived = true; return; }
      m.arrived = false;

      _tan.copy(_to).addScaledVector(m.n, -_to.dot(m.n));
      if (_tan.lengthSq() < 1e-12) { m.arrived = true; return; }
      _tan.normalize();
      m.fwd.lerp(_tan, 0.5);
      if (m.fwd.lengthSq() < 1e-6) m.fwd.copy(_tan); // demi-tour
      m.fwd.normalize();

      _cand.copy(m.pos).addScaledVector(_tan, step);
      const hit = surface.projectAlongNormal(_cand, m.n, _hit);
      if (!hit) { m.pos.copy(_cand); continue; }
      m.pos.copy(hit.point);
      m.n.lerp(hit.normal, 0.5).normalize();
    }
  }

  /**
   * E.3 : glisse de `dist` sur la peau en s'éloignant de `fromPoint`
   * (même principe que stepCrawler : sous-pas + recollage à la surface,
   * le mau ne peut pas sortir de la tête).
   */
  static pushCrawler(m, fromPoint, dist, surface) {
    const n = Math.max(1, Math.ceil(dist / CRAWL_SUBSTEP));
    const step = dist / n;
    m.arrived = false;
    for (let i = 0; i < n; i++) {
      _to.subVectors(m.pos, fromPoint);
      _tan.copy(_to).addScaledVector(m.n, -_to.dot(m.n));
      if (_tan.lengthSq() < 1e-12) _tan.copy(m.fwd).negate();
      _tan.normalize();

      _cand.copy(m.pos).addScaledVector(_tan, step);
      const hit = surface.projectAlongNormal(_cand, m.n, _hit);
      if (!hit) { m.pos.copy(_cand); continue; }
      m.pos.copy(hit.point);
      m.n.lerp(hit.normal, 0.5).normalize();
    }
  }

  /**
   * E.8 : glisse de `dist` sur la peau dans la direction `dir` (Bourrasque).
   * S'arrête quand la peau fait face à la direction (bord de la tête, oreille).
   * @returns {boolean} false si le mau est bloqué au bord
   */
  static slideCrawler(m, dir, dist, surface) {
    const n = Math.max(1, Math.ceil(dist / CRAWL_SUBSTEP));
    const step = dist / n;
    m.arrived = false;
    for (let i = 0; i < n; i++) {
      _tan.copy(dir).addScaledVector(m.n, -dir.dot(m.n));
      if (_tan.lengthSq() < 0.04) return false; // normale à moins de ~12° du vent
      _tan.normalize();

      _cand.copy(m.pos).addScaledVector(_tan, step);
      const hit = surface.projectAlongNormal(_cand, m.n, _hit);
      if (!hit) { m.pos.copy(_cand); continue; }
      m.pos.copy(hit.point);
      m.n.lerp(hit.normal, 0.5).normalize();
    }
    return true;
  }

  // -------------------------------------------------------
  // Volant : spirale autour de la tête
  // -------------------------------------------------------
  _updateFlyer(dt, target) {
    if (!this.motion) {
      this.motion = Enemy.initFlyer(this.mesh.position, target, this.surface, {
        r0: this._orbitStartRadius, spiralRate: this._spiralRate, omega: this._orbitSpeedBase,
      });
    }

    const desired = Enemy.stepFlyer(this.motion, dt, target, this.surface, _cand);
    this.mesh.position.lerp(desired, 1 - Math.exp(-10 * dt));
    // E.2 : le dessin est un sprite, toujours face à la caméra
  }

  /**
   * La mouche vit sur une coquille au-dessus de la peau :
   *   - direction u depuis le centre de la tête, qui tourne en cercle
   *     autour de la direction de l'organe cible (angle beta)
   *   - beta et l'altitude diminuent ensemble : la spirale se resserre
   *     sur l'organe, toujours À L'EXTÉRIEUR de la tête
   */
  static initFlyer(position, target, surface, { r0, spiralRate, omega }) {
    const m = {
      r0, r: r0, spiralRate, omega,
      alpha: 0, beta0: 1.2, lastRadius: surface.radius * 0.6,
    };
    Enemy.retargetFlyer(m, position, target, surface, true);
    return m;
  }

  /** Recalcule beta/alpha pour que la spirale reparte de `position` vers la nouvelle cible. */
  static retargetFlyer(m, position, target, surface, initial = false) {
    _u.subVectors(position, surface.center).normalize();
    Enemy._flyBasis(target, surface);
    const beta = Math.acos(THREE.MathUtils.clamp(_u.dot(_ut), -1, 1));

    if (initial) {
      // Au spawn : au moins ~70° pour tourner autour du visage
      m.beta0 = Math.max(beta, 1.2);
      m.r = m.r0;
    } else {
      // En vol : la progression repart pour couvrir l'angle restant
      m.r = m.r0 * THREE.MathUtils.clamp(beta / m.beta0, 0.2, 1);
      m.beta0 = Math.max(beta / (m.r / m.r0), 0.3);
    }
    m.alpha = Math.atan2(_u.dot(_e2), _u.dot(_e1));
  }

  /**
   * Avance la spirale de `dt` et écrit la position voulue dans `out`.
   * @returns {THREE.Vector3} out
   */
  static stepFlyer(m, dt, target, surface, out) {
    m.r = Math.max(0, m.r - m.spiralRate * dt);
    const t = m.r / m.r0; // 1 au départ → 0 à l'arrivée

    // Vitesse angulaire qui augmente quand la spirale se resserre (effet tourbillon)
    const speedMult = Math.min(4, m.r0 / Math.max(m.r, 0.015));
    m.alpha += m.omega * speedMult * dt;

    // Arrivée : vol stationnaire au-dessus de l'organe
    if (m.r < 0.005) {
      return out.copy(target.point).addScaledVector(target.normal, FLY_MIN_ALT);
    }

    Enemy._flyBasis(target, surface);
    const beta = m.beta0 * t;
    _u.copy(_ut).multiplyScalar(Math.cos(beta))
      .addScaledVector(_e1, Math.sin(beta) * Math.cos(m.alpha))
      .addScaledVector(_e2, Math.sin(beta) * Math.sin(m.alpha))
      .normalize();

    const alt = FLY_MIN_ALT + (m.r0 - FLY_MIN_ALT) * t;
    _shell.copy(surface.center).add(_u);
    const hit = surface.project(_shell, _hit);
    if (hit) {
      m.lastRadius = hit.point.distanceTo(surface.center);
      return out.copy(hit.point).addScaledVector(hit.normal, alt);
    }
    // Pas de surface dans cette direction (cou ouvert) : coquille sphérique
    return out.copy(surface.center).addScaledVector(_u, m.lastRadius + alt);
  }

  /** _ut = direction de l'organe depuis le centre ; _e1/_e2 = base orthonormée autour. */
  static _flyBasis(target, surface) {
    _ut.subVectors(target.point, surface.center).normalize();
    _e1.crossVectors(_UP, _ut);
    if (_e1.lengthSq() < 1e-6) _e1.crossVectors(_RIGHT, _ut);
    _e1.normalize();
    _e2.crossVectors(_ut, _e1).normalize();
  }

  /** Copie profonde de l'état de déplacement (prédiction de route en debug). */
  static cloneMotion(m) {
    if (!m) return null;
    const c = { ...m };
    for (const k of ['pos', 'n', 'fwd']) if (m[k]) c[k] = m[k].clone();
    return c;
  }

  /** Libère la mémoire GPU (les textures des dessins sont partagées : on les garde). */
  dispose() {
    clearTimeout(this._hitFlashTimer);
    if (this.mesh.parent) this.mesh.parent.remove(this.mesh);
    this.mesh.traverse((o) => {
      if (o.isSprite) { o.material.dispose(); return; } // géométrie partagée par tous les sprites
      o.geometry?.dispose();
      o.material?.dispose();
    });
    this.mesh.userData.enemy = null;
  }

  /**
   * E.2 : construit le dessin du mau.
   * Le plus grand côté de l'image = archetype.size, quelles que soient ses dimensions.
   * @param {'billboard'|'flat'} style  face caméra (sprite) ou posé à plat (plan)
   */
  static _buildVisual(typeDef, mau, style) {
    // F.4 : mal du joueur = composition corps + appendice (préparée avant la vague)
    const look   = getMauLook(mau);
    const url    = mau ? mauDrawing(mau) : typeDef.sprite;
    const entry  = look
      ? { texture: look.textures[0], aspect: look.aspect, ok: true }
      : getSprite(url, typeDef.color);
    // Taille du CORPS = archétype × Taille de la fiche ; l'image entière dépasse autour
    const body   = (typeDef.size ?? 0.08) * (SIZE_SCALE[mau?.options?.size] ?? 1);
    const size   = body * (look?.bodyScale ?? 1);
    const w = entry.aspect >= 1 ? size : size * entry.aspect;
    const h = entry.aspect >= 1 ? size / entry.aspect : size;
    const ground = typeDef.locomotion !== 'air';
    const center = look?.center ?? { x: 0.5, y: 0.5 };

    let obj;
    if (style === 'billboard') {
      obj = new THREE.Sprite(new THREE.SpriteMaterial({
        map: entry.texture, transparent: true, alphaTest: 0.2,
      }));
      obj.scale.set(w, h, 1);
      obj.center.set(center.x, center.y); // pivot = centre du corps (pas de l'image)
      // Rampant : centre décollé d'une demi-taille → sur les bords du visage le
      // dessin dépasse de la silhouette au lieu de s'enfoncer dans la joue
      obj.userData.lift = ground ? (typeDef.surfaceOffset ?? 0) + body * DRAWING_STYLE.billboardLift : 0;
    } else {
      // Plan posé à plat : normale = +Y (peau), haut de l'image = +Z (sens de marche)
      const geom = new THREE.PlaneGeometry(w, h);
      geom.translate((0.5 - center.x) * w, (0.5 - center.y) * h, 0); // centre du corps à l'origine
      geom.rotateX(-Math.PI / 2);
      geom.rotateY(Math.PI);
      obj = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({
        map: entry.texture, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide,
        // Tire le dessin vers la caméra : évite qu'il soit rogné par la peau sur les zones courbes
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      }));
      obj.userData.lift = typeDef.surfaceOffset ?? 0;
    }
    obj.userData.style     = style;
    obj.userData.look      = look;
    obj.userData.baseScale = obj.scale.clone();
    obj.userData.drawingLoaded = entry.ok;
    return obj;
  }
}
