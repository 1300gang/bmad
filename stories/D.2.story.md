# Story D.2 - Game UI & HUD

**Epic:** UX & Game Feel  
**Priority:** P1 (Important)  
**Estimate:** 5 hours

## User Story
As a player, I want to see my gold, health status, and current wave information, So that I can make strategic decisions.

## Acceptance Criteria
- [ ] AC1: Gold counter displays and updates in real-time
- [ ] AC2: Health bars show for each vital organ
- [ ] AC3: Wave counter displays current/total waves
- [ ] AC4: Tower selection menu accessible and functional
- [ ] AC5: Game messages appear for key events
- [ ] AC6: UI responsive and mobile-optimized

## Tasks
- [ ] Create HTML/CSS UI layout
- [ ] Implement gold display component
- [ ] Create health bar visualization
- [ ] Build tower selection menu
- [ ] Implement event messaging system
- [ ] Add pause/resume functionality

## Dev Notes

### HUD Layout
```
┌─────────────────────────────────┐
│ Gold: 500 │ Wave 3/5 │ PAUSE   │  (Top)
├──────────┬──────────┬──────────┤
│ Eyes: ███ │ Nose: ███ │ Mouth: ███ │ (Organs)
└─────────────────────────────────┘

Tower Menu (on-screen):
[Laser: 100G] [Missile: 150G] [Tesla: 200G]
```

### Event Messages
- "Tower Placed!" (green, 2s)
- "Insufficient Gold" (red, 2s)
- "Enemy Defeated! +50 Gold" (gold, 2s)
- "Organ Damaged!" (red, urgent)
- "Game Over!" (red, modal)

### UI State Management
```
{
  gold: number,
  waveNumber: number,
  totalWaves: number,
  organs: {
    eyes: { hp: number, maxHp: number },
    nose: { hp: number, maxHp: number },
    mouth: { hp: number, maxHp: number }
  },
  gamePaused: boolean,
  messages: Array<Message>
}
```

## References
- [Architecture: UI System](../architecture.md)
- [HTML/CSS Best Practices for Mobile](https://web.dev)

## Definition of Done
- [ ] All HUD elements display correctly
- [ ] UI updates in real-time with game state
- [ ] Mobile-friendly (touch-sized buttons)
- [ ] No overlapping with 3D content
- [ ] Pause function working
- [ ] Tested on iOS and Android
