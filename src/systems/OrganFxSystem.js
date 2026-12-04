// ============================================================
// OrganFxSystem — malus visibles des organes abîmés (E.4)
//
//   Yeux   : ACCROCHÉS AU VISAGE, un côté par œil (on ne peut pas y échapper
//            en bougeant la tête) : flou qui suit la moitié du visage, puis
//            tache sombre qui part de l'œil et grandit (peinte sur le maillage
//            du visage de MindAR) ; œil détruit = un grand panneau noir, posé
//            de face sur le visage, cache TOUT ce côté de la vue (bien au-delà
//            du visage, maux et talismans compris). Deux yeux détruits = tout
//            noir, sans ligne au milieu. Le flou est un élément HTML
//            (backdrop-filter) en ellipse qui suit la moitié du visage.
//   Bouche : nuage nauséabond ACCROCHÉ AU VISAGE sous la bouche, qui grossit
//            et monte ; bouche détruite = le bas du visage est masqué.
//   Nez    : cascade exagérée (dessin animé : contour sombre, reflet clair)
//            qui part des narines, passe sur les lèvres et descend jusqu'au
//            menton ; nez détruit = deux cascades continues, des gouttes
//            tombent du menton. TOBOGGAN : les rampants qui marchent dans la
//            coulée glissent plus vite vers leur organe (applySlide).
//
// Intensité k d'un organe : 0 au-dessus de `start` × PV max, 1 à 0 PV.
// Les valeurs affichées suivent la cible en douceur (pas d'à-coups).
// Les effets 3D sont posés sur les LANDMARKS (pas sur l'occluder, qui est
// en retrait du vrai visage) : ils collent à la vidéo et ne sont pas cachés.
// Réglages : BALANCE.organFx (balance.js).
// ============================================================

import * as THREE from 'three';

const _v   = new THREE.Vector3();
const _a   = new THREE.Vector3();
const _b   = new THREE.Vector3();
const _t   = new THREE.Vector3();
const _w   = new THREE.Vector3();
const _FWD = new THREE.Vector3(0, 0, 1); // vers la caméra, repère du visage

/** Yeux : sommets du maillage MindAR (centre de l'œil = milieu des 2 paupières). */
const EYES = {
  LEFT_EYE:  [145, 159],
  RIGHT_EYE: [374, 386],
};
const MIDLINE = [10, 168, 1, 152];   // axe du visage (front, entre les yeux, nez, menton)
const FACE_SIDES = [234, 454];       // bords gauche / droit du visage
const SKIRT = 0.12;                  // la tache déborde du contour du visage (part de la largeur)
const PANEL_SIZE = 400;              // panneau de l'œil détruit : 4 m de côté (cm), couvre toute la vue
const PANEL_FADE = 0.25;             // le noir déborde sur l'autre moitié (part de la demi-largeur), en s'estompant

/** Landmarks utilisés (MindAR FaceMesh). */
const LM = {
  mouth: 13, mouthL: 61, mouthR: 291, chin: 152,
};

/**
 * Trajet de la cascade, par narine : départ entre la base (97/326) et l'aile
 * (98/327), puis lèvre du haut, lèvre du bas (elle passe devant la bouche),
 * sous la lèvre, menton.
 */
const NOSE_PATH = {
  L: { base: 97,  wing: 98,  path: [37, 84, 83, 201, 208, 171] },
  R: { base: 326, wing: 327, path: [267, 314, 313, 421, 428, 396] },
};
for (const side of Object.values(NOSE_PATH)) {
  for (const i of [side.base, side.wing, ...side.path]) LM[`nose${i}`] = i; // anchors à créer
}

const FLOW_SEGMENTS = 40;    // segments du ruban de la cascade
const FLOW_SAMPLES  = 48;    // points de la courbe (Catmull-Rom) avant reparamétrage par la longueur
const FLOW_LIFT     = 0.008; // décollement au-dessus de la peau (vers la caméra)
const DROP_POOL     = 4;
const DROP_GRAVITY  = 0.6;   // unités visage / s²
const DROP_FALL     = 0.25;  // distance de chute avant disparition
const FPS_CHECK_S   = 3;     // fenêtre de mesure pour couper le flou
const FPS_MIN       = 20;

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth  = (x) => x * x * (3 - 2 * x);

export class OrganFxSystem {
  /** Landmarks à suivre : GameManager crée un anchor MindAR pour chacun. */
  static LANDMARKS = [...new Set(Object.values(LM))];

