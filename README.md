# PlayTime

A substitution clock for the coach of a very young football team — the one
who is also the referee, the timekeeper, and somebody's parent.

Open `index.html`. That is the whole app: one file, no build, no accounts,
nothing to install. State lives in the browser, so the phone that ran last
week's match already knows the team.

## What it is for

Standing on a touchline, in the sun, with eight five-year-olds and a
whistle, there is exactly one question worth answering:

> **Who comes off, who goes on, and how long until then?**

Everything on the match screen answers that question. Everything else is
one tap away and out of the road.

## How a match goes

1. **Who turned up** — tap the faces that showed. The team list is saved;
   attendance is the only pre-match chore.
2. **Set the lineup** — the app picks a fair starting XI and shows you the
   minutes everyone is on course for. Shuffle if you fancy a different one.
3. **Kick off** — the clock is yours, because in this league nobody else
   is keeping one.
4. **A chime sounds 30 seconds before each planned swap.** At the swap time,
   the countdown becomes a count-up so you can see how overdue it is. The
   match clock keeps running while you make the change.
5. **Half time and full time** take care of themselves, with the score and
   everyone's minutes laid out, and a summary you can copy into the team
   chat.

## The fairness bit

Minutes are counted from the real clock, not from the plan — if a swap
takes forty seconds to organise, those forty seconds go to whoever was
actually standing on the grass.

At each swap the app puts on the players who have played least. That one
rule is self-stabilising (the children coming on are, by definition, not
about to be pulled straight off again) and it self-corrects: a late
arrival, an early departure, a manual swap, an injury — the next swap
simply looks at who is behind and fixes it. Nothing needs regenerating.

`test/logic.test.mjs` proves the properties that matter — even squads come
out dead level, awkward ones stay within a single stint of each other, and
nobody is ever left on ahead of a player with fewer minutes.

## Where things live

There are two sheets, and that is all.

- **Setup** (the cog, or the two labelled doors on the team screen) holds
  everything that is not today's match: **Team** (the roster, and who is
  allowed in goal), **Match** (halves or quarters, lengths, how many on the
  field, keepers), **App** (buzzer, vibration, daylight mode).
- **Match** (the ☰ during a game) holds everything about the game in front
  of you: **Minutes**, **Goals**, **Squad** (manual swaps, who went home),
  **Clock** (nudge the timer, end the period, end the match).

The rule is that nothing appears in both. Match format is locked while a
game is running, so the plan cannot shift under your feet.

## Things worth knowing

- **Daylight mode** (Setup → App) is a genuine high-contrast mode for
  bright sun, not a decorative light theme.
- **Coming off is orange, going on is teal.** That pairing stays legible
  for colour-blind coaches, which green-and-red does not — and both columns
  are labelled and arrowed anyway.
- **The buzzer is a square-wave blast**, not a polite chime, because you
  will be looking at the pitch and not at the phone. Its volume and mute
  control are in Setup → App, and vibration can be controlled separately.
- **Keepers are off by default.** Turn them on in Setup → Match and the
  violet keeper handling appears; leave them off and it stays completely
  out of sight.
- **The clock stops only at period breaks.** Substitution alerts never stop
  play; tap *Subs made* when the change has actually happened.
- **Undo** is on the toast after every swap and goal, in the match sheet,
  and on Ctrl/Cmd-Z.
- The screen is kept awake while the clock runs, and a reload mid-match
  picks the clock back up where it was.

## Tests

```
node test/logic.test.mjs    # the rotation planner
node test/smoke.test.mjs    # every screen and transition, against a DOM stub
```

Both lift their code straight out of `index.html`, so they cannot drift
from what ships.
