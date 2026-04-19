// ============================================================
// AssetLoader — chargement des assets GLB / textures
//
// Centralise tout ce qui part en réseau pour pouvoir cacher,
// précharger, et afficher la progression depuis un seul endroit.
// ============================================================

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// URL officielle du HeadOccluder fourni par MindAR (mesh tête low-poly).
// Confirmée par le user, version pinnée à 1.2.5 pour reproductibilité.
export const HEAD_OCCLUDER_URL =
  'https://cdn.jsdelivr.net/gh/hiukim/mind-ar-js@1.2.5/examples/face-tracking/assets/sparkar/headOccluder.glb';

export class AssetLoader {
  constructor() {
    this.gltfLoader = new GLTFLoader();
    this.cache = new Map();   // url -> GLTF
  }

  /**
   * Charge un GLB et met en cache. Renvoie le résultat brut GLTF.
   * @param {string} url
   */
  async loadGLB(url) {
    if (this.cache.has(url)) return this.cache.get(url);
    const gltf = await this.gltfLoader.loadAsync(url);
    this.cache.set(url, gltf);
    return gltf;
  }

  /**
   * Charge le HeadOccluder MindAR et applique le matériau "occluder" :
   *   - colorWrite: false  → invisible à l'écran
   *   - depthWrite: true   → écrit dans le z-buffer, donc masque ce qui est derrière
   *
   * Résultat : la tête est invisible mais bloque les ennemis qui passeraient
   * "à l'intérieur" du crâne. Indispensable pour l'effet AR convaincant.
   *
   * @param {Object} [opts]
   * @param {boolean} [opts.debug=false]  Si true, le mesh est rendu en wireframe vert
   *                                       (utile pour vérifier l'alignement).
   * @returns {Promise<THREE.Group>}
   */
  async loadHeadOccluder({ debug = false } = {}) {
    const gltf = await this.loadGLB(HEAD_OCCLUDER_URL);

    // Clone : sinon le cache renvoie la même instance qu'on ne pourrait pas
    // ajouter à plusieurs scènes. Ici on n'a qu'une scène, mais c'est plus sûr.
    const root = gltf.scene.clone(true);

    root.traverse((child) => {
      if (!child.isMesh) return;

      if (debug) {
        // Debug : mesh visible en vert wireframe → on voit l'alignement face
        child.material = new THREE.MeshBasicMaterial({
          color: 0x00ff00,
          wireframe: true,
          transparent: true,
          opacity: 0.5,
          depthWrite: true,
        });
      } else {
        // Production : invisible mais bloquant
        child.material = new THREE.MeshBasicMaterial({
          colorWrite: false,
          depthWrite: true,
          depthTest: true,
        });
      }

      // Optimisation raycast : précompute la bounding box de la geometry
      child.geometry.computeBoundingBox();
      child.geometry.computeBoundingSphere();

      // Le HeadOccluder doit être rendu en PREMIER pour que son depth soit
      // déjà écrit quand les autres meshes (ennemis, tours) testent leur z.
      child.renderOrder = -1;
    });

    return root;
  }
}