  /**
   * @param {object} opts
   * @param {THREE.Group}  opts.parentGroup  faceAnchor.group
   * @param {THREE.Camera} opts.camera
   * @param {(index: number, out: THREE.Vector3) => THREE.Vector3|null} opts.landmark
   *        position locale (faceAnchor) d'un landmark suivi
   * @param {THREE.Mesh}   opts.faceMesh  maillage du visage (mindarThree.addFaceMesh(), dans la scène)
   * @param {{ LEFT_EYE: HTMLElement, RIGHT_EYE: HTMLElement }} opts.eyeOverlays  éléments du flou
   * @param {() => { left: number, top: number, width: number, height: number }} [opts.viewport]
   *        rectangle écran (px CSS) du canvas WebGL
   * @param {object} opts.config  BALANCE.organFx
   */
  constructor({ parentGroup, camera, landmark, faceMesh, eyeOverlays, viewport, config }) {
    this.parentGroup = parentGroup;
    this.camera      = camera;
    this.landmark    = landmark;
    this.faceMesh    = faceMesh;
    this.overlays    = eyeOverlays;
    this.viewport    = viewport ?? (() => ({ left: 0, top: 0, width: innerWidth, height: innerHeight }));
    this.cfg         = config;

    /** Valeurs affichées (interpolées) : { k, dead } par organe */
    this.shown = {};
    this.time  = 0;

    this.blurEnabled = true;
    this._perf       = { t: 0, frames: 0 };
    this._cssCache   = new Map();
    this._eyeSide    = [1, -1];   // signe de x de chaque œil dans le maillage (recalculé)

    this.group = new THREE.Group();
    this.group.name = 'organFx';
    parentGroup.add(this.group);

    if (faceMesh) this._buildShade();
    this._buildCloud();
    this._buildDrips();
  }

  // -------------------------------------------------------
  // Boucle
  // -------------------------------------------------------

  /**
   * @param {number} dt
   * @param {{ [id: string]: { hp: number, maxHp: number } }} organs  EconomySystem.organs
   */
  update(dt, organs) {
    this.time += dt;
    const rate = 1 - Math.exp(-(this.cfg.smoothing ?? 2.5) * dt);

    for (const [id, o] of Object.entries(organs)) {
      const pct   = o.maxHp > 0 ? o.hp / o.maxHp : 1;
      const start = this._cfgFor(id)?.start ?? 0.6;
      const goalK = clamp01((start - pct) / start);
      const goalD = o.hp <= 0 ? 1 : 0;
      const s = this.shown[id] ??= { k: 0, dead: 0, pct: 1 };
      s.k    += (goalK - s.k) * rate;
      s.dead += (goalD - s.dead) * rate;
      s.pct  += (pct - s.pct) * rate;
    }

    this._updateEyes(dt);
    this._updateCloud(this.shown.MOUTH);
    this._updateDrips(dt, this.shown.NOSE);
  }

  _cfgFor(id) {
    if (id === 'LEFT_EYE' || id === 'RIGHT_EYE') return this.cfg.eyes;
    if (id === 'MOUTH') return this.cfg.mouth;
    if (id === 'NOSE')  return this.cfg.nose;
    return null;
  }

  _lm(index, out) {
    return this.landmark(index, out);
  }

  // -------------------------------------------------------
  // Yeux : voile sur la moitié du visage + flou qui la suit
  // -------------------------------------------------------

  /** Contour du maillage (bord unique : l'ovale du visage), dans l'ordre. */
  static _boundaryLoop(index) {
    const count = new Map();
    const key = (u, v) => (u < v ? u * 4096 + v : v * 4096 + u);
    for (let i = 0; i < index.length; i += 3) {
      for (const [u, v] of [[index[i], index[i + 1]], [index[i + 1], index[i + 2]], [index[i + 2], index[i]]]) {
        const k = key(u, v);
        count.set(k, (count.get(k) ?? 0) + 1);
      }
    }
    const adj = new Map();
    for (const [k, n] of count) {
      if (n !== 1) continue;
      const u = Math.floor(k / 4096), v = k % 4096;
      if (!adj.has(u)) adj.set(u, []);
      if (!adj.has(v)) adj.set(v, []);
      adj.get(u).push(v); adj.get(v).push(u);
    }
    // plus longue boucle de bord
    const seen = new Set();
    let best = [];
    for (const s0 of adj.keys()) {
      if (seen.has(s0)) continue;
      const loop = [s0]; seen.add(s0);
      let prev = -1, cur = s0;
      for (;;) {
        const next = adj.get(cur).find(v => v !== prev && !seen.has(v));
        if (next === undefined) break;
        prev = cur; cur = next; seen.add(cur); loop.push(cur);
      }
      if (loop.length > best.length) best = loop;
    }
    return best;
  }

