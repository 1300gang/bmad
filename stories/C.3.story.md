# Story C.3 - Vital Organs & Health System

**Epic:** Tower Defense Mechanics  
**Priority:** P1 (Important)  
**Estimate:** 4 hours

## User Story
As a player, I want my face to deteriorate as enemies damage vital organs, So that I feel the stakes of failing to defend.

## Acceptance Criteria
- [ ] AC1: Three vital organs defined (Eyes, Nose, Mouth)
- [ ] AC2: Each organ has separate HP pool
- [ ] AC3: Enemies reaching organs cause damage
- [ ] AC4: Game over when all organs destroyed
- [ ] AC5: Health UI shows damage status
- [ ] AC6: Visual/audio feedback on organ damage

## Tasks
- [ ] Define organ positions from face landmarks
- [ ] Create collision detection zones for organs
- [ ] Implement separate HP systems
- [ ] Create damage event system
- [ ] Implement game over logic
- [ ] Add visual damage indicators

## Dev Notes

### Vital Organ Specifications
- **Eyes:** HP 30, at landmarks 36 & 45, damage range 1.0
- **Nose:** HP 40, at landmark 30, damage range 0.8
- **Mouth:** HP 35, at landmarks 48 & 54, damage range 1.2

### Damage Per Contact
- Damage per frame when enemy in contact
- Damage decreases with distance from organ center
- Maximum damage at organ center

### Game Over Conditions
```
Game Over if:
- All organs have 0 HP, OR
- Any single organ destroyed (total failure trigger)
```

### Health Visualization
- Icon + bar for each organ
- Red bar fills as organ degrades
- Flashes on damage event

## References
- [Architecture: Health System](../architecture.md)
- [PRD FR-04: Health & Vital Organs](../prd.md#fr-04-système-de-santé--malus-vital-organs)

## Definition of Done
- [ ] All organs track HP independently
- [ ] Damage dealt correctly on enemy contact
- [ ] Game over triggered properly
- [ ] UI reflects organ health
- [ ] Tested with multiple enemies hitting organs
