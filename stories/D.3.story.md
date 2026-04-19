# Story D.3 - Audio & Sound Effects

**Epic:** UX & Game Feel  
**Priority:** P2 (Nice to Have)  
**Estimate:** 3 hours

## User Story
As a player, I want to hear sound effects and music that enhance the gaming experience, So that the game feels more engaging and immersive.

## Acceptance Criteria
- [ ] AC1: Background music plays on loop
- [ ] AC2: Tower firing sound effects (3 variations)
- [ ] AC3: Enemy damage/death sounds
- [ ] AC4: UI interaction sounds
- [ ] AC5: Volume control available
- [ ] AC6: Mute button works

## Tasks
- [ ] Setup Web Audio API context
- [ ] Implement audio loader (MP3/OGG)
- [ ] Create sound effect manager
- [ ] Add music background loop
- [ ] Implement volume controls
- [ ] Handle iOS audio restrictions

## Dev Notes

### Sound Effects List
- **Background Loop:** `music_loop.mp3` (seamless 2min)
- **Tower Fire 1:** `laser_shot.mp3` (short beep)
- **Tower Fire 2:** `missile_launch.mp3` (rumble)
- **Tower Fire 3:** `tesla_zap.mp3` (electric spark)
- **Enemy Death:** `explosion_small.mp3`
- **Damage Alert:** `alert.mp3` (warning sound)
- **UI Click:** `click.mp3` (subtle)

### Web Audio Context Setup
```javascript
// Mobile requires user interaction to unlock
document.addEventListener('click', () => {
  const audioContext = new AudioContext();
  audioContext.resume();
});
```

### Volume Control
- Master volume slider (0-100%)
- Music volume separately
- SFX volume separately
- Persisted to localStorage

## References
- [Web Audio API Documentation](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)
- [iOS Audio Restrictions](https://webkit.org/blog/6784/)

## Definition of Done
- [ ] Audio plays without glitches
- [ ] Volume controls work on all devices
- [ ] iOS audio unlocking working
- [ ] No memory leaks from audio buffers
- [ ] Sound timing synchronized with game events