  /**
   * Tache des yeux : copie du maillage du visage + une jupe autour du contour
   * (la tache déborde un peu et s'estompe). Dessinée en dernier, par-dessus tout :
   * on efface la profondeur, une passe de profondeur garde la surface la plus
   * proche (pas de double opacité là où le nez cache la joue), puis la couleur.
   * + le panneau noir des yeux détruits (_buildPanel).
   */
  _buildShade() {
    const src = this.faceMesh.geometry;
    this._srcPos = src.attributes.position;
    const n = this._srcPos.count;
    const index = Array.from(src.index.array);
    const loop = OrganFxSystem._boundaryLoop(index);
    const b = loop.length;
    this._loop = loop;
    this._nVerts = n;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + b) * 3), 3));
    const edge = new Float32Array(n + b).fill(1);
    edge.fill(0, n);                      // bord extérieur de la jupe : transparent
    geo.setAttribute('aEdge', new THREE.BufferAttribute(edge, 1));
    for (let i = 0; i < b; i++) {
      const j = (i + 1) % b;
      index.push(loop[i], loop[j], n + j, n + j, n + i, loop[i]);
    }
    geo.setIndex(index);
    this.shadeGeo = geo;

    this.shadeUniforms = {
      uEye:   { value: [new THREE.Vector3(), new THREE.Vector3()] },
      uEyeP:  { value: [new THREE.Vector4(), new THREE.Vector4()] }, // côté, rayon tache, opacité tache, -
      uMidX:  { value: 0 },
      uHalfW: { value: 7.5 },
      uColor: { value: new THREE.Color(0x050203) },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.shadeUniforms,
      vertexShader: /* glsl */`
        attribute float aEdge;
        varying vec3 vPos;
        varying float vEdge;
        void main() {
          vPos = position;
          vEdge = aEdge;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uEye[2];
        uniform vec4 uEyeP[2];
        uniform float uMidX;
        uniform float uHalfW;
        uniform vec3 uColor;
        varying vec3 vPos;
        varying float vEdge;
        void main() {
          float a = 0.0;
          for (int i = 0; i < 2; i++) {
            vec4 p = uEyeP[i];
            float s = (vPos.x - uMidX) * p.x / uHalfW;          // 0 : axe du visage, 1 : bord
            float d = distance(vPos, uEye[i]);
            float spot = p.z * (1.0 - smoothstep(p.y * 0.45, p.y, d)) * smoothstep(-0.25, 0.05, s);
            a = max(a, spot);
          }
          gl_FragColor = vec4(uColor, a * vEdge);
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const depthMat = mat.clone();               // même programme : profondeurs identiques
    depthMat.colorWrite = false;
    depthMat.depthWrite = true;

    const depth = new THREE.Mesh(geo, depthMat);
    depth.renderOrder = 1000;
    depth.frustumCulled = false;
    depth.onBeforeRender = (renderer) => {
      // le dernier objet dessiné n'écrivait peut-être pas la profondeur :
      // sans masque d'écriture, gl.clear(DEPTH) ne fait rien
      renderer.state.buffers.depth.setMask(true);
      renderer.clearDepth();
    };
    const color = new THREE.Mesh(geo, mat);
    color.renderOrder = 1001;
    color.frustumCulled = false;

    this.shade = new THREE.Group();
    this.shade.name = 'eyeShade';
    this.shade.add(depth, color);
    this.shade.visible = false;
    this.faceMesh.add(this.shade);
    this.faceMesh.material.visible = false;     // le maillage MindAR lui-même ne se dessine pas
    this._buildPanel();
  }

  /**
   * Œil détruit : grand panneau noir posé de face dans le plan du visage, qui
   * cache tout un côté de la vue. Opaque jusqu'à l'axe du visage, puis s'estompe
   * sur l'autre moitié : avec les deux yeux détruits, les deux côtés se
   * recouvrent sur l'axe et l'écran est entièrement noir (pas de ligne).
   * Un seul plan pour les deux yeux : opacité = max des deux côtés.
   */
  _buildPanel() {
    this.panelUniforms = {
      uDark:  { value: new THREE.Vector2() },     // opacité côté œil gauche, œil droit
      uSide:  { value: new THREE.Vector2(1, -1) },
      uHalfW: { value: 7.5 },
      uColor: { value: new THREE.Color(0x050203) },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.panelUniforms,
      vertexShader: /* glsl */`
        varying float vX;
        void main() {
          vX = position.x;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec2 uDark;
        uniform vec2 uSide;
        uniform float uHalfW;
        uniform vec3 uColor;
        varying float vX;
        void main() {
          float aL = uDark.x * (1.0 - smoothstep(0.0, ${PANEL_FADE.toFixed(2)}, -vX * uSide.x / uHalfW));
          float aR = uDark.y * (1.0 - smoothstep(0.0, ${PANEL_FADE.toFixed(2)}, -vX * uSide.y / uHalfW));
          gl_FragColor = vec4(uColor, max(aL, aR));
        }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.panel = new THREE.Mesh(new THREE.PlaneGeometry(PANEL_SIZE, PANEL_SIZE), mat);
    this.panel.name = 'deadEyePanel';
    this.panel.renderOrder = 1002;
    this.panel.frustumCulled = false;
    this.panel.visible = false;
    this.faceMesh.add(this.panel);
  }

  /** Mesures du visage (espace métrique du maillage) à cette image. */
  _faceFrame() {
    const P = this._srcPos.array;
    const x = (i) => P[i * 3];
    let mid = 0;
    for (const i of MIDLINE) mid += x(i);
    mid /= MIDLINE.length;
    const halfW = Math.abs(x(FACE_SIDES[1]) - x(FACE_SIDES[0])) / 2;
    return { P, mid, halfW };
  }

  /** Recopie le maillage du visage + jupe autour du contour. */
  _updateShadeGeometry(P, halfW) {
    const dst = this.shadeGeo.attributes.position.array;
    const n = this._nVerts, loop = this._loop, b = loop.length;
    dst.set(P.subarray(0, n * 3));
    let cx = 0, cy = 0;
    for (const v of loop) { cx += P[v * 3]; cy += P[v * 3 + 1]; }
    cx /= b; cy /= b;
    const w = SKIRT * 2 * halfW;
    for (let i = 0; i < b; i++) {
      const v = loop[i];
      const dx = P[v * 3] - cx, dy = P[v * 3 + 1] - cy;
      const l = Math.hypot(dx, dy) || 1;
      dst[(n + i) * 3]     = P[v * 3] + (dx / l) * w;
      dst[(n + i) * 3 + 1] = P[v * 3 + 1] + (dy / l) * w;
      dst[(n + i) * 3 + 2] = P[v * 3 + 2];
    }
    this.shadeGeo.attributes.position.needsUpdate = true;
  }

  _updateEyes(dt) {
    const c = this.cfg.eyes;
    const tracked = !!this.faceMesh?.visible;
    const frame = this.faceMesh ? this._faceFrame() : null;
    let shadeOn = false, panelOn = false, blurActive = false;

    ['LEFT_EYE', 'RIGHT_EYE'].forEach((id, i) => {
      const s = this.shown[id] ?? { k: 0, dead: 0, pct: 1 };
      const spotK = clamp01((c.spotStart - s.pct) / c.spotStart);
      const spotA = 0.92 * clamp01(spotK * 3);
      const dark  = c.deadOpacity * s.dead;

      // --- tache sur le visage + panneau noir
      if (frame) {
        const P = frame.P;
        const [l1, l2] = EYES[id];
        const eye = this.shadeUniforms.uEye.value[i].set(
          (P[l1 * 3] + P[l2 * 3]) / 2, (P[l1 * 3 + 1] + P[l2 * 3 + 1]) / 2, (P[l1 * 3 + 2] + P[l2 * 3 + 2]) / 2);
        const side = Math.sign(eye.x - frame.mid) || (i === 0 ? 1 : -1);
        const spotR = Math.max(0.05, c.spotMax * 2 * frame.halfW * (0.25 + 0.75 * smooth(spotK)));
        this.shadeUniforms.uEyeP.value[i].set(side, spotR, spotK > 0 ? spotA : 0, 0);
        if (spotK > 0 && spotA > 0.005 && dark < c.deadOpacity - 0.01) shadeOn = true;
        this.panelUniforms.uDark.value.setComponent(i, dark);
        this.panelUniforms.uSide.value.setComponent(i, side);
        if (dark > 0.005) panelOn = true;
        this._eyeSide[i] = side;
      }

      // --- flou (élément HTML qui suit la moitié du visage)
      const el = this.overlays?.[id];
      if (!el) return;
      const blur = this.blurEnabled ? c.blurMax * Math.pow(s.k, 0.8) * (1 - s.dead) : 0;
      const haze = this.blurEnabled ? 0 : 0.3 * s.k * (1 - s.dead); // sans flou : voile gris
      const on = tracked && frame && (blur > 0.3 || haze > 0.005);
      this._css(el, 'visibility', on ? 'visible' : 'hidden');
      if (!on) return;
      if (blur > 0.3) blurActive = true;
      const f = blur > 0.3 ? `blur(${blur.toFixed(1)}px)` : 'none';
      this._css(el, 'backdropFilter', f);
      this._css(el, 'webkitBackdropFilter', f);
      this._css(el, 'background', haze > 0.005 ? `rgba(140,140,140,${haze.toFixed(3)})` : 'none');
      this._placeBlur(el, frame, this._eyeSide[i]);
    });

    if (this.shade) {
      this.shade.visible = shadeOn;
      if (shadeOn) {
        this._updateShadeGeometry(frame.P, frame.halfW);
        this.shadeUniforms.uMidX.value  = frame.mid;
        this.shadeUniforms.uHalfW.value = frame.halfW;
      }
      // Panneau : centré sur l'axe du visage, à la profondeur des yeux
      // (peu de décalage quand la tête tourne)
      this.panel.visible = panelOn;
      if (panelOn) {
        const P = frame.P, z = (i) => P[i * 3 + 2], y = (i) => P[i * 3 + 1];
        this.panel.position.set(frame.mid, (y(10) + y(152)) / 2, (z(168) + z(EYES.LEFT_EYE[0]) + z(EYES.RIGHT_EYE[0])) / 3);
        this.panelUniforms.uHalfW.value = frame.halfW;
      }
    }
    this._watchFps(dt, blurActive);
  }

  /** Ellipse floue posée sur la moitié du visage : boîte écran des points de cette moitié. */
  _placeBlur(el, frame, side) {
    const { P, mid, halfW } = frame;
    const vp = this.viewport();
    const m = this.faceMesh.matrixWorld;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const v of this._loop) {
      if ((P[v * 3] - mid) * side < -0.05 * halfW) continue; // l'autre moitié
      _v.set(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]).applyMatrix4(m).project(this.camera);
      const sx = vp.left + (_v.x + 1) / 2 * vp.width;
      const sy = vp.top + (1 - _v.y) / 2 * vp.height;
      if (sx < x0) x0 = sx; if (sx > x1) x1 = sx;
      if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
    }
    if (!Number.isFinite(x0)) return;
    // un peu plus grand que la moitié : l'ellipse aux bords doux la couvre
    const w = (x1 - x0) * 1.35, h = (y1 - y0) * 1.2;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    this._css(el, 'width', `${Math.round(w)}px`);
    this._css(el, 'height', `${Math.round(h)}px`);
    this._css(el, 'transform', `translate(${Math.round(cx - w / 2)}px, ${Math.round(cy - h / 2)}px)`);
  }

  /** N'écrit le style que s'il change (pas de recalcul CSS inutile). */
  _css(el, prop, value) {
    let cache = this._cssCache.get(el);
    if (!cache) this._cssCache.set(el, cache = {});
    if (cache[prop] === value) return;
    cache[prop] = value;
    el.style[prop] = value;
  }

  /** Le flou coûte cher : coupé (remplacé par un voile gris) si les FPS chutent. */
  _watchFps(dt, blurActive) {
    if (!this.blurEnabled || !blurActive) { this._perf.t = 0; this._perf.frames = 0; return; }
    this._perf.t += dt;
    this._perf.frames++;
    if (this._perf.t < FPS_CHECK_S) return;
    const fps = this._perf.frames / this._perf.t;
    this._perf.t = 0; this._perf.frames = 0;
    if (fps < FPS_MIN) {
      this.blurEnabled = false;
      console.warn(`[BMAD] Flou des yeux coupé (${fps.toFixed(0)} fps) : voile à la place`);
      this.onBlurDisabled?.();
    }
  }

  // -------------------------------------------------------
  // Bouche : nuage nauséabond
  // -------------------------------------------------------

  _buildCloud() {
    const c = this.cfg.mouth;
    const tex = OrganFxSystem._puffTexture();
    this.cloud = new THREE.Group();
    this.cloud.visible = false;
    this.puffs = [];
    const n = c.puffs ?? 9;
    const cols = 3, rows = Math.ceil(n / cols);
    for (let i = 0; i < n; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex, color: c.color, transparent: true, opacity: 0, depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.renderOrder = 5;
      this.cloud.add(sp);
      this.puffs.push({
        sprite: sp,
        phase:  (i / n + Math.random() * 0.08) % 1,
        lateral: ((i * 5) % n) / Math.max(1, n - 1) * 2 - 1, // réparti, pas dans l'ordre
        speed:  0.07 + Math.random() * 0.05,
        spin:   (Math.random() - 0.5) * 0.6,
        // place dans la grille qui masque le bas du visage (bouche détruite)
        gx: (i % cols) / (cols - 1) * 2 - 1,
        gy: Math.floor(i / cols) / Math.max(1, rows - 1),
      });
    }
    // Bouche détruite : voile dense (ellipse opaque aux bords doux) sous les
    // bouffées, pour que le bas du visage soit vraiment masqué
    this.fog = new THREE.Sprite(new THREE.SpriteMaterial({
      map: OrganFxSystem._fogTexture(), color: c.deadColor ?? c.color,
      transparent: true, opacity: 0, depthWrite: false,
    }));
    this.fog.renderOrder = 4;
    this.cloud.add(this.fog);
    this.group.add(this.cloud);
  }

  _updateCloud(s) {
    const c = this.cfg.mouth;
    const k = s?.k ?? 0, d = s?.dead ?? 0;
    this.cloud.visible = k > 0.01 || d > 0.01;
    if (!this.cloud.visible) return;
    if (!this._lm(LM.mouth, _a)) return;
    const mouth = _a;
    const chinOk  = !!this._lm(LM.chin, _b);
    const chinY   = chinOk ? _b.y : mouth.y - 0.35;
    const left    = this._lm(LM.mouthL, _t) ? _t.x : mouth.x - 0.16;
    const right   = this._lm(LM.mouthR, _t) ? _t.x : mouth.x + 0.16;
    const midX    = (left + right) / 2;
    const halfW   = (right - left) / 2 + 0.06;

    this.fog.visible = d > 0.01;
    if (this.fog.visible) {
      const top = mouth.y + 0.05, bottom = chinY - 0.02;
      this.fog.position.set(midX, (top + bottom) / 2, mouth.z + 0.085);
      this.fog.scale.set(halfW * 2.4, (top - bottom) * 1.5, 1);
      this.fog.material.opacity = c.deadOpacity * d;
    }

    const n = this.puffs.length;
    const visibleCount = Math.ceil(n * Math.max(0.35 + 0.65 * k, d));
    const rise   = 0.04 + 0.16 * k;           // le nuage monte vers la bouche puis le nez
    const spread = 0.05 + 0.09 * k;
    const size0  = 0.05 + 0.08 * k;
    const op0    = c.maxOpacity * (0.4 + 0.6 * k);

    this.puffs.forEach((p, i) => {
      const sp = p.sprite;
      sp.visible = i < visibleCount;
      if (!sp.visible) return;

      // Bouffée qui monte, grossit et s'estompe, en boucle
      const u = (this.time * p.speed + p.phase) % 1;
      const env = Math.pow(Math.sin(Math.PI * u), 0.7);
      _v.set(
        mouth.x + p.lateral * spread + 0.012 * Math.sin(this.time * 0.9 + p.phase * 6),
        mouth.y - 0.07 + u * rise,
        mouth.z + 0.07,
      );
      let size = size0 * (0.8 + 0.6 * u);
      let op   = op0 * env;

      // Bouche détruite : les bouffées se figent en un nuage dense sur le bas du visage
      if (d > 0.001) {
        _w.set(
          midX + p.gx * halfW * 0.8 + 0.01 * Math.sin(this.time * 0.5 + p.phase * 6),
          mouth.y + 0.03 - p.gy * (mouth.y + 0.03 - (chinY + 0.04)),
          mouth.z + 0.09,
        );
        _v.lerp(_w, d);
        size += (0.26 - size) * d;
        op   += (c.deadOpacity - op) * d;
      }
      sp.position.copy(_v);
      sp.scale.set(size, size, 1);
      sp.material.opacity = op;
      sp.material.rotation = p.spin * this.time;
    });
  }

  /** Texture de bouffée : quelques disques flous superposés (blanc, teinté par le matériau). */
  static _puffTexture() {
    const S = 128;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d');
    const blobs = [[64, 70, 46], [44, 60, 30], [84, 58, 32], [62, 44, 30], [70, 84, 30]];
    for (const [x, y, r] of blobs) {
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, 'rgba(255,255,255,0.55)');
      grad.addColorStop(0.6, 'rgba(255,255,255,0.3)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** Texture du voile : opaque au centre, bords très doux. */
  static _fogTexture() {
    const S = 128;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d');
    const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.55, 'rgba(255,255,255,1)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, S, S);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // -------------------------------------------------------
  // Nez : cascade façon dessin animé + toboggan
  // -------------------------------------------------------

  _buildDrips() {
    const c = this.cfg.nose;
    const base = new THREE.Color(c.colors?.[c.fluid] ?? 0xc0121e);
    const snot = c.fluid === 'snot';
    const flat = (color, opacity, order) => {
      const m = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
      });
      return { m, order };
    };
    // contour sombre, corps, reflet clair : lisible sur toutes les peaux
    this.flowMats = {
      outline:   flat(base.clone().multiplyScalar(0.35), snot ? 0.85 : 1, 6),
      body:      flat(base, snot ? 0.88 : 1, 7),
      highlight: flat(base.clone().lerp(new THREE.Color(0xffffff), 0.6), 0.75, 8),
    };
    const dropGeo = new THREE.SphereGeometry(1, 14, 10);
    const ribbon = (key) => {
      const n = FLOW_SEGMENTS;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * 2 * 3), 3));
      const idx = [];
      for (let j = 0; j < n; j++) idx.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 2, j * 2 + 1, j * 2 + 3);
      geo.setIndex(idx);
      const { m, order } = this.flowMats[key];
      const mesh = new THREE.Mesh(geo, m);
      mesh.renderOrder = order;
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.group.add(mesh);
      return mesh;
    };
    this.drips = ['L', 'R'].map((side, i) => {
      const end = new THREE.Mesh(dropGeo, this.flowMats.body.m);
      end.renderOrder = 7;
      const endRim = new THREE.Mesh(dropGeo, this.flowMats.outline.m);
      endRim.renderOrder = 6;
      this.group.add(end, endRim);
      end.visible = endRim.visible = false;
      const drops = Array.from({ length: DROP_POOL }, () => {
        const m = new THREE.Mesh(dropGeo, this.flowMats.body.m.clone());
        m.renderOrder = 7;
        m.visible = false;
        this.group.add(m);
        return { mesh: m, t: 0, active: false, start: new THREE.Vector3(), r: 0 };
      });
      return {
        side, lead: i === 0, // la narine gauche coule la première, la droite suit
        cfg: NOSE_PATH[side],
        outline: ribbon('outline'), body: ribbon('body'), highlight: ribbon('highlight'),
        end, endRim, drops, nextDrop: 0.2 + i * 0.3,
        ctrl:    Array.from({ length: NOSE_PATH[side].path.length + 1 }, () => new THREE.Vector3()),
        samples: Array.from({ length: FLOW_SAMPLES + 1 }, () => new THREE.Vector3()),
        cum:     new Float32Array(FLOW_SAMPLES + 1),
        center:  Array.from({ length: FLOW_SEGMENTS + 1 }, () => new THREE.Vector3()),
        halfWidth: 0, active: false,
      };
    });
  }

  /** Catmull-Rom uniforme sur les points de contrôle → échantillons + longueurs cumulées. */
  static _sampleFlow(dr) {
    const P = dr.ctrl, n = P.length - 1;
    for (let i = 0; i <= FLOW_SAMPLES; i++) {
      const u = (i / FLOW_SAMPLES) * n;
      const seg = Math.min(n - 1, Math.floor(u)), t = u - seg;
      const p0 = P[Math.max(0, seg - 1)], p1 = P[seg], p2 = P[seg + 1], p3 = P[Math.min(n, seg + 2)];
      const t2 = t * t, t3 = t2 * t;
      const out = dr.samples[i];
      for (const k of ['x', 'y', 'z']) {
        out[k] = 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2
          + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
      }
      dr.cum[i] = i === 0 ? 0 : dr.cum[i - 1] + out.distanceTo(dr.samples[i - 1]);
    }
  }

  /** Point à la fraction f (0..1) de la longueur de la courbe. */
  static _flowAt(dr, f, out) {
    const total = dr.cum[FLOW_SAMPLES];
    const target = Math.max(0, Math.min(1, f)) * total;
    let i = 1;
    while (i < FLOW_SAMPLES && dr.cum[i] < target) i++;
    const a = dr.cum[i - 1], b = dr.cum[i];
    return out.lerpVectors(dr.samples[i - 1], dr.samples[i], b > a ? (target - a) / (b - a) : 0);
  }

  /** Remplit un ruban le long de la ligne centrale (largeur par point, décalage latéral). */
  static _fillRibbon(mesh, center, halfW, shift = 0) {
    const arr = mesh.geometry.attributes.position.array;
    const n = center.length - 1;
    for (let j = 0; j <= n; j++) {
      const a = center[j], b = center[Math.min(n, j + 1)], p = center[Math.max(0, j - 1)];
      _w.subVectors(b, p);
      if (_w.lengthSq() < 1e-12) _w.set(0, -1, 0);
      _w.cross(_FWD).normalize();
      const h = halfW[j], o = shift * h;
      arr[j * 6]     = a.x + _w.x * (o - h); arr[j * 6 + 1] = a.y + _w.y * (o - h); arr[j * 6 + 2] = a.z + 0.0005;
      arr[j * 6 + 3] = a.x + _w.x * (o + h); arr[j * 6 + 4] = a.y + _w.y * (o + h); arr[j * 6 + 5] = a.z + 0.0005;
    }
    mesh.geometry.attributes.position.needsUpdate = true;
    mesh.geometry.computeBoundingSphere();
  }

  _updateDrips(dt, s) {
    const c = this.cfg.nose;
    const k = s?.k ?? 0, d = s?.dead ?? 0;
    const maxW = c.width ?? 0.04;
    this._halfW ??= new Float32Array(FLOW_SEGMENTS + 1);
    this._hlW   ??= new Float32Array(FLOW_SEGMENTS + 1);

    for (const dr of this.drips) {
      // Narine de tête dès le palier léger ; l'autre suit au palier fort
      const kk = dr.lead ? k : clamp01((k - 0.3) / 0.7);
      const amount = Math.max(kk, d);
      // Longueur : jusqu'à la lèvre (60→30 %), puis jusqu'au menton (30→0 %)
      const L = Math.max(kk <= 0 ? 0 : 0.1 + 0.9 * kk, d);
      const on = L > 0.01;
      dr.active = on;
      dr.outline.visible = dr.body.visible = dr.highlight.visible = dr.end.visible = dr.endRim.visible = on;
      if (!on) { dr.drops.forEach(q => { q.active = false; q.mesh.visible = false; }); continue; }

      // Points de contrôle (repère faceAnchor), décollés de la peau
      const P = dr.ctrl;
      if (!this._lm(dr.cfg.base, P[0]) || !this._lm(dr.cfg.wing, _t)) continue;
      P[0].lerp(_t, 0.35).addScaledVector(_FWD, FLOW_LIFT * 0.5);
      let ok = true;
      dr.cfg.path.forEach((idx, i) => {
        if (!this._lm(idx, P[i + 1])) ok = false;
        else P[i + 1].addScaledVector(_FWD, FLOW_LIFT);
      });
      if (!ok) continue;
      OrganFxSystem._sampleFlow(dr);

      // Ligne centrale + largeur : fine à la narine, bouillons qui descendent
      const W = maxW * (0.35 + 0.65 * amount);
      const speed = 5 + 4 * d;
      const n = FLOW_SEGMENTS;
      for (let j = 0; j <= n; j++) {
        const f = j / n;
        OrganFxSystem._flowAt(dr, f * L, dr.center[j]);
        const arc = f * L * dr.cum[FLOW_SAMPLES];
        const taper = Math.min(1, 0.35 + f * 5) * (1 - 0.35 * Math.pow(f, 6));
        const glug = 1 + 0.22 * Math.sin(arc * 55 - this.time * speed + (dr.lead ? 0 : 1.3));
        this._halfW[j] = 0.5 * W * taper * glug;
        this._hlW[j]   = f > 0.06 && f < 0.94 ? this._halfW[j] * 0.22 : 0;
      }
      dr.halfWidth = 0.5 * W;
      OrganFxSystem._fillRibbon(dr.body, dr.center, this._halfW);
      for (let j = 0; j <= n; j++) this._halfW[j] = this._halfW[j] * 1.3 + 0.002;
      OrganFxSystem._fillRibbon(dr.outline, dr.center, this._halfW);
      OrganFxSystem._fillRibbon(dr.highlight, dr.center, this._hlW, dr.lead ? 2.2 : -2.2);

      // Bout de la coulée : grosse goutte qui palpite
      const tip = dr.center[n];
      const r = W * (0.62 + 0.1 * Math.sin(this.time * 4 + (dr.lead ? 0 : 1.7)));
      dr.end.position.copy(tip).addScaledVector(_FWD, 0.003);
      dr.end.position.y -= r * 0.35;
      dr.end.scale.set(r, r * 1.3, r * 0.6);
      dr.endRim.position.copy(dr.end.position).addScaledVector(_FWD, -0.001);
      dr.endRim.scale.set(r * 1.22 + 0.002, r * 1.3 * 1.18 + 0.002, r * 0.6);

      // Coulée arrivée au menton : des gouttes tombent
      const flowing = L >= 0.999;
      dr.nextDrop -= dt;
      if (flowing && dr.nextDrop <= 0) {
        const q = dr.drops.find(x => !x.active);
        if (q) { q.active = true; q.t = 0; q.start.copy(dr.end.position); q.r = r * 0.75; }
        dr.nextDrop = (d > 0.5 ? 0.3 : 0.6) + Math.random() * 0.35;
      }
      for (const q of dr.drops) {
        if (!q.active) { q.mesh.visible = false; continue; }
        q.t += dt;
        const fall = 0.5 * DROP_GRAVITY * q.t * q.t;
        if (fall > DROP_FALL) { q.active = false; q.mesh.visible = false; continue; }
        q.mesh.visible = true;
        q.mesh.position.copy(q.start);
        q.mesh.position.y -= fall;
        q.mesh.scale.set(q.r, q.r * 1.5, q.r * 0.7);
        q.mesh.material.opacity = this.flowMats.body.m.opacity * (1 - fall / DROP_FALL);
      }
    }
  }

  /**
   * TOBOGGAN : les rampants qui marchent dans la coulée vont plus vite vers
   * leur organe (`slideFactor`, consommé par Enemy à l'image suivante).
   * Appelé par GameManager pendant le jeu (pas en pause).
   * @param {import('../entities/Enemy.js').Enemy[]} enemies
   */
  applySlide(enemies) {
    const boost = this.cfg.nose.slide ?? 1.8;
    if (boost === 1 || !this.drips?.some(dr => dr.active)) return;
    for (const e of enemies) {
      if (!e.alive || e.isFlyer) continue;
      const p = e.groundPos;
      for (const dr of this.drips) {
        if (!dr.active) continue;
        const reach = dr.halfWidth + 0.02;
        if (OrganFxSystem._distToPolyline(p, dr.center) <= reach) { e.slideFactor = boost; break; }
      }
    }
  }

  /**
   * Distance VUE DE FACE (x, y du repère visage) : les rampants marchent sur
   * l'occluder, en retrait du vrai visage, alors que la coulée est posée sur
   * les landmarks. Vus de face, ils se superposent : c'est ce que voit le joueur.
   */
  static _distToPolyline(p, pts) {
    let best = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b.x - a.x, dy = b.y - a.y;
      const len2 = dx * dx + dy * dy;
      const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
      const dd = Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
      if (dd < best) best = dd;
    }
    return best;
  }

  // -------------------------------------------------------

  dispose() {
    this.group.parent?.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { o.material.map?.dispose?.(); o.material.dispose(); }
    });
    if (this.shade) {
      this.shade.parent?.remove(this.shade);
      this.shadeGeo.dispose();
      this.shade.children.forEach(m => m.material.dispose());
      this.panel.parent?.remove(this.panel);
      this.panel.geometry.dispose();
      this.panel.material.dispose();
    }
    for (const el of Object.values(this.overlays ?? {})) {
      if (!el) continue;
      el.style.visibility = 'hidden';
      el.style.background = 'none';
      el.style.backdropFilter = el.style.webkitBackdropFilter = 'none';
    }
  }
}
