# PlayTime Hoops

The same substitution clock, for the coach of a very young basketball
team — the one who is also the scorer, the timekeeper, and somebody's
parent.

Go to
[dsparks.github.io/PlayTime/basketball](https://dsparks.github.io/PlayTime/basketball/),
or open `basketball/index.html`. No build, no accounts, no sign-in. It
keeps its state under its own storage key, so it and the football app
can live on the same phone without either knowing about the other.

## Install it

The football app is one file. This one is not quite, and the reason is
worth stating: a gym is a concrete box with no signal, and a web page
that will not load is no use on a touchline. So there is a service
worker and a manifest beside the app:

    index.html          the app, still entirely self-contained
    manifest.json       what to call it and what icon to use on a home screen
    sw.js               makes it open with no signal
    icons/              the home-screen icon, and the script that drew it

**Setup → App → This phone** offers to install it. On Android and desktop
Chrome that is a button; on an iPhone it is Share → Add to Home Screen,
and the app says so rather than pretending the button exists. Installed,
it opens full screen from the home screen and works in aeroplane mode.

Installing also makes your data much safer. `localStorage` is evictable —
a browser short of space may bin it without asking, and this is a season.
Once there is something worth keeping the app asks the browser to mark it
persistent, which is usually granted to an installed app and rarely to a
tab. **Setup → App → Backup** says whether that was granted.

The page itself is fetched from the network first, with a two-and-a-half
second patience, then from the cache. So an update lands as soon as you
have signal, and a gym with one bar never leaves you staring at nothing.

None of this is load-bearing: every call is wrapped, and with the service
worker unregistered, the manifest deleted and the icons thrown away, the
app still runs out of `index.html` alone.

## What is different from the football app

Everything about fairness is the same, and deliberately so: minutes come
off the real clock, the children who have played least go on next, and
one self-stabilising rule survives late arrivals, early departures and
whatever the coach does by hand. Five things are new.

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

Everything lives in this browser's storage and nowhere else. Installing
the app makes that storage much harder to lose, but it is still one
phone. **Season → Backup** exports the lot — team, format, positions,
every saved game — as one JSON file, and imports it again. Importing
merges by game, so the same file twice is harmless and two phones can be
put back together.

After three games without an export the season screen says so once, with
a button, and stops mentioning it the moment you act.

### 5. A picture of the rotation

Under the rotation list — on the lineup screen before tip-off, and on
**Game → Rotation plan** once it is under way — the same plan is drawn
as a chart: a row per player, a bar for every stretch they are on the
court.

                   Shift  1     2     3     4     5     6
              Priya (20)  ####  ####  ....  ####  ....  ####
                Rio (20)  ####  ....  ####  ####  ....  ####
               Maya (15)  [PG]  ....  ....  [PG]  ....  ####
              Jonah (15)  ....  [PG]  ....  ####  [PG]  ....

Contiguous shifts merge into one bar, so what you read is how long a
child is actually out there rather than how many shifts it took — which
is the thing you want to catch before the game, not during it. Time in a
position is drawn in that position's violet and carries its tag, so you
can see at a glance that the point is manned all game and by whom. A red
line marks where the clock actually is.

It covers exactly what the plan covers: the whole game before tip-off,
and from the current shift to the final buzzer once it is running.
Minutes already played are only a number per player — the app does not
keep a record of *when* they were played — so there is nothing honest to
draw to the left of now, and it does not pretend otherwise.

## Rest, once the minutes are settled

Equal minutes does not say *when* a child plays them, and there is a real
difference between four shifts spread out and four shifts in a row. So
after fairness has had its say, the planner spends what is left of the
decision on rest:

- Two children on the bench with the same minutes: the one who came off
  longer ago goes on.
- Two already on the court with the same minutes, and only one slot to
  keep: the one who came on **most recently** stays, so nobody is left
  grinding through shift after shift.

That second rule is the one that matters, and getting it right needed a
second ledger. Knowing when somebody last came *off* is not enough — a
child who has never come off at all looks, to that number, exactly like
one who has been resting since the opening tip. The app tracks when each
player last came on as well.

With eight players and five on the court this took the longest run
anybody plays from **three shifts to two**, which is the floor: six of
the eight play four of the six shifts, and four shifts around two rests
cannot avoid one back-to-back pair.

Tighter squads are tighter, and honestly so. Seven players with five on
the court forces a run of three on somebody — two of them have to play
five of the six shifts, and five plays around a single rest is a run of
three however you arrange it. An exhaustive search over every legal
six-shift rotation confirms there is no better schedule, so the tests
assert three as the proven optimum rather than pretending otherwise.

None of this ever moves a minute. Rest is chosen only among children who
are already dead level, so it is a tie-break and nothing more.

## Four looks

**Setup → App → Look** carries four skins. They change colour and shape
and nothing else — same screens, same words, same thumb positions — and
each one brings its own daylight palette, because high contrast in a
bright gym is a function rather than a preference.

**Blueprint is the default.** Whatever you pick instead is remembered on
that phone and nowhere else, like every other setting here; a phone that
saved its settings before skins existed picks up Blueprint without losing
anything else it had.

| | |
|---|---|
| **Blueprint** | The default. The coach's playbook: navy ink on paper by day and a cyanotype by night — deep blue ground, pale lines. Dashed rules, round chips, thin strokes, lower-case buttons, a lot of air. |
| **Hardwood** | Warm gym-floor neutrals, teal and orange, softly rounded. |
| **Scoreboard** | The big board at the end of the gym. Pure black, LED amber and green, cyan for positions, every corner square and every rule hairline. Figures carry a faint bloom at night, the way real LEDs do. |
| **Varsity** | The jersey. Kelly green and gold with a burgundy for positions, thick outlines, everything pill-shaped, names set in condensed caps the way they are on a back. |

Shape is carried by four tokens — three radii and a border weight — so a
skin states its position once and every component follows. Nothing in the
app asks which skin is on.

The palettes are audited by the tests: all three skins must define the
full set of twenty-four colour variables in each of four blocks (day,
night, and the two that follow the phone's own setting), and every value
must parse as a colour. That last check exists because writing ninety-six
hex codes by hand produced exactly one `#c6ced b`.

## Things carried over unchanged

The running clock and its corrections, the 30-second warning, the
missed-sub nag, undo-with-a-name, the wake lock, daylight mode, the
colour-blind-safe orange/teal pairing for coming-off and going-on, and
the rule that a substitution alert never stops the clock. All of it is
described in the [football app's README](../README.md) and works the
same way here, with *pitch* reading *court* and *match* reading *game*.

Designated positions are violet, as the keeper was. On the substitution
board a position rides on the name it belongs to — **MAYA (PG)** in the
coming-off column, **JONAH (PG)** in the going-on one — rather than
taking a row of its own. The board must never be the reason the dock
falls off a small screen, and a whole extra row to say one word was not
worth it.

The one case that still needs a line is a position changing hands
between two children who are both staying on the court: neither appears
in either column, so there is nowhere to hang the tag.

## Tests

```
node test/basketball.logic.test.mjs    # the rotation planner, with positions
node test/basketball.smoke.test.mjs    # every screen, a whole game, the season,
                                       # the skins, and the installable bits
```

Both lift their code straight out of `basketball/index.html`, so they
cannot drift from what ships. The logic tests pin down the things you
cannot eyeball: that even squads come out dead level, that awkward ones
stay within a single shift, that a position is filled at every shift by
somebody allowed to fill it, that nobody ever holds two positions at
once, that the scarcest-first rule actually resolves the dual-eligibility
trap, and that a lone eligible player really does play every minute —
documented rather than quietly wrong.
