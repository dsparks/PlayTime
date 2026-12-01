# PlayTime Hoops

The same substitution clock, for the coach of a very young basketball
team — the one who is also the scorer, the timekeeper, and somebody's
parent.

Open `basketball/index.html`, or go to
[dsparks.github.io/PlayTime/basketball](https://dsparks.github.io/PlayTime/basketball/).
One file, no build, no accounts, nothing to install. It keeps its state
under its own storage key, so it and the football app can live on the
same phone without either knowing about the other.

## What is different from the football app

Everything about fairness is the same, and deliberately so: minutes come
off the real clock, the children who have played least go on next, and
one self-stabilising rule survives late arrivals, early departures and
whatever the coach does by hand. Four things are new.

### 1. A game can be one unbroken clock

**Setup → Game** offers **Full game**, **Halves** and **Quarters**. The
default is a single 30-minute running clock with a substitution every
five minutes, which is six shifts and exactly what most youth leagues
recommend. With one period there is no break screen, no half-time
whistle, and nothing on screen ever says "1st half".

### 2. One, two or three points

The scoring sheet asks for the value first — **1 / 2 / 3**, defaulting to
two and remembering what you last used — and then for a name. Two taps,
the same as before, and you can see what you are about to record before
you commit to it. The opponent gets their own +1 / +2 / +3 row at the
bottom. A three is worth a longer flourish from the horn than a free
throw.

### 3. Positions, instead of the keeper

The football app had exactly one special role, hard-coded, called the
keeper. Here you define your own: a name, a short tag for the chips, how
often it changes hands, and the list of players allowed to fill it.

    Setup → Positions → Point guard
      Name  [Point guard]   Tag [PG]   Changes every [1] shift
      Who can play it:  Maya ✓  Jonah ✓  Ellis ✓  Priya  Rio  …

Every shift, each position is filled before the ordinary court slots
are. Three details make that work rather than merely function:

- **The scarcest position is filled first.** If one child is your only
  point guard but also one of three centres, filling the positions in
  the order you happened to list them could hand them the centre job and
  leave the point unfillable. Dealing with the tightest constraint first
  cannot make a looser one worse.
- **Among children who have played exactly the same, the ordinary court
  slot goes to the one who is *not* wanted for a position.** Your point
  guards will be pulled on for the point soon enough; spending them on a
  plain slot is what leaves somebody else short at the final buzzer.
  Without this rule a five-eligible position cost the squad two shifts
  of spread over a 30-minute game; with it, the spread is zero.
- **The holder is chosen by minutes first, time-in-that-role second.**
  Equal minutes is the point of the app; spreading the job around is the
  tie-breaker, not the goal.

A position with nobody available to fill it is simply left empty and its
slot becomes an ordinary one — said out loud on the lineup screen, not
hidden. And if only one child is allowed to fill a position, they will
be on the court every single shift and take far more minutes than
anyone else. The app will do it, because it is your call, but it says so
in the position editor before you ever tip off, and the lineup screen's
projected minutes show you the damage.

Swapping somebody in a position with somebody on the bench hands the
position over too. The coach is allowed to put a child at the point who
is not on the list; the planner takes it back at the next shift.

### 4. A season that remembers

**Setup → Team** holds a season or team name. Every game saved is filed
under whatever it says at the time, so a new name in the autumn starts a
new season without disturbing the old one.

The team screen carries today's date and an optional opponent. At the
final buzzer you get the box score, a notes field, and **Save to the
season**.

**Season** (from the team screen) is the payoff: win–loss record, points
for and against, who is leading what, and a table of every player —
games, points, points per game, minutes, minutes per game, and a column
per position showing who has actually been bringing the ball up. Tap any
column to sort by it. Tap any game for its box score and the full
scoring ledger.

Saved games are stored with player *names*, not ids, so renaming a child
or rebuilding the roster in the summer cannot corrupt what already
happened.

### And a backup, because a phone is a phone

Everything lives in this browser's storage and nowhere else; a browser
clearing its cache would take the season with it. **Season → Backup**
exports the lot — team, format, positions, every saved game — as one
JSON file, and imports it again. Importing merges by game, so the same
file twice is harmless and two phones can be put back together.

## Things carried over unchanged

The running clock and its corrections, the 30-second warning, the
missed-sub nag, undo-with-a-name, the wake lock, daylight mode, the
colour-blind-safe orange/teal pairing for coming-off and going-on, and
the rule that a substitution alert never stops the clock. All of it is
described in the [football app's README](../README.md) and works the
same way here, with *pitch* reading *court* and *match* reading *game*.

Designated positions are violet, as the keeper was, because a role
changing hands is a different kind of fact from a substitution and
belongs on its own line rather than in the off/on columns.

## Tests

```
node test/basketball.logic.test.mjs    # the rotation planner, with positions
node test/basketball.smoke.test.mjs    # every screen, a whole game, and the season
```

Both lift their code straight out of `basketball/index.html`, so they
cannot drift from what ships. The logic tests pin down the things you
cannot eyeball: that even squads come out dead level, that awkward ones
stay within a single shift, that a position is filled at every shift by
somebody allowed to fill it, that nobody ever holds two positions at
once, that the scarcest-first rule actually resolves the dual-eligibility
trap, and that a lone eligible player really does play every minute —
documented rather than quietly wrong.
