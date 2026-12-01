# PlayTime

A substitution clock for the coach of a very young football team — the one
who is also the referee, the timekeeper, and somebody's parent.

Open `index.html`. That is the whole app: one file, no build, no accounts,
nothing to install. State lives in the browser, so the phone that ran last
week's match already knows the team.

> **Playing basketball?** There is a sibling app in
> [`basketball/`](basketball/) — the same fairness engine with a single
> running clock, one/two/three-point scoring, coach-defined positions in
> place of the keeper, and a season that remembers points and minutes.
> It keeps its own storage, so the two never tread on each other.
> See [basketball/README.md](basketball/README.md).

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

Time in goal counts the same as time outfield. When the minutes will not
divide evenly and somebody has to get an extra stint, it goes to whoever
has spent longest in goal, so the keepers land on the higher share rather
than the lower one.

Equal minutes does not say *when* a child plays them, and four stints
spread out are a different afternoon from four in a row. So once fairness
has had its say, what is left of the decision goes on rest: of two on the
bench with the same minutes, the one who came off longer ago goes on; of
two already on the pitch with only one place to keep, the one who came on
most recently stays, so nobody is left running about stint after stint.
It never moves a minute — rest is only ever a tie-break between children
who are already dead level.

`test/logic.test.mjs` proves the properties that matter — even squads come
out dead level, awkward ones stay within a single stint of each other,
nobody is ever left on ahead of a player with fewer minutes, and with a
bench of two or more nobody is left on for three stints running.

## Where things live

There are two sheets, and that is all.

- **Setup** (the cog, or the two labelled doors on the team screen) holds
  everything that is not today's match: **Team** (the roster, and who is
  allowed in goal), **Match** (halves or quarters, lengths, how many on the
  field, keepers), **App** (buzzer, vibration, daylight mode).
- **Match** (the ☰ during a game) is a short menu of things you might need
  to do, each on its own page: **Fix the clock**, **Goals**, **Swap two
  players now**, **Late arrival or gone home**, **Minutes so far**,
  **Rotation plan**, **End the period or match**. Tapping the clock in the
  top bar goes straight to *Fix the clock*.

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
- **Undo** sits just above the dock whenever there is something to undo,
  and says what it will undo (*Undo goal*, *Undo subs*, *Undo clock
  change*). It is also on the toast, in the match menu, and on Ctrl/Cmd-Z.
- **Fixing the clock is exact, not approximate.** *Fix the clock* has a
  slider with a tick at every swap, chips to jump to a swap, ±10s and ±1m,
  and a "what time did it kick off?" field that works the clock out from
  your watch. The -10s and +30s buttons stay on the match screen. Moving
  the clock forward credits that time to whoever is on the pitch, because
  the usual reason is a period that started without the clock, and those
  children really did play. Moving it back takes the time off them again.
- **A missed swap keeps shouting** once a minute until you tap *Subs made*.
  A break that runs past three minutes starts a visible timer pulsing and
  nags too, because it is almost always a period that started without the
  clock. *Already kicked off — set the clock* on the break screen starts
  the period and opens the clock fixer in one go.
- **The lineup is yours before kick-off and at breaks.** Tap a starter and
  a bench player to swap them, or the keeper and anyone to change who is
  in goal. During play, changes go through the menu only.
- **Sound with the screen off is not something a web page can promise.**
  Keep the screen on (the app holds a wake lock while the clock runs, and
  says *screen may sleep* if it cannot). Whatever went off while the phone
  was dark sounds the moment you look again. Setup → App has a best-effort
  switch that works on some phones.
- The screen is kept awake while the clock runs, and a reload mid-match
  picks the clock back up where it was.

## Tests

```
node test/logic.test.mjs              # the rotation planner
node test/smoke.test.mjs              # every screen and transition, against a DOM stub
node test/basketball.logic.test.mjs   # the basketball planner, with positions
node test/basketball.smoke.test.mjs   # a whole basketball game, and the season
```

Each pair lifts its code straight out of the app file it tests, so they
cannot drift from what ships.
