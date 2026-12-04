// ============================================================
// debug-landmarks.js — DEBUG ABSOLU pour MindAR FaceMesh
// Toggle avec H
// ============================================================

import * as THREE from 'three';

let debugGroup = null;
let isDebugVisible = false;
let debugObjects = []; // { sphere, sprite, index }
let mindarFaceRef = null;
let sceneRef = null;
let cameraRef = null;
let rendererRef = null;

// --- UTILS ---

function createTextTexture(text, color = '#00ff00') {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const fontSize = 128; // Gros pour lisibilité
  ctx.font = `bold ${fontSize}px monospace`;
  const metrics = ctx.measureText(text);
  canvas.width = metrics.width + 20;
  canvas.height = fontSize + 20;
  ctx.font = `bold ${fontSize}px monospace`;
  ctx.fillStyle = color;
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 8;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.strokeText(text, canvas.width / 2, canvas.height / 2);
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

// --- INITIALISATION ---

export function initDebugLandmarks(mindarFace, scene, camera, renderer) {
  mindarFaceRef = mindarFace;
  sceneRef = scene;
  cameraRef = camera;
  rendererRef = renderer;

  debugGroup = new THREE.Group();
  debugGroup.name = 'DEBUG_LANDMARKS_GROUP';

  // On crée 468 marqueurs (sphère + texte)
  for (let i = 0; i < 468; i++) {
    const group = new THREE.Group();
    
    // 1. Sphère rouge (impossible à manquer)
    const sphereGeo = new THREE.SphereGeometry(0.008, 8, 8);
    const sphereMat = new THREE.MeshBasicMaterial({ 
      color: i < 10 ? 0xff0000 : 0xffaa00,
      depthTest: false,
      depthWrite: false,
    });
    const sphere = new THREE.Mesh(sphereGeo, sphereMat);
    group.add(sphere);

    // 2. Sprite avec le numéro
    const spriteMat = new THREE.SpriteMaterial({
      map: createTextTexture(i.toString(), i < 10 ? '#ff0000' : '#00ff00'),
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.95,
    });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(0.04, 0.04, 1); // Plus gros
    sprite.position.y = 0.015; // Au-dessus de la sphère
    group.add(sprite);

    group.visible = false;
    group.userData.landmarkIndex = i;
    
    debugObjects.push({ group, sphere, sprite, index: i });
    debugGroup.add(group);
  }

  // STRATÉGIE A : On attache au mesh du visage (il suivra les mouvements)
  if (mindarFace && mindarFace.mesh) {
    mindarFace.mesh.add(debugGroup);
    console.log('[BMAD] Debug attaché à mindarFace.mesh');
  } 
  // STRATÉGIE B : Fallback sur la scène racine
  else if (scene) {
    scene.add(debugGroup);
    console.warn('[BMAD] mindarFace.mesh non trouvé, debug attaché à la scène racine');
  }

  // Écouteur clavier
  window.addEventListener('keydown', (e) => {
    if (e.key === 'h' || e.key === 'H') {
      toggleDebug();
    }
  });

  console.log('[BMAD] Debug landmarks initialisé (468 points). Appuie sur H.');
}

export function toggleDebug() {
  isDebugVisible = !isDebugVisible;
  debugObjects.forEach(obj => {
    obj.group.visible = isDebugVisible;
  });
  console.log(`[BMAD] landmark debug = ${isDebugVisible}`);
}

export function toggleLandmarkLabels(visible) {
  isDebugVisible = visible;
  debugObjects.forEach(obj => {
    obj.group.visible = visible;
  });
}

// --- MISE À JOUR (à appeler dans ta boucle animate) ---

export function updateDebugLandmarks() {
  if (!isDebugVisible) return;

  const mesh = mindarFaceRef?.mesh;
  
  // Vérifie que le mesh existe et a une géométrie
  if (!mesh || !mesh.geometry) {
    console.warn('[BMAD] mesh ou mesh.geometry indisponible');
    return;
  }

  const positions = mesh.geometry.attributes.position;
  
  if (!positions || positions.count === 0) {
    console.warn('[BMAD] Pas de données de position dans la géométrie');
    return;
  }

  // Mise à jour des positions locales
  // MindAR met à jour le buffer geometry à chaque frame
  for (let i = 0; i < 468; i++) {
    if (i >= positions.count) break;
    
    const obj = debugObjects[i];
    if (!obj) continue;

    const x = positions.getX(i);
    const y = positions.getY(i);
    const z = positions.getZ(i);

    obj.group.position.set(x, y, z);
  }

  // Si le debugGroup est dans la scène (pas parenté au mesh), 
  // il faut aussi copier la transform du mesh
  if (debugGroup.parent !== mesh && mesh.matrixWorld) {
    debugGroup.position.setFromMatrixPosition(mesh.matrixWorld);
    debugGroup.quaternion.setFromRotationMatrix(mesh.matrixWorld);
    debugGroup.scale.setFromMatrixScale(mesh.matrixWorld);
  }
}

// --- OVERLAY 2D FALLBACK (si le 3D ne marche vraiment pas) ---
// À activer si tu ne vois toujours rien

let overlayCanvas = null;
let overlayCtx = null;

export function initDebugOverlay2D(videoElement) {
  overlayCanvas = document.createElement('canvas');
  overlayCanvas.style.position = 'absolute';
  overlayCanvas.style.top = '0';
  overlayCanvas.style.left = '0';
  overlayCanvas.style.pointerEvents = 'none';
  overlayCanvas.style.zIndex = '9999';
  document.body.appendChild(overlayCanvas);
  overlayCtx = overlayCanvas.getContext('2d');
  
  function resize() {
    overlayCanvas.width = window.innerWidth;
    overlayCanvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);
}

export function updateDebugOverlay2D(landmarks) {
  if (!isDebugVisible || !overlayCtx || !landmarks) return;
  
  overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
  overlayCtx.font = '12px monospace';
  overlayCtx.fillStyle = 'lime';
  
  // landmarks = tableau de {x, y, z} en coordonnées normalisées [0,1]
  // ou directement les points 3D projetés
  for (let i = 0; i < landmarks.length; i++) {
    const lm = landmarks[i];
    // Si coordonnées normalisées MediaPipe :
    const sx = lm.x * overlayCanvas.width;
    const sy = lm.y * overlayCanvas.height;
    
    overlayCtx.fillText(i.toString(), sx, sy);
    
    // Met en évidence tes organes
    if ([116, 345, 4, 13].includes(i)) {
      overlayCtx.beginPath();
      overlayCtx.arc(sx, sy, 8, 0, Math.PI * 2);
      overlayCtx.strokeStyle = 'red';
      overlayCtx.lineWidth = 2;
      overlayCtx.stroke();
    }
  }
}