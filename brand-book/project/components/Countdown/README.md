# Countdown

The countdown comes in three forms that all state the same fact. The **running** form (`.tx-roll`) sets days, hours, minutes and seconds in four equal columns with fine rules between them. Each digit is a 0 to 9 column that rolls to its value in 460ms. The **single figure** (`.tx-count`) states only the days, in Inter 700 up to 72px. The **line** (`.tx-chip`) is one short sentence with a red dot, for a header.

**What you provide:** the target time, which is doors open (`2027-04-17T13:00:00+08:00`), and elements marked `data-d`, `data-h`, `data-m` and `data-s`. Then call `TEDxStage.countdown(el, iso)`.

**Rules**
- Always count in Manila time, whatever the visitor's time zone.
- Write "1 day to go", "117 days to go" and "Event day", but never "0 days".
- The ticking version stops updating while the tab is hidden and has `role="timer"`, so screen readers get the value rather than every tick.

**During and after the event:** a countdown that has reached zero has nothing left to say. Place it in a `.tx-phase` with three blocks, `data-phase="before"`, `"during"` and `"after"`, and call `TEDxStage.eventPhase(el, { opens, ends })`. The block changes by itself when the doors open and again when the event ends. On the day, lead with where to go. Afterwards, thank the audience and say where the talks will appear, and give a date only once it is confirmed.

**Reduced motion:** the digits change in place without rolling.

**Rounding:** every figure is rounded down to whole units. For a "days to go" label, use `TEDxStage.timeLeft(iso).d`, so that it always agrees with the running countdown.
