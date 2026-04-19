# Story B.1 - Enemy Data Model & Spawning System

**Epic:** Enemy Pathfinding & Waves  
**Priority:** P0 (Bloquant)  
**Estimate:** 4 hours

## User Story
As a developer, I want to define enemy types and implement a wave spawning system, So that the game can spawn and manage enemies efficiently.

## Acceptance Criteria
- [ ] AC1: Enemy class implements properties (type, HP, speed, position)
- [ ] AC2: Three enemy types defined (CRAWLER, TANK, FLYER)
- [ ] AC3: EnemySystem spawns enemies in waves
- [ ] AC4: Enemies properly disposed when killed
- [ ] AC5: Memory profiling shows no leaks
- [ ] AC6: Wave system configurable (spawn rate, enemy types, count)

## Tasks
- [ ] Create Enemy class with enum for types
- [ ] Implement geometry generation for each enemy type
- [ ] Create EnemySystem singleton
- [ ] Implement wave spawner with config
- [ ] Add dispose() method with cleanup
- [ ] Create test harness for wave generation

## Dev Notes
- CRAWLER: 1x1x1 cube, speed 0.05, HP 20
- TANK: 2x2x2 cube, speed 0.02, HP 50
- FLYER: 0.5x0.5x0.5 sphere, speed 0.08, HP 10
- Use object pooling for performance
- Implement memory cleanup with WeakMap tracking

### Wave Configuration Example
```json
{
  "waveId": 1,
  "spawner": [
    { "type": "CRAWLER", "count": 5, "delay": 0.5 },
    { "type": "TANK", "count": 2, "delay": 1.0 },
    { "type": "FLYER", "count": 3, "delay": 0.3 }
  ],
  "duration": 30
}
```

## References
- [Architecture: Section 4 - Entity Component System](../architecture.md#4-components-modules-du-système)
- [PRD FR-02: Enemies](../prd.md#fr-02-ennemis-the-creeps)

## Definition of Done
- [ ] All enemy types render correctly
- [ ] Wave system spawns on schedule
- [ ] Dispose working (verified with Chrome DevTools)
- [ ] Unit tests for Enemy class
- [ ] Code reviewed
