// ============================================================
// debug-landmarks.js — Affiche les indices des landmarks
// Toggle avec la touche H
// ============================================================

import * as THREE from 'three';

let debugGroup = null;
let isDebugVisible = false;
let landmarkSprites = [];
let mindarFaceRef = null;

// Crée une texture de texte pour un sprite
function createTextTexture(text, color = '#00ff00') {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const fontSize = 64;
  ctx.font = `bold ${fontSize}px monospace`;
  
  const metrics = ctx.measureText(text);
  canvas.width = metrics.width + 10;
  canvas.height = fontSize + 10;
  
  ctx.font = `bold ${fontSize}px monospace`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 5, canvas.height / 2);
  
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

// Initialise le système de debug
export function initDebugLandmarks(mindarFace) {
  mindarFaceRef = mindarFace;
  
  // Groupe contenant tous les labels
  debugGroup = new THREE.Group();
  
  // On crée 468 sprites (MediaPipe FaceMesh = 468 landmarks)
  // On les cache au départ et on les met à jour chaque frame
  for (let i = 0; i < 468; i++) {
    const material = new THREE.SpriteMaterial({
      map: createTextTexture(i.toString(), i < 10 ? '#ff0000' : '#00ff00'),
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.9,
    });
    
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(0.015, 0.015, 1); // Ajuste selon ton échelle
    sprite.visible = false;
    sprite.userData.landmarkIndex = i;
    
    landmarkSprites.push(sprite);
    debugGroup.add(sprite);
  }
  
  // Ajoute le groupe à la scène AR (attaché au faceMesh pour suivre le visage)
  // Si ton faceMesh est accessible via mindarFace.mesh :
  if (mindarFace.mesh) {
    mindarFace.mesh.add(debugGroup);
  } else {
    // Fallback : ajoute à la scène principale
    console.warn('mindarFace.mesh non trouvé, ajout à la scène racine');
  }
  
  // Écouteur clavier
  window.addEventListener('keydown', (e) => {
    if (e.key === 'h' || e.key === 'H') {
      toggleDebug();
    }
  });
  
  console.log('Debug landmarks initialisé. Appuie sur H pour afficher/masquer.');
}

// Active/désactive l'affichage
export function toggleDebug() {
  isDebugVisible = !isDebugVisible;
  landmarkSprites.forEach(sprite => {
    sprite.visible = isDebugVisible;
  });
  console.log(`Debug landmarks: ${isDebugVisible ? 'ON' : 'OFF'}`);
}

// Mets à jour les positions des sprites (à appeler dans ta boucle animate/render)
export function updateDebugLandmarks() {
  if (!isDebugVisible || !mindarFaceRef) return;
  
  // Récupère les positions des landmarks
  // Selon ta version de MindAR, les landmarks peuvent être accessibles différemment :
  
  // Option A : via mindarFace.mesh.geometry.attributes.position (Three.js BufferGeometry)
  const mesh = mindarFaceRef.mesh;
  if (mesh && mesh.geometry && mesh.geometry.attributes.position) {
    const positions = mesh.geometry.attributes.position.array;
    
    for (let i = 0; i < 468; i++) {
      const sprite = landmarkSprites[i];
      if (i * 3 + 2 < positions.length) {
        sprite.position.set(
          positions[i * 3],
          positions[i * 3 + 1],
          positions[i * 3 + 2]
        );
      }
    }
  }
  
  // Option B (si tu utilises MediaPipe directement) :
  // const landmarks = mindarFaceRef.landmarks; // ou results.multiFaceLandmarks[0]
  // if (landmarks) {
  //   for (let i = 0; i < landmarks.length; i++) {
  //     const { x, y, z } = landmarks[i];
  //     // Convertir selon ton système de coordonnées
  //     landmarkSprites[i].position.set(x, y, z);
  //   }
  // }
}

// Nettoyage
export function disposeDebugLandmarks() {
  landmarkSprites.forEach(sprite => {
    sprite.material.map.dispose();
    sprite.material.dispose();
  });
  landmarkSprites = [];
  if (debugGroup && debugGroup.parent) {
    debugGroup.parent.remove(debugGroup);
  }
}
