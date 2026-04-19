# Story D.1 - Visual Blindness Effects

**Epic:** UX & Game Feel  
**Priority:** P1 (Important)  
**Estimate:** 4 hours

## User Story
As a player, I want visual effects that represent my deteriorating vision as my eyes are damaged, So that I feel the impact of losing an organ.

## Acceptance Criteria
- [ ] AC1: Vignette effect intensifies with eye damage
- [ ] AC2: Screen blur increases progressively
- [ ] AC3: Screen darkness increases as damage accumulates
- [ ] AC4: Effects smooth and aesthetically pleasing
- [ ] AC5: "SYSTEM FAILURE" message appears on total failure
- [ ] AC6: Performance impact < 10ms per frame

## Tasks
- [ ] Create vignette shader/post-process
- [ ] Implement blur effect (3x3 kernel or similar)
- [ ] Add darkness overlay
- [ ] Create damage event listener
- [ ] Smooth parameter interpolation (easing)
- [ ] Add failure screen animation

## Dev Notes

### Effect Intensities (by eye health %)
- 100-76%: No effect
- 75-51%: Subtle vignette (0.2 intensity)
- 50-26%: Moderate vignette (0.5) + slight blur (0.3)
- 25-1%: Heavy vignette (0.9) + strong blur (0.8) + darkness (0.4)
- 0%: Full darkness + RED tint + failure message

### Post-Processing Implementation
- Use THREE.EffectComposer for post-processing
- Chain: Original → Vignette → Blur → Darkness
- Render to texture for efficiency

### Shader Implementation (GLSL example)
```glsl
// Vignette
vec2 uv = gl_FragCoord.xy / iResolution;
float vignette = smoothstep(0.0, 1.0, 1.0 - length(uv - 0.5) * intensity);
```

## References
- [Three.js Post-Processing](https://threejs.org/docs/#examples/en/postprocessing/EffectComposer)
- [GLSL Vignette Shader Tutorial](https://www.shadertoy.com)

## Definition of Done
- [ ] Effects transition smoothly
- [ ] All three effects working independently
- [ ] Failure screen displays on game over
- [ ] Performance profiling shows < 10ms impact
- [ ] Tested on low-end devices
