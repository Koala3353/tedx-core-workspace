# StageLight

The stage light is the standard background of every principal moment: a black stage, one warm tungsten beam from above, drifting haze motes, a pool of light on the floor and the red carpet glow at the foot. It is the visual idea behind the whole brand, which is a single speaker, lit, with the audience in the dark.

**What you provide:** a positioned container with the `tx-stage` class and a height. Call `TEDxStage.stageLight(el, { haze, swing, rig, dim, pool, breathe, follow })`. Content sits on top, while the light sits at `z-index: -1` and is `aria-hidden`.

**Variations**
- **Steady** (default): use it for the public-site hero, sign-up and ticket pages.
- **Breathe**: the beam widens and brightens over 7s, which suits pages people sit on, such as a live-stream page or the countdown.
- **Swing + rig**: the lamp hangs from a rig and searches side to side over 6.5s while the pool follows. Use it only for "not found".
- **Dim**: the lamp flickers on a stepped curve and settles at 55%. Use it only for errors and offline.
- **Follow** (new): the beam, pool and carpet ease toward the pointer over 900ms. Use it on one hero per site at most, and only on laptops.

**Rules**
- The light always sits on `stage-black`, in both themes. Text on the stage uses `.tx-stage`'s own white ink.
- Use one stage light per viewport, and never put one under body copy longer than three lines.
- The light pauses itself when it is off screen.

**Reduced motion:** the beam and pool stand still and the haze is hidden.
