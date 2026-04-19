# Story B.3 - Asset Swap System

**Epic:** Enemy Pathfinding & Waves  
**Priority:** P1 (Important)  
**Estimate:** 3 hours

## User Story
As a developer, I want to easily swap enemy geometry from cubes to 3D models, So that we can quickly iterate on visual design without rewriting movement code.

## Acceptance Criteria
- [ ] AC1: GLTFLoader integrated into project
- [ ] AC2: Enemy class supports both cube and GLTF geometry
- [ ] AC3: Model loading doesn't block rendering
- [ ] AC4: Support for model animations (idle, move, attack)
- [ ] AC5: Seamless swap at runtime without code changes
- [ ] AC6: Fallback to cubes if model fails to load

## Tasks
- [ ] Setup GLTFLoader in build pipeline
- [ ] Create geometry factory pattern
- [ ] Implement async model loading
- [ ] Add animation mixer support
- [ ] Update enemy class for model assignment
- [ ] Create configuration file for asset mapping

## Dev Notes
- Use THREE.GLTFLoader for model loading
- Implement async/await pattern for model injection
- Support timeline/timeline-based animations
- Scale models to match cube dimensions
- Cache loaded models to avoid duplicate downloads

### Asset Configuration Example
```json
{
  "enemies": {
    "CRAWLER": {
      "model": "/models/crawler.glb",
      "scale": 1.0,
      "animations": ["idle", "crawl", "attack"]
    },
    "TANK": {
      "model": "/models/tank.glb",
      "scale": 1.5,
      "animations": ["idle", "walk"]
    },
    "FLYER": {
      "model": "/models/flyer.glb",
      "scale": 0.8,
      "animations": ["hover", "attack"]
    }
  }
}
```

## References
- [Three.js GLTFLoader](https://threejs.org/docs/#examples/en/loaders/GLTFLoader)
- [Asset Pipeline](../architecture.md#asset-loading)

## Definition of Done
- [ ] Models load without blocking game
- [ ] Animations play correctly
- [ ] Fallback working for missing models
- [ ] < 200ms load time per model
- [ ] Code reviewed and tested
