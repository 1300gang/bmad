# Story A.2 - HeadOccluder Setup & Alignment

**Epic:** A - Core Foundation  
**Priority:** P0 (Bloquant)  
**Estimate:** 3 hours

## User Story
As a **Developer**,  
I want to **load and align an invisible 3D head mesh (headOccluder) with the MindAR face tracking**,  
So that **game objects can collide with the face surface and be properly occluded when behind the head**.

## Acceptance Criteria
- [ ] AC1: `headOccluder.glb` loads successfully via GLTFLoader
- [ ] AC2: HeadOccluder is invisible (colorWrite: false, depthWrite: true)
- [ ] AC3: Objects placed behind the head are properly masked (not rendered)
- [ ] AC4: HeadOccluder mesh is low-poly (< 1000 triangles) for performance
- [ ] AC5: Raycaster can successfully detect intersections with the occluder surface
- [ ] AC6: HeadOccluder follows face tracking perfectly (aligned to anchor)

## Tasks

### Asset Preparation
- [ ] Create or source a low-poly head model (< 1000 tris)
  - Option A: Use Blender to create simplified head mesh
  - Option B: Use MakeHuman and decimate to 800 triangles
- [ ] Export as `.glb` with Draco compression
- [ ] Test file size (target: < 100KB)
- [ ] Place in `/public/assets/models/headOccluder.glb`

### AssetLoader Implementation
- [ ] Create `AssetLoader.js` module:
  ```javascript
  import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader';
  
  class AssetLoader {
    constructor() {
      this.loader = new GLTFLoader();
      this.cache = new Map(); // Cache loaded models
    }
    
    async loadGLB(path) {
      if (this.cache.has(path)) return this.cache.get(path);
      // ... implementation
    }
  }
  ```
- [ ] Add loading progress callback for UI feedback
- [ ] Add error handling for missing files

### HeadOccluder Material Setup
- [ ] Configure special occluder material:
  ```javascript
  const occluderMaterial = new THREE.MeshBasicMaterial({
    colorWrite: false,    // Don't write color (invisible)
    depthWrite: true,     // DO write depth (masks objects)
    depthTest: true
  });
  ```
- [ ] Apply material to all meshes in headOccluder model
- [ ] Verify Z-fighting doesn't occur with face mesh

### Alignment & Anchoring
- [ ] Attach headOccluder to MindAR face anchor (index 1 - nose tip)
- [ ] Fine-tune position/scale to match face dimensions:
  - [ ] Test with different face sizes (calibration)
  - [ ] Add optional scale multiplier (default: 1.0)
- [ ] Verify alignment using debug wireframe mode (toggle with key press)

### Raycast Testing
- [ ] Add test spheres at known surface points (forehead, cheeks, chin)
- [ ] Verify Raycaster detects intersection with occluder
- [ ] Log intersection point coordinates to console
- [ ] Visual debug: Draw small markers at raycast hit points

## Dev Notes

### GLTFLoader Setup
```javascript
// AssetLoader.js
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

export class AssetLoader {
  constructor() {
    this.gltfLoader = new GLTFLoader();
    
    // Optional: Draco compression support
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('/draco/');
    this.gltfLoader.setDRACOLoader(dracoLoader);
  }
  
  async loadHeadOccluder() {
    const gltf = await this.gltfLoader.loadAsync('/assets/models/headOccluder.glb');
    const model = gltf.scene;
    
    // Apply occluder material to all children
    model.traverse((child) => {
      if (child.isMesh) {
        child.material = new THREE.MeshBasicMaterial({
          colorWrite: false,
          depthWrite: true
        });
      }
    });
    
    return model;
  }
}
```

### Raycast Validation
```javascript
// Test raycasting from enemy position to face center
const raycaster = new THREE.Raycaster();
const origin = new THREE.Vector3(0, 0, -0.5); // Behind head
const direction = new THREE.Vector3(0, 0, 0).sub(origin).normalize();

raycaster.set(origin, direction);
const intersects = raycaster.intersectObject(headOccluder, true);

if (intersects.length > 0) {
  console.log('Hit point:', intersects[0].point);
  console.log('Distance:', intersects[0].distance);
}
```

### Common Issues & Solutions
- **Issue**: HeadOccluder too large/small
  - **Solution**: Add scale factor in config, test with multiple face sizes
- **Issue**: Z-fighting with face tracking mesh
  - **Solution**: Offset headOccluder slightly forward (z: +0.001)
- **Issue**: Raycast misses surface
  - **Solution**: Ensure mesh has `geometry.computeBoundingBox()` called

### Performance Considerations
- Keep poly count under 1000 triangles (target: 800)
- Avoid complex materials (no normals, no textures needed)
- Raycast against single merged mesh, not multiple children

## References
- Architecture Doc: Section 4.1 (FR-01 HeadOccluder)
- Architecture Doc: Section 7 (Occluder Optimization)
- PRD: FR-01 (Environnement & Tracking)
- Three.js Raycast: https://threejs.org/docs/#api/en/core/Raycaster

## Definition of Done
- [ ] HeadOccluder loads and renders (invisible mode)
- [ ] Test objects behind head are properly hidden
- [ ] Raycast successfully detects surface intersections
- [ ] Performance: No FPS drop (still 60 FPS)
- [ ] Code reviewed and merged
- [ ] Tested on mobile device (iOS/Android)
