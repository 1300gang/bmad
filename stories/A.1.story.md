# Story A.1 - Project Setup & Initial Scene

**Epic:** A - Core Foundation  
**Priority:** P0 (Bloquant)  
**Estimate:** 2 hours

## User Story
As a **Developer**,  
I want to **initialize the project structure with Three.js, MindAR, and Vite**,  
So that **I have a solid foundation to build the AR face-tracking game**.

## Acceptance Criteria
- [ ] AC1: Vite dev server runs on localhost with Hot Module Replacement (HMR)
- [ ] AC2: MindARThree successfully initializes and requests camera permission
- [ ] AC3: Three.js scene renders with a simple test object (e.g., a cube) anchored to the face
- [ ] AC4: Console shows no errors and displays face tracking status
- [ ] AC5: Project structure follows the architecture document (separate modules for GameManager, Systems)

## Tasks

### Setup & Dependencies
- [ ] Initialize Vite project with `npm create vite@latest bmad -- --template vanilla`
- [ ] Install dependencies:
  ```bash
  npm install three@0.160.0
  npm install mind-ar/mindar-face-three
  ```
- [ ] Configure Vite to serve assets from `/public` folder
- [ ] Add HTTPS configuration for local development (required for camera access)

### Project Structure
- [ ] Create folder structure:
  ```
  src/
  ├── main.js                 # Entry point
  ├── core/
  │   ├── GameManager.js      # Main orchestrator
  │   └── AssetLoader.js      # GLB/Texture loader
  ├── systems/
  │   ├── EnemySystem.js      # Enemy logic (placeholder)
  │   ├── TowerSystem.js      # Tower logic (placeholder)
  │   └── EconomySystem.js    # Gold/Lives (placeholder)
  └── utils/
      └── MathUtils.js        # Vector helpers
  public/
  ├── assets/
  │   └── models/             # .glb files
  └── mind/                   # MindAR face tracking model
  ```

### MindAR Integration
- [ ] Download MindAR face tracking model from official repo
- [ ] Create `GameManager.js` with:
  - [ ] `init()` method to initialize MindARThree
  - [ ] `start()` method to request camera and start tracking
  - [ ] `update()` loop using `renderer.setAnimationLoop()`
- [ ] Add HTML overlay (`index.html`) with:
  - [ ] Camera permission prompt UI
  - [ ] Loading screen
  - [ ] Basic game UI container (placeholder)

### Test Scene
- [ ] Add a test cube (THREE.BoxGeometry) at face anchor position (0,0,0)
- [ ] Verify cube follows face movement in 6DOF (6 degrees of freedom)
- [ ] Add basic lighting (AmbientLight + DirectionalLight)

## Dev Notes

### MindAR Setup
```javascript
// GameManager.js example
import * as THREE from 'three';
import { MindARThree } from 'mind-ar/dist/mindar-face-three.prod.js';

export class GameManager {
  async init() {
    this.mindarThree = new MindARThree({
      container: document.body,
    });
    
    const { renderer, scene, camera } = this.mindarThree;
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    
    // Create face anchor (468 landmarks available)
    const anchor = this.mindarThree.addAnchor(1); // Nose tip
    
    // Test cube
    const geometry = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    const material = new THREE.MeshBasicMaterial({ color: 0x00ff00 });
    const cube = new THREE.Mesh(geometry, material);
    anchor.group.add(cube);
    
    await this.mindarThree.start();
    this.renderer.setAnimationLoop(this.update.bind(this));
  }
  
  update() {
    this.renderer.render(this.scene, this.camera);
  }
}
```

### Camera Permission Handling
- On permission denied, show overlay with retry button
- Use `navigator.mediaDevices.getUserMedia()` error callbacks

### Performance Baseline
- Target: 60 FPS on mobile (iPhone 12+, Pixel 5+)
- Monitor using `stats.js` during development

## References
- Architecture Doc: Section 4.1 (GameManager)
- Architecture Doc: Section 5.1 (Initialization Workflow)
- MindAR Docs: https://hiukim.github.io/mind-ar-js-doc/
- Three.js Docs: https://threejs.org/docs/

## Definition of Done
- [ ] Code merged to main branch
- [ ] Runs on Chrome Mobile & Safari iOS without errors
- [ ] Camera permission flow tested on real device
- [ ] Basic scene renders at 60 FPS
