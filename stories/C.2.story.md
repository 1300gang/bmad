# Story C.2 - Tower Targeting & Firing System

**Epic:** Tower Defense Mechanics  
**Priority:** P0 (Bloquant)  
**Estimate:** 5 hours

## User Story
As a player, I want towers to automatically target and shoot enemies, So that I can lay back and watch my defenses work.

## Acceptance Criteria
- [ ] AC1: Towers detect enemies within range
- [ ] AC2: Line-of-sight validation before targeting
- [ ] AC3: Towers fire projectiles at enemies
- [ ] AC4: Projectiles move with physics
- [ ] AC5: Collision detection between projectiles and enemies
- [ ] AC6: Damage dealt and gold rewards on kill

## Tasks
- [ ] Implement target detection (sphere cast)
- [ ] Create targeting priority system
- [ ] Implement projectile spawning
- [ ] Add projectile physics and movement
- [ ] Create collision detection for projectiles
- [ ] Implement damage/kill system

## Dev Notes

### Targeting Priority
1. Closest enemy to vital organ
2. Lowest HP remaining
3. Arbitrary (first found)

### Projectile System
- Projectile mesh: small colored sphere
- Speed: 0.15 units/frame
- TTL (Time To Live): 5 seconds
- Despawn on hit or timeout

### Firing Logic
```
Per tower per frame:
1. Find enemies within range (distance check)
2. Check line-of-sight (raycasts)
3. Select highest priority target
4. If firing cooldown expired:
   - Create projectile
   - Set velocity toward target
   - Reset cooldown
```

### Damage Calculation
```
damage = tower.damage * (1 + range_bonus) * (1 + modifier)
```

## References
- [Architecture: Firing Systems](../architecture.md)
- [Three.js Physics](https://threejs.org/docs/#manual/en/introduction/Physics)

## Definition of Done
- [ ] Towers fire at enemies reliably
- [ ] Projectiles destroy on hit
- [ ] Gold rewards on kill
- [ ] Firing sound effects playing (if audio ready)
- [ ] Performance optimized for multiple towers
