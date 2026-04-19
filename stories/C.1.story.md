# Story C.1 - Tower Placement System

**Epic:** Tower Defense Mechanics  
**Priority:** P0 (Bloquant)  
**Estimate:** 5 hours

## User Story
As a player, I want to place towers on my face to defend vital organs, So that I can strategically build my defense.

## Acceptance Criteria
- [ ] AC1: Raycasting detects valid placement areas
- [ ] AC2: Tower snaps to facial landmarks
- [ ] AC3: Gold cost validation before placement
- [ ] AC4: Visual preview shows placement location
- [ ] AC5: Placement blocked on invalid surfaces
- [ ] AC6: Tower list UI shows available towers

## Tasks
- [ ] Implement raycast picking system
- [ ] Define landmark snapping locations
- [ ] Create tower geometry (visual representation)
- [ ] Implement gold validation
- [ ] Build placement preview (ghost tower)
- [ ] Add UI for tower selection

## Dev Notes

### Tower Types & Costs
- **Laser:** 100 gold, range 5, damage 10
- **Missile:** 150 gold, range 8, damage 20
- **Tesla:** 200 gold, range 6, damage 15 (chain)

### Landmark Snapping Positions
- Forehead (5 positions)
- Left Cheek (3 positions)
- Right Cheek (3 positions)
- Chin (2 positions)

### Placement Raycast Logic
```
1. On click, raycast from camera
2. Check if hit within radius of valid landmark
3. Calculate nearest landmark anchor
4. Show preview at snapped location
5. Verify gold cost
6. On confirmation, create tower instance
```

## References
- [Architecture: Tower System](../architecture.md)
- [PRD FR-03: Tower Defense](../prd.md#fr-03-système-de-défense-tours)

## Definition of Done
- [ ] Towers place only on valid landmarks
- [ ] Gold validation working
- [ ] Preview shows before placing
- [ ] Placement updates player inventory
- [ ] Tested on device
