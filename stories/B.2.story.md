# Story B.2 - Surface Crawling with Raycast

**Epic:** Enemy Pathfinding & Waves  
**Priority:** P0 (Bloquant)  
**Estimate:** 6 hours

## User Story
As a player, I want enemies to crawl realistically on my face surface, So that the threat feels tangible and immersive.

## Acceptance Criteria
- [ ] AC1: Enemies clamp to face surface with raycasting
- [ ] AC2: Pathfinding directs enemies toward vital organs
- [ ] AC3: FLYER enemies orbit around vital organs
- [ ] AC4: Surface following smooth without jitter
- [ ] AC5: Multiple enemies don't overlap significantly
- [ ] AC6: Performance remains 60 FPS with 20+ enemies

## Tasks
- [ ] Implement ground clamping algorithm (raycast down)
- [ ] Create pathfinding toward vital organs (Eyes, Nose, Mouth)
- [ ] Implement FLYER orbital behavior
- [ ] Add simple collision avoidance
- [ ] Performance profile with many enemies
- [ ] Add visual debug lines for raycasts

## Dev Notes

### Ground Clamping Algorithm
```
For each enemy per frame:
1. Cast ray downward from enemy position
2. If hit found, move enemy to hit point + offset
3. Rotate enemy to face surface normal
4. Smooth transition with easing
```

### Vital Organ Positions (approximate face landmarks)
- **Eyes:** Landmarks 36, 45 (average)
- **Nose:** Landmark 30
- **Mouth:** Landmarks 48, 54 (average)

### FLYER Orbital Pattern
- Orbit radius: 2-3 units
- Orbital period: 5-8 seconds
- Vertical oscillation: 0.5-1.0 unit

## References
- [Architecture: Movement Systems](../architecture.md)
- [Three.js Raycaster](https://threejs.org/docs/#api/en/core/Raycaster)
- [MindAR Face Landmarks](https://hiukim.github.io/mind-ar-js-doc/guide/getting-started.html)

## Definition of Done
- [ ] All enemy types move correctly on surface
- [ ] No clipping through head mesh
- [ ] Pathfinding working (debug visualization)
- [ ] 60 FPS with 20 simultaneous enemies
- [ ] Tested on actual device
