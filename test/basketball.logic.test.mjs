/**
 * Tests for PlayTime Hoops' rotation planner.
 *
 * The planner is the only part of the app a coach cannot eyeball, so it is
 * the only part with tests. The pure functions are lifted straight out of
 * basketball/index.html between the `#region logic` markers — no
 * duplication, no build step. Run with:
 *   node test/basketball.logic.test.mjs
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, '..', 'basketball', 'index.html'), 'utf8');

const START = '//#region logic';
const END = '//#endregion logic';
const start = html.indexOf(START);
const end = html.indexOf(END);
if (start < 0 || end < 0) throw new Error('logic region markers not found in basketball/index.html');
const source = html.slice(start + START.length, end);

const exported = [
  'stintsPerPeriod', 'stintMs', 'periodMs', 'boundaryMs', 'globalStint',
  'eligibleMap', 'holderIds', 'onCourt', 'roleOfPlayer',
  'addRole', 'cloneRoleMs', 'roleMsOf', 'roleTotal',
  'playedNow', 'pickHolder', 'pickField', 'assignPositions', 'planNext', 'project',
];
const L = new Function(`${source}\n return {${exported.join(',')}};`)();

/* ------------------------------ harness ---------------------------- */
let pass = 0, fail = 0;
const failures = [];
function test(name, fn) {
  try { fn(); pass++; }
  catch (e) { fail++; failures.push(`${name}\n    ${e.message}`); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
function eq(a, b, msg) {
  if (a !== b) throw new Error(`${msg || 'not equal'}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);
}

/* ------------------------------ fixtures --------------------------- */
const MIN = 60000;
const cfgOf = (o = {}) => Object.assign({
  periods: 1, periodMin: 30, stintMin: 5, onField: 5, positions: [],
}, o);

/** A position. `who` is a list of roster indexes allowed to fill it. */
const pos = (id, who, every = 1) => ({ id, name: id, tag: id.toUpperCase(), every, who });

/** n players; each position's `who` list decides eligibility. */
function team(n, positions = []) {
  return Array.from({ length: n }, (_, i) => {
    const p = { id: 'p' + i, name: 'P' + i, pos: {} };
    positions.forEach(x => { if (x.who.includes(i)) p.pos[x.id] = true; });
    return p;
  });
}

/** A fresh, unstarted game for the given roster. */
function gameOf(roster, cfg) {
  const squad = roster.map(p => p.id);
  const g = {
    squad, out: [], state: 'pre', period: 1, clockMs: 0, running: false,
    stint: 0, segStart: 0, field: [], posOf: {},
    played: {}, roleMs: {}, lastOff: {}, pending: null, scores: [],
  };
  squad.forEach(id => { g.played[id] = 0; g.lastOff[id] = 0; });
  const order = (id) => roster.findIndex(p => p.id === id);
  const eligible = L.eligibleMap(cfg, roster);
  g.pending = L.planNext({
    avail: squad,
    eligible,
    posEligible: Object.keys(eligible).reduce((a, k) => a.concat(eligible[k].filter(x => a.indexOf(x) < 0)), []),
    posOf: {}, onCourt: [],
    fair: Object.fromEntries(squad.map(id => [id, 0])),
    roleMs: {}, lastOff: g.lastOff, order,
  }, cfg, { prevGlobal: null, nextGlobal: 0 });
  return g;
}

/** Play a whole game through the projector and report the minute spread. */
function playOut(roster, cfg) {
  const g = gameOf(roster, cfg);
  const order = (id) => roster.findIndex(p => p.id === id);
  const proj = L.project(g, cfg, roster, order);
  const totals = Object.values(proj.totals);
  return {
    proj,
    totals: proj.totals,
    min: Math.min(...totals),
    max: Math.max(...totals),
    spread: Math.max(...totals) - Math.min(...totals),
    sum: totals.reduce((a, b) => a + b, 0),
  };
}

/** Everyone on the court for a projected shift. */
const courtOf = (s) => L.holderIds(s.posOf).concat(s.field);

/* ------------------------------- timing ---------------------------- */
test('a 30-minute running clock divides into six five-minute shifts', () => {
  const cfg = cfgOf();
  eq(L.stintsPerPeriod(cfg), 6, 'shifts');
  eq(L.stintMs(cfg), 5 * MIN, 'shift length');
  eq(L.boundaryMs(cfg, 5), 30 * MIN, 'final boundary is the final buzzer');
});

test('one period means one period — no second half hiding anywhere', () => {
  const cfg = cfgOf();
  eq(L.globalStint(cfg, 1, 0), 0);
  eq(L.globalStint(cfg, 1, 5), 5);
  const { proj } = playOut(team(8), cfg);
  eq(proj.stints.length, 6, 'six shifts and then it is over');
  assert(proj.stints.every(s => s.period === 1), 'every shift is in period 1');
});

test('halves and quarters still work', () => {
  eq(L.stintsPerPeriod(cfgOf({ periods: 2, periodMin: 20, stintMin: 4 })), 5);
  eq(L.globalStint(cfgOf({ periods: 2, periodMin: 20, stintMin: 4 }), 2, 0), 5);
  const { proj } = playOut(team(8), cfgOf({ periods: 4, periodMin: 8, stintMin: 4 }));
  eq(proj.stints.length, 8, 'four quarters of two shifts');
});

test('shifts divide the period evenly rather than leaving a stub', () => {
  const cfg = cfgOf({ periodMin: 20, stintMin: 6 });
  eq(L.stintsPerPeriod(cfg), 3);
  eq(L.stintMs(cfg), (20 * MIN) / 3);
});

/* ------------------------------ fairness --------------------------- */
test('minutes divide evenly when the squad divides evenly', () => {
  // 10 players, 5 on the court, 30 minutes => 15 minutes each, exactly.
  const r = playOut(team(10), cfgOf());
  eq(Object.keys(r.totals).length, 10);
  eq(r.spread, 0, 'spread should be zero');
  eq(r.min, 15 * MIN, 'each player');
});

test('an awkward squad size stays within one shift for everyone', () => {
  for (const n of [6, 7, 8, 9, 11, 12, 13]) {
    const cfg = cfgOf();
    const r = playOut(team(n), cfg);
    assert(r.spread <= L.stintMs(cfg) + 1,
      `${n} players: spread ${(r.spread / MIN).toFixed(2)}m exceeds one shift`);
    eq(Math.round(r.sum), Math.round(cfg.onField * cfg.periods * cfg.periodMin * MIN),
      `${n} players: total court time`);
  }
});

test('the court is always full and never double-books a player', () => {
  const cfg = cfgOf();
  const { proj } = playOut(team(8), cfg);
  for (const s of proj.stints) {
    const court = courtOf(s);
    eq(court.length, cfg.onField, 'court size at shift ' + s.stint);
    eq(new Set(court).size, court.length, 'duplicate player on the court');
  }
});

test('nobody sits out more than two shifts running', () => {
  const cfg = cfgOf();
  const roster = team(8);
  const { proj } = playOut(roster, cfg);
  const off = {};
  roster.forEach(p => { off[p.id] = { run: 0, worst: 0 }; });
  for (const s of proj.stints) {
    const on = new Set(courtOf(s));
    for (const p of roster) {
      const st = off[p.id];
      if (on.has(p.id)) st.run = 0; else st.run++;
      st.worst = Math.max(st.worst, st.run);
    }
  }
  for (const p of roster) {
    assert(off[p.id].worst <= 2, `${p.name} sat out ${off[p.id].worst} shifts running`);
  }
});

/* ------------------------------- rest ------------------------------
   Once minutes are settled there is still a choice to make about *when*
   each child plays, and the answer is: spread the rest out. A child who
   rests r times over a game breaks their playing into at most r+1 runs,
   so the shortest their longest run can possibly be is ceil(plays/(r+1)).
   Where that floor is reachable, the planner is expected to reach it. */
function runsOf(roster, cfg) {
  const { proj } = playOut(roster, cfg);
  const rows = {};
  roster.forEach(p => { rows[p.id] = []; });
  proj.stints.forEach(s => {
    const court = courtOf(s);
    roster.forEach(p => rows[p.id].push(court.includes(p.id)));
  });
  return Object.keys(rows).map(id => {
    const row = rows[id];
    let run = 0, worst = 0;
    row.forEach(on => { run = on ? run + 1 : 0; worst = Math.max(worst, run); });
    return { id, row, worst, plays: row.filter(Boolean).length, rests: row.filter(x => !x).length };
  });
}

/** Adjacent pairs of played shifts, summed over the squad: lower is more rest. */
function churn(roster, cfg) {
  return runsOf(roster, cfg).reduce((total, r) => {
    let run = 0, pairs = 0;
    r.row.forEach(on => { run = on ? run + 1 : 0; if (run >= 2) pairs++; });
    return total + pairs;
  }, 0);
}

test('rest does not quietly regress', () => {
  /* A back-to-back count per squad size, measured once the rest rules were
     in. These are ceilings, not targets: a planner that does better still
     passes, one that slips back does not. The perfect-play lower bounds
     are lower for some sizes, but reaching them needs whole-game lookahead,
     which would cost the self-correction that survives a late arrival or a
     swap made by hand. */
  const ceiling = { 6: 20, 7: 15, 8: 10, 9: 5, 10: 0, 11: 0, 12: 0, 13: 0 };
  for (const n of Object.keys(ceiling)) {
    const got = churn(team(Number(n)), cfgOf());
    assert(got <= ceiling[n],
      `${n} players: ${got} back-to-back shifts, was ${ceiling[n]}`);
  }
});

test('a two-deep bench is as good as it can be, which is not perfect', () => {
  // Seven players with five on the court: two of them must play five of
  // the six shifts, and five plays around one rest is a run of three
  // however you arrange it. An exhaustive search over every legal
  // six-shift rotation confirms somebody on four shifts is also forced
  // to a run of three — so three is the floor here, not a shortcoming.
  const runs = runsOf(team(7), cfgOf());
  const worst = Math.max(...runs.map(r => r.worst));
  eq(worst, 3, 'seven players, five on court: three in a row is the proven optimum');
  // six players is tighter still, and likewise already optimal: everybody
  // rests exactly once, so whoever rests first or last plays the other five
  eq(Math.max(...runsOf(team(6), cfgOf()).map(r => r.worst)), 5);
});

test('an evenly dividing squad never plays anyone twice in a row', () => {
  // 10 players, 5 on court, 6 shifts: three shifts each, perfectly alternating
  for (const r of runsOf(team(10), cfgOf())) {
    eq(r.plays, 3, r.id + ' should play three shifts');
    eq(r.worst, 1, r.id + ' played back-to-back: ' + r.row.map(v => v ? '#' : '.').join(''));
  }
});

test('three shifts running never happens with a bench of three or more', () => {
  for (const n of [8, 9, 10, 11, 12]) {
    for (const r of runsOf(team(n), cfgOf())) {
      assert(r.worst <= 2,
        `${n} players: ${r.id} was left out there for ${r.worst} shifts running`);
    }
  }
});

test('rest is spread even when a position keeps pulling the same few on', () => {
  const pg = pos('pg', [0, 1, 2]);
  const cfg = cfgOf({ positions: [pg] });
  for (const r of runsOf(team(9, [pg]), cfg)) {
    assert(r.worst <= 2, `${r.id} played ${r.worst} shifts running with a position in play`);
  }
});

test('among equals, the child who has been out there longest comes off', () => {
  // both have played the same; a came on at the tip, b came on last shift.
  // Only one can stay, and it must be b — a has been grinding.
  const ctx = {
    fair: { a: 10, b: 10 }, onCourt: ['a', 'b'], posEligible: [],
    lastOff: {}, lastOn: { a: 0, b: 2 },
    order: (id) => (id === 'a' ? 0 : 1),
  };
  eq(L.pickField(['a', 'b'], 1, ctx).join(), 'b', 'the one who has been on longest should come off');
});

test('among equals on the bench, the one who came off longest ago goes on', () => {
  const ctx = {
    fair: { a: 10, b: 10 }, onCourt: [], posEligible: [],
    lastOff: { a: 1, b: 3 }, lastOn: {},
    order: (id) => (id === 'a' ? 1 : 0),      // order would have picked b
    };
  eq(L.pickField(['a', 'b'], 1, ctx).join(), 'a', 'the longer rest should go on first');
});

test('resting people out does not cost anyone a minute', () => {
  // the whole point: rest is chosen only among children who are already level
  eq(playOut(team(10), cfgOf()).spread, 0);
  eq(playOut(team(5), cfgOf()).spread, 0);
  for (const n of [6, 7, 8, 9, 11, 12, 13]) {
    const cfg = cfgOf();
    assert(playOut(team(n), cfg).spread <= L.stintMs(cfg) + 1, n + ' players: minutes drifted');
  }
});

test('a squad smaller than the court puts everyone on for the whole game', () => {
  const r = playOut(team(4), cfgOf());
  eq(r.spread, 0);
  eq(r.min, 30 * MIN, 'everyone plays every minute');
  for (const s of r.proj.stints) eq(courtOf(s).length, 4);
});

test('exactly enough players means no substitutions at all', () => {
  const { proj } = playOut(team(5), cfgOf());
  const first = courtOf(proj.stints[0]).slice().sort().join();
  for (const s of proj.stints) eq(courtOf(s).slice().sort().join(), first, 'lineup should never change');
});

/* ------------------------------ positions -------------------------- */
test('a position is filled at every single shift', () => {
  const pg = pos('pg', [0, 1, 2]);
  const cfg = cfgOf({ positions: [pg] });
  const { proj } = playOut(team(9, [pg]), cfg);
  for (const s of proj.stints) {
    const who = s.posOf.pg;
    assert(who, 'no point guard at shift ' + s.stint);
    assert(['p0', 'p1', 'p2'].includes(who), `${who} is not allowed to play the point`);
  }
});

test('the position holder is never also counted as an ordinary player', () => {
  const pg = pos('pg', [0, 1, 2]);
  const cfg = cfgOf({ positions: [pg] });
  const { proj } = playOut(team(9, [pg]), cfg);
  for (const s of proj.stints) {
    assert(!s.field.includes(s.posOf.pg), 'holder appears in the plain court slots too');
    eq(courtOf(s).length, cfg.onField, 'court size with a position');
  }
});

test('the job spreads among everyone allowed to do it', () => {
  const pg = pos('pg', [0, 1, 2]);
  const cfg = cfgOf({ positions: [pg] });
  const { proj } = playOut(team(9, [pg]), cfg);
  const held = { p0: 0, p1: 0, p2: 0 };
  proj.stints.forEach(s => { held[s.posOf.pg]++; });
  const counts = Object.values(held);
  assert(Math.min(...counts) >= 1, 'somebody eligible never got a turn: ' + JSON.stringify(held));
  assert(Math.max(...counts) - Math.min(...counts) <= 1,
    'the job did not share out evenly: ' + JSON.stringify(held));
});

test('minutes still come out level when a position rotates among plenty', () => {
  const pg = pos('pg', [0, 1, 2, 3, 4]);
  const cfg = cfgOf({ positions: [pg] });
  const r = playOut(team(10, [pg]), cfg);
  eq(r.spread, 0, 'a well-staffed position costs nobody any minutes');
});

test('a position held for a block of shifts stays put inside the block', () => {
  const pg = pos('pg', [0, 1, 2], 3);
  const cfg = cfgOf({ positions: [pg] });
  const { proj } = playOut(team(9, [pg]), cfg);
  const who = proj.stints.map(s => s.posOf.pg);
  eq(who[0], who[1], 'shifts 0 and 1 are the same block');
  eq(who[1], who[2], 'shifts 1 and 2 are the same block');
  assert(who[3] !== who[2], 'the block ended and the job should have moved');
  eq(who[3], who[4], 'shifts 3 and 4 are the same block');
});

test('the scarcest position is filled first, so neither goes begging', () => {
  // p0 is the only point guard, but is also one of three centres. Taking
  // the positions in listed order would hand p0 the centre job and leave
  // the point unfillable; scarcest-first must not.
  const centre = pos('c', [0, 1, 2]);
  const pg = pos('pg', [0]);
  const cfg = cfgOf({ positions: [centre, pg] });   // deliberately the wrong order
  const roster = team(9, [centre, pg]);
  const { proj } = playOut(roster, cfg);
  for (const s of proj.stints) {
    eq(s.posOf.pg, 'p0', 'the only point guard must be at the point');
    assert(s.posOf.c && s.posOf.c !== 'p0', 'the centre job went to somebody else: ' + s.posOf.c);
  }
});

test('a position nobody can fill is simply left empty', () => {
  const pg = pos('pg', []);
  const cfg = cfgOf({ positions: [pg] });
  const { proj } = playOut(team(8, [pg]), cfg);
  for (const s of proj.stints) {
    assert(!s.posOf.pg, 'a position with nobody eligible should stay unfilled');
    eq(s.field.length, cfg.onField, 'its slot becomes an ordinary one');
  }
});

test('a position whose only player went home is refilled by nobody, not by a stranger', () => {
  const pg = pos('pg', [0]);
  const cfg = cfgOf({ positions: [pg] });
  const roster = team(8, [pg]);
  const g = gameOf(roster, cfg);
  const order = (id) => roster.findIndex(p => p.id === id);
  // p0 never turned up, so the lineup is recomputed without them, exactly
  // as setAvailable() does in the app
  g.out = ['p0'];
  const avail = g.squad.filter(id => id !== 'p0');
  g.pending = L.planNext({
    avail, eligible: L.eligibleMap(cfg, roster), posEligible: ['p0'],
    posOf: {}, onCourt: [], fair: Object.fromEntries(avail.map(id => [id, 0])),
    roleMs: {}, lastOff: g.lastOff, order,
  }, cfg, { prevGlobal: null, nextGlobal: 0 });
  const proj = L.project(g, cfg, roster, order);
  for (const s of proj.stints) {
    assert(!s.posOf.pg, 'nobody left who may play the point, so it stays empty');
    assert(!courtOf(s).includes('p0'), 'a player who went home is still on the court');
  }
});

test('one eligible player means they play every shift — documented, not hidden', () => {
  const pg = pos('pg', [0]);
  const cfg = cfgOf({ positions: [pg] });
  const r = playOut(team(10, [pg]), cfg);
  for (const s of r.proj.stints) eq(s.posOf.pg, 'p0');
  eq(r.totals.p0, 30 * MIN, 'the lone point guard plays the whole game');
  assert(r.spread > 0, 'and that unevenness is real, which is why setup warns about it');
});

test('more positions than court slots fills what it can and no more', () => {
  const a = pos('a', [0, 1]), b = pos('b', [2, 3]), c = pos('c', [4, 5]);
  const cfg = cfgOf({ onField: 2, positions: [a, b, c] });
  const { proj } = playOut(team(8, [a, b, c]), cfg);
  for (const s of proj.stints) {
    const court = courtOf(s);
    eq(court.length, 2, 'never more players than the court holds');
    eq(new Set(court).size, 2, 'no duplicates');
    eq(L.holderIds(s.posOf).length, 2, 'two of the three positions get filled');
  }
});

test('two positions never hand the same child both jobs', () => {
  const a = pos('pg', [0, 1, 2]), b = pos('c', [0, 1, 2]);
  const cfg = cfgOf({ positions: [a, b] });
  const { proj } = playOut(team(9, [a, b]), cfg);
  for (const s of proj.stints) {
    assert(s.posOf.pg && s.posOf.c, 'both positions filled');
    assert(s.posOf.pg !== s.posOf.c, 'one child cannot hold two positions at once');
  }
});

test('role time is accounted separately from court time', () => {
  const pg = pos('pg', [0, 1, 2]);
  const cfg = cfgOf({ positions: [pg] });
  const { proj, totals } = playOut(team(9, [pg]), cfg);
  const roleSum = ['p0', 'p1', 'p2'].reduce((t, id) => t + L.roleTotal(proj.roleTotals, id), 0);
  eq(roleSum, 30 * MIN, 'the point is manned for every minute of the game');
  for (const id of ['p0', 'p1', 'p2']) {
    assert(L.roleTotal(proj.roleTotals, id) <= totals[id] + 1,
      `${id} cannot have spent longer at the point than on the court`);
  }
});

test('at a break the plan starts from the next period, not the one just played', () => {
  const cfg = cfgOf({ periods: 2, periodMin: 10, stintMin: 5 });
  const roster = team(8);
  const order = (id) => roster.findIndex(p => p.id === id);
  const g = gameOf(roster, cfg);
  // half time: the second of this period's two shifts has been banked
  g.state = 'break'; g.period = 1; g.stint = 1;
  g.clockMs = 10 * MIN; g.segStart = 10 * MIN;
  g.field = ['p0', 'p1', 'p2', 'p3', 'p4'];
  roster.forEach(p => { g.played[p.id] = 0; });
  ['p0', 'p1', 'p2', 'p3', 'p4'].forEach(id => { g.played[id] = 10 * MIN; });

  const proj = L.project(g, cfg, roster, order);
  eq(proj.stints.length, 2, 'only the second period remains');
  assert(proj.stints.every(s => s.period === 2),
    'a shift from the period just finished was replayed: ' +
    JSON.stringify(proj.stints.map(s => 'P' + s.period + 'S' + s.stint)));
  const added = Object.keys(proj.totals).reduce((a, id) => a + (proj.totals[id] - (g.played[id] || 0)), 0);
  eq(Math.round(added / MIN), cfg.onField * 10, 'projected minutes inflated past the final buzzer');
});

/* --------------------------- self-correction ----------------------- */
test('a player who arrives late still gets caught up', () => {
  const cfg = cfgOf();
  const roster = team(8);
  const order = (id) => roster.findIndex(p => p.id === id);
  const g = gameOf(roster, cfg);

  // half the game gone; seven players have 10 minutes each, one has none
  const latecomer = 'p7';
  roster.forEach(p => { g.played[p.id] = p.id === latecomer ? 0 : 10 * MIN; });
  g.state = 'live';
  g.stint = 2; g.clockMs = 15 * MIN; g.segStart = 15 * MIN;
  g.field = ['p0', 'p1', 'p2', 'p3', 'p4'];

  const proj = L.project(g, cfg, roster, order);
  const on = proj.stints.filter(s => courtOf(s).includes(latecomer)).length;
  assert(on >= 3, `the latecomer only got ${on} of the remaining shifts`);
});

test('a manual swap does not throw the plan off', () => {
  const cfg = cfgOf();
  const roster = team(8);
  const order = (id) => roster.findIndex(p => p.id === id);
  const g = gameOf(roster, cfg);
  g.state = 'live'; g.stint = 0; g.clockMs = 2 * MIN; g.segStart = 0;
  g.field = ['p0', 'p1', 'p2', 'p3', 'p4'];
  // the coach pulls p0 for p7 on a whim
  g.field = ['p7', 'p1', 'p2', 'p3', 'p4'];
  const proj = L.project(g, cfg, roster, order);
  const totals = Object.values(proj.totals);
  const spread = Math.max(...totals) - Math.min(...totals);
  assert(spread <= L.stintMs(cfg) + 1,
    `spread after a manual swap was ${(spread / MIN).toFixed(2)}m`);
});

/* -------------------------- the small helpers ---------------------- */
test('holderIds and onCourt agree about who is out there', () => {
  const g = { posOf: { pg: 'p0', c: 'p1' }, field: ['p2', 'p3', 'p4'] };
  eq(L.holderIds(g.posOf).join(), 'p0,p1');
  eq(L.onCourt(g).join(), 'p0,p1,p2,p3,p4');
  eq(L.roleOfPlayer(g.posOf, 'p1'), 'c');
  eq(L.roleOfPlayer(g.posOf, 'p3'), null);
});

test('an empty position map is harmless everywhere', () => {
  eq(L.holderIds(undefined).length, 0);
  eq(L.onCourt({ posOf: {}, field: ['p1'] }).join(), 'p1');
  eq(L.roleTotal({}, 'p1'), 0);
  eq(L.roleMsOf(undefined, 'pg', 'p1'), 0);
});

test('eligibleMap reads the roster, not the other way round', () => {
  const pg = pos('pg', [0, 2]);
  const m = L.eligibleMap(cfgOf({ positions: [pg] }), team(4, [pg]));
  eq(m.pg.join(), 'p0,p2');
});

/* ------------------------------- report ---------------------------- */
console.log(`${pass} passed, ${fail} failed`);
if (fail) {
  console.log('\nFailures:');
  failures.forEach(f => console.log('  - ' + f));
  process.exit(1);
}
