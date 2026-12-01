/**
 * Drives PlayTime Hoops through a whole game against a minimal DOM stub,
 * then through saving that game and reading the season back.
 *
 * This will not tell you whether it looks right — it tells you that every
 * screen, sheet and state transition actually builds without throwing,
 * which is the failure mode a rewrite is most likely to have.
 *
 * Run with:  node test/basketball.smoke.test.mjs
 */
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, '..', 'basketball', 'index.html'), 'utf8');

/* ---------------------------- the DOM stub -------------------------- */
function makeEl(tag) {
  const el = {
    nodeType: 1, tagName: String(tag).toUpperCase(),
    childNodes: [], parentNode: null,
    attrs: {}, style: {}, value: '', _text: '', _class: '',
    get className() { return el._class; },
    set className(v) { el._class = String(v); },
    get classList() {
      const list = () => el._class.split(/\s+/).filter(Boolean);
      return {
        contains: (c) => list().includes(c),
        add: (c) => { if (!list().includes(c)) el._class = (el._class + ' ' + c).trim(); },
        remove: (c) => { el._class = list().filter(x => x !== c).join(' '); },
        toggle: (c, force) => {
          const on = force === undefined ? !list().includes(c) : !!force;
          on ? el.classList.add(c) : el.classList.remove(c);
        },
      };
    },
    get textContent() { return el._text; },
    set textContent(v) { el._text = String(v); el.childNodes = []; },
    setAttribute: (k, v) => { el.attrs[k] = String(v); if (k === 'id') el.id = String(v); },
    getAttribute: (k) => (k in el.attrs ? el.attrs[k] : null),
    removeAttribute: (k) => { delete el.attrs[k]; },
    appendChild: (c) => { c.parentNode = el; el.childNodes.push(c); return c; },
    append: (...kids) => {
      kids.filter(k => k != null && k !== false).forEach(k => {
        el.appendChild(typeof k === 'object' ? k : document.createTextNode(String(k)));
      });
    },
    replaceChildren: (...kids) => {
      el.childNodes = [];
      kids.filter(Boolean).forEach(k => el.appendChild(k));
    },
    remove: () => {
      const p = el.parentNode;
      if (p) p.childNodes = p.childNodes.filter(c => c !== el);
      el.parentNode = null;
    },
    addEventListener: (type, fn) => { (el.handlers[type] || (el.handlers[type] = [])).push(fn); },
    removeEventListener: () => {},
    focus: () => {},
    matches: () => false,
    handlers: {},
    click() { (el.handlers.click || []).forEach(f => f({ target: el, preventDefault() {} })); },
  };
  return el;
}

const root = makeEl('body');
const appEl = makeEl('div'); appEl.setAttribute('id', 'app');
const layerEl = makeEl('div'); layerEl.setAttribute('id', 'layer');
root.appendChild(appEl); root.appendChild(layerEl);

function walk(node, fn) {
  fn(node);
  (node.childNodes || []).forEach(c => walk(c, fn));
}

const store = new Map();
const timers = [];

globalThis.document = {
  documentElement: makeEl('html'),
  body: root,
  visibilityState: 'visible',
  createElement: makeEl,
  createTextNode: (t) => ({ nodeType: 3, textContent: String(t), childNodes: [] }),
  getElementById: (id) => { let found = null; walk(root, n => { if (n.id === id) found = n; }); return found; },
  querySelector: () => null,
  addEventListener: () => {},
};
globalThis.window = { addEventListener: () => {} };
Object.defineProperty(globalThis, 'navigator', {
  value: { vibrate: () => true, clipboard: { writeText: async () => {} } },
  configurable: true, writable: true,
});
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.setInterval = () => 0;             // do not keep node alive
globalThis.setTimeout = (fn) => { timers.push(fn); return timers.length; };
globalThis.clearTimeout = () => {};
globalThis.confirm = () => true;
globalThis.Blob = class { constructor(parts) { this.parts = parts; } };
globalThis.URL = { createObjectURL: () => 'blob:stub', revokeObjectURL: () => {} };

/* --------------------------- load the app --------------------------- */
const open = html.lastIndexOf('<script>');
const shut = html.lastIndexOf('</' + 'script>');
const src = html.slice(open + '<script>'.length, shut);

const EXPORTS = [
  'S', 'render', 'tick', 'startClock', 'pauseClock', 'applySubs', 'startNextPeriod',
  'endGame', 'swap', 'setAvailable', 'addScore', 'removeScore', 'undo', 'open', 'close',
  'save', 'newGame', 'computePending', 'syncClock', 'setClock', 'raiseDue', 'periodMs',
  'boundaryMs', 'stintsPerPeriod', 'onCourt', 'holderIds', 'roleOfPlayer', 'playedNow',
  'uid', 'go', 'addPosition', 'saveFinishedGame', 'gameRecord', 'score', 'pointsBy',
  'backupBlob', 'importBackup', 'seasonTotals', 'gamesIn', 'todayISO', 'downloadBackup',
  'gameSummary', 'seasonSummary', 'seasonRecord', 'prettyDate', 'avg1',
];
const app = new Function(
  src + '\n;return {' +
  EXPORTS.map(n => (n === 'S' ? 'get S(){return S}, set S(v){S=v}' : n)).join(',') +
  '};'
)();

/* ------------------------------ harness ----------------------------- */
let pass = 0, fail = 0;
const failures = [];
function test(name, fn) {
  try { fn(); pass++; }
  catch (e) { fail++; failures.push(`${name}\n    ${e.stack.split('\n').slice(0, 3).join('\n    ')}`); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
function eq(a, b, msg) {
  if (a !== b) throw new Error(`${msg || 'not equal'}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);
}
/** Text of everything currently on screen. */
function screenText(node) {
  let out = '';
  walk(node || root, n => {
    if (n.nodeType === 3) out += n.textContent + ' ';
    else if (n._text) out += n._text + ' ';
  });
  return out;
}
const shows = (s) => screenText().includes(s);
function buttons(node) {
  const found = [];
  walk(node || root, n => { if (n.tagName === 'BUTTON') found.push(n); });
  return found;
}
const nameOf = (id) => (app.S.roster.find(x => x.id === id) || {}).name;

/** Wind the clock forward without waiting for real time. */
function advance(ms) {
  const g = app.S.game;
  app.syncClock();
  g.clockMs = Math.min(app.periodMs(app.S.cfg), g.clockMs + ms);
  g.runBase = g.clockMs;
  g.runFrom = Date.now();
  app.tick();
}

/* =========================== the walkthrough ======================== */

test('cold start renders the empty-team screen', () => {
  app.render();
  assert(shows('PlayTime'), 'wordmark missing');
  assert(shows('Add players'), 'no call to action for an empty roster');
});

test('the defaults are a 30-minute running clock, five a side', () => {
  const cfg = app.S.cfg;
  eq(cfg.periods, 1, 'one period');
  eq(cfg.periodMin, 30);
  eq(cfg.stintMin, 5);
  eq(cfg.onField, 5);
  eq(app.stintsPerPeriod(cfg), 6, 'six shifts of five minutes');
});

test('its storage key is its own, so the soccer app is untouched', () => {
  app.save(true);
  assert(store.has('playtime.bb.v1'), 'did not write its own key: ' + [...store.keys()]);
  assert(!store.has('playtime.v3'), 'wrote to the soccer app key');
});

test('a roster can be built and every player shows up', () => {
  const S = app.S;
  ['Maya', 'Jonah', 'Ellis', 'Priya', 'Rio', 'Sam', 'Ada', 'Theo', 'Nina'].forEach(name => {
    const p = { id: app.uid(), name, pos: {} };
    S.roster.push(p);
    S.lastSquad.push(p.id);
  });
  app.render();
  eq(S.roster.length, 9);
  assert(shows('Maya') && shows('Nina'), 'roster tiles missing');
  assert(shows('9 of 9'), 'attendance count wrong: ' + screenText().slice(0, 200));
});

test('adding a player keeps the cursor in the box and does not flash', () => {
  const S = app.S;
  app.open('setup', { tab: 'team' });
  let input = null;
  walk(layerEl, n => { if (n.attrs && n.attrs['aria-label'] === 'New player name') input = n; });
  assert(input, 'no player-name field');
  const sheetBefore = layerEl.childNodes[0];

  input.value = 'Odette';
  buttons(layerEl).find(b => screenText(b).trim() === 'Add').click();

  eq(S.roster.length, 10, 'the player was not added');
  eq(S.roster[9].name, 'Odette');
  eq(input.value, '', 'the box was not cleared for the next name');

  // the regression this guards: a re-render would replace the input the
  // coach is typing into, dropping focus and replaying the sheet animation
  let stillThere = false;
  walk(layerEl, n => { if (n === input) stillThere = true; });
  assert(stillThere, 'the input was destroyed - focus and the keyboard go with it');
  assert(layerEl.childNodes[0] === sheetBefore, 'the whole sheet was rebuilt');
  assert(screenText(layerEl).includes('Odette'), 'the new player is not in the list');

  // a duplicate name is refused without disturbing anything either
  input.value = 'Odette';
  buttons(layerEl).find(b => screenText(b).trim() === 'Add').click();
  eq(S.roster.length, 10, 'a duplicate name was accepted');
  eq(input.value, '', 'the box should still clear');

  // and removing takes just that row out
  const rowCount = () => {
    let n = 0;
    walk(layerEl, x => { if (String(x.className || '').split(' ').includes('bar-row')) n++; });
    return n;
  };
  const before = rowCount();
  buttons(layerEl).filter(b => screenText(b).trim() === 'Remove').pop().click();
  eq(app.S.roster.length, 9, 'remove did not take');
  eq(rowCount(), before - 1, 'the removed row is still on screen');
  app.close();
});

test('the team screen offers a date and an opponent for today', () => {
  app.render();
  assert(shows("Today's game"), 'no fixture section');
  let date = null, opp = null;
  walk(appEl, n => {
    if (n.attrs && n.attrs.type === 'date') date = n;
    if (n.attrs && n.attrs.placeholder === 'Opponent (optional)') opp = n;
  });
  assert(date, 'no date field');
  assert(opp, 'no opponent field');
  (opp.handlers.input || []).forEach(f => f({ target: { value: 'Hawks' } }));
  eq(app.S.next.opponent, 'Hawks', 'opponent not stored');
  (date.handlers.change || []).forEach(f => f({ target: { value: '2026-11-29' } }));
  eq(app.S.next.date, '2026-11-29', 'date not stored');
});

test('a season name is set in setup and remembered', () => {
  app.open('setup', { tab: 'team' });
  let season = null;
  walk(layerEl, n => { if (n.attrs && n.attrs['aria-label'] === 'Season or team name') season = n; });
  assert(season, 'no season field');
  (season.handlers.input || []).forEach(f => f({ target: { value: 'Rockets · Winter 2026' } }));
  eq(app.S.season.name, 'Rockets · Winter 2026');
  app.close();
  app.render();
  assert(shows('Rockets'), 'season name not shown on the team screen');
});

/* ------------------------------ positions --------------------------- */
test('adding a position makes everybody eligible and opens its editor', () => {
  app.addPosition('Point guard', 'PG');
  eq(app.S.cfg.positions.length, 1);
  const pg = app.S.cfg.positions[0];
  eq(app.S.roster.every(p => p.pos[pg.id]), true, 'a new position should start open to all');
  assert(shows('Who can play it'), 'the editor did not open: ' + screenText(layerEl).slice(0, 200));
});

test('eligibility is narrowed by tapping names, and warns when it gets thin', () => {
  const S = app.S;
  const pg = S.cfg.positions[0];
  // only Maya, Jonah and Ellis bring the ball up
  const allowed = ['Maya', 'Jonah', 'Ellis'];
  S.roster.forEach(p => { if (!allowed.includes(p.name)) delete p.pos[pg.id]; });
  app.open('setup', { tab: 'position', posId: pg.id });
  assert(shows('3 of 9'), 'eligibility count wrong: ' + screenText(layerEl).slice(0, 300));

  // down to one and the app says so out loud
  S.roster.forEach(p => { if (p.name !== 'Maya') delete p.pos[pg.id]; });
  app.open('setup', { tab: 'position', posId: pg.id });
  assert(shows('Only one player can fill this'), 'no warning for a one-player position');

  // put it back to three
  S.roster.forEach(p => { if (allowed.includes(p.name)) p.pos[pg.id] = true; });
  app.close();
});

test('the positions list and the team list both show the tag', () => {
  app.open('setup', { tab: 'positions' });
  assert(shows('Point guard'), 'position not listed');
  assert(shows('3 of 9 eligible'), 'eligibility summary wrong: ' + screenText(layerEl).slice(0, 300));
  app.open('setup', { tab: 'team' });
  assert(shows('PG'), 'no tag against the players');
  app.close();
});

/* ------------------------------ the game ---------------------------- */
test('starting a game shows a lineup with a point guard in it', () => {
  const S = app.S;
  S.game = app.newGame(S.lastSquad.slice());
  app.render();
  const pg = S.cfg.positions[0];
  const p = S.game.pending;
  assert(p.posOf[pg.id], 'nobody was given the point');
  eq(p.field.length + app.holderIds(p.posOf).length, S.cfg.onField, 'starting five size');
  assert(!p.field.includes(p.posOf[pg.id]), 'the point guard is double-booked');
  assert(shows('Tip off'), 'no tip-off button');
  assert(shows('If it all goes to plan'), 'no projection');
  assert(shows('PG'), 'no position tag on the lineup');
});

test('the game carries the season, date and opponent it was created with', () => {
  const m = app.S.game.meta;
  eq(m.season, 'Rockets · Winter 2026');
  eq(m.date, '2026-11-29');
  eq(m.opponent, 'Hawks');
});

test('tapping a starter then a bench player swaps them in the lineup', () => {
  const g = app.S.game;
  const held = app.holderIds(g.pending.posOf);
  const before = g.pending.field.slice();
  const benchId = g.squad.find(id => !before.includes(id) && !held.includes(id));
  const starter = before[0];
  const chipFor = (id) => buttons(appEl).find(b => /\bchip\b/.test(b.className) && screenText(b).startsWith(nameOf(id)));
  chipFor(starter).click();
  assert(shows('Now tap who swaps with them'), 'no pick prompt');
  chipFor(benchId).click();
  const after = app.S.game.pending.field;
  assert(after.includes(benchId) && !after.includes(starter), 'swap did not take');
  eq(after.length, before.length, 'court size changed');
});

test('tip-off puts the planned five on the court and starts the clock', () => {
  const S = app.S;
  const planned = app.holderIds(S.game.pending.posOf).concat(S.game.pending.field).sort().join();
  app.startClock();
  eq(S.game.state, 'live');
  eq(S.game.running, true);
  eq(app.onCourt(S.game).slice().sort().join(), planned, 'a different five took the court');
  assert(shows('Next sub in'), 'hero label missing: ' + screenText(appEl).slice(0, 200));
  assert(shows('Shift 1 of 6'), 'shift counter wrong');
  assert(!shows('1st half'), 'a one-period game should never mention halves');
});

test('scoring has a dock row of its own, not a little square', () => {
  const btn = buttons(appEl).find(b => String(b.className).split(' ').includes('score'));
  assert(btn, 'no prominent score button in the dock');
  assert(String(btn.className).split(' ').includes('big'), 'the score button is not full size');
  assert(screenText(btn).includes('Score'), 'the score button is not labelled');
  const sc = app.score(app.S.game);
  assert(screenText(btn).includes(String(sc.us)), 'the score button does not show the score');
  btn.click();
  assert(shows('Who scored?'), 'the score button did not open the scoring sheet');
  app.close();
});

test('the buzzer goes at the shift boundary without pausing the clock', () => {
  advance(5 * 60000);
  const g = app.S.game;
  eq(g.due, true, 'sub not flagged as due');
  eq(g.running, true, 'a substitution alert must not stop the game clock');
  assert(shows('Sub them now'), 'no sub prompt: ' + screenText(appEl).slice(0, 300));
});

test('"subs made" applies exactly the lineup that was on screen', () => {
  const g = app.S.game;
  const promised = { out: g.pending.out.slice(), in: g.pending.in.slice() };
  const before = app.onCourt(g).length;
  app.applySubs();
  const after = app.onCourt(g);
  promised.out.forEach(id => assert(!after.includes(id), 'a player named to come off is still on'));
  promised.in.forEach(id => assert(after.includes(id), 'a player named to come on is not on'));
  eq(before, after.length, 'court changed size');
  eq(g.due, false);
  eq(g.stint, 1);
});

test('minutes are credited from the real clock, not the plan', () => {
  const g = app.S.game;
  const played = Object.values(g.played).filter(v => v > 0);
  eq(played.length, 5, 'exactly the five who were on should have minutes');
  played.forEach(v => eq(Math.round(v / 1000), 300, 'each should have five minutes'));
});

test('time at the point is banked separately from time on the court', () => {
  const g = app.S.game;
  const pg = app.S.cfg.positions[0];
  const held = Object.values(g.roleMs[pg.id] || {}).reduce((a, b) => a + b, 0);
  eq(Math.round(held / 1000), 300, 'the point was manned for the whole first shift');
});

/* ------------------------------ scoring ----------------------------- */
test('baskets are worth one, two or three and add up', () => {
  const g = app.S.game;
  const court = app.onCourt(g);
  app.addScore(true, court[0], 3);
  app.addScore(true, court[1], 2);
  app.addScore(true, court[0], 1);
  app.addScore(false, null, 2);
  const sc = app.score(g);
  eq(sc.us, 6, 'our score');
  eq(sc.them, 2, 'their score');
  const by = app.pointsBy(g);
  eq(by[court[0]], 4, 'a three and a free throw');
  eq(by[court[1]], 2);
});

test('a basket is undoable and says what it will undo', () => {
  const g = app.S.game;
  const n = g.scores.length;
  app.render();
  assert(shows('Undo basket'), 'no labelled undo: ' + screenText(appEl).slice(0, 300));
  const btn = buttons(appEl).find(b => screenText(b).includes('Undo basket'));
  btn.click();
  eq(app.S.game.scores.length, n - 1, 'undo did not remove the basket');
  eq(app.score(app.S.game).them, 0, 'the opponent basket should be gone');
});

test('the scoring sheet picks a value first, then a name', () => {
  app.open('score');
  assert(shows('Who scored?'), 'scoring sheet missing');
  assert(shows('Free throw') && shows('Field goal') && shows('Three'), 'no shot-value selector');
  assert(shows('Tap a name to give them 2 points.'), 'default value should be two');
  const three = buttons(layerEl).find(b => screenText(b).startsWith('3'));
  three.click();
  assert(shows('Tap a name to give them 3 points.'), 'selector did not change the value');
  const g = app.S.game;
  const scorer = app.onCourt(g)[0];
  const before = app.score(g).us;
  buttons(layerEl).find(b => /\btile\b/.test(b.className) && screenText(b).startsWith(nameOf(scorer))).click();
  eq(app.score(app.S.game).us, before + 3, 'tapping a name should score the selected value');
  app.close();
});

/* --------------------------- mid-game edits ------------------------- */
test('swapping the point guard off hands the point over', () => {
  const g = app.S.game;
  const pg = app.S.cfg.positions[0];
  const holder = g.posOf[pg.id];
  assert(holder, 'nobody at the point');
  const benchId = g.squad.find(id => !app.onCourt(g).includes(id) && !g.out.includes(id));
  app.swap(holder, benchId);
  const g2 = app.S.game;
  eq(g2.posOf[pg.id], benchId, 'the point did not travel with the slot');
  assert(!app.onCourt(g2).includes(holder), 'the old point guard is still out there');
  eq(app.onCourt(g2).length, app.S.cfg.onField, 'court size after a manual swap');
  app.undo();
});

test('a manual swap of two ordinary players moves both', () => {
  const g = app.S.game;
  const onId = g.field[0];
  const benchId = g.squad.find(id => !app.onCourt(g).includes(id) && !g.out.includes(id));
  app.swap(onId, benchId);
  const g2 = app.S.game;
  assert(g2.field.includes(benchId), 'bench player did not come on');
  assert(!app.onCourt(g2).includes(onId), 'court player did not come off');
  eq(app.onCourt(g2).length, app.S.cfg.onField, 'court size');
});

test('sending the point guard home refills the point from the eligible list', () => {
  const S = app.S;
  const pg = S.cfg.positions[0];
  const victim = S.game.posOf[pg.id];
  app.setAvailable(victim, false);
  const g2 = app.S.game;
  assert(g2.out.includes(victim), 'not marked as gone');
  assert(!app.onCourt(g2).includes(victim), 'still on the court');
  const next = g2.posOf[pg.id];
  assert(next && next !== victim, 'the point was not refilled');
  assert(S.roster.find(p => p.id === next).pos[pg.id], 'the point went to somebody not allowed it');
  eq(app.onCourt(g2).length, S.cfg.onField, 'the court should be refilled');
  app.setAvailable(victim, true);   // they came back
});

/* ------------------------------- sheets ----------------------------- */
test('the game menu lists every page and each page builds', () => {
  app.open('sheet', { tab: 'menu' });
  for (const t of ['Fix the clock', 'Scoring', 'Swap two players now',
                   'Late arrival or gone home', 'Minutes so far', 'Rotation plan',
                   'End the game', 'Setup'])
    assert(shows(t), 'menu missing: ' + t);
  const first = buttons(layerEl).find(b => screenText(b).includes('Fix the clock'));
  first.click();
  assert(shows('Jump to a sub'), 'clock page did not open from the menu');
  const back = buttons(layerEl).find(b => b.attrs['aria-label'] === 'Back');
  assert(back, 'no back button on a page');
  back.click();
  assert(shows('Minutes so far'), 'back did not return to the menu');
  app.close();
});

test('every sheet builds without throwing', () => {
  for (const tab of ['menu', 'minutes', 'scoring', 'squad', 'roster', 'clock', 'end', 'rotation']) {
    app.open('sheet', { tab });
    assert(layerEl.childNodes.length > 0, 'sheet ' + tab + ' rendered nothing');
  }
  for (const tab of ['team', 'game', 'positions', 'app']) {
    app.open('setup', { tab });
    assert(shows('Setup'), 'setup sheet missing on tab ' + tab);
  }
  app.open('setup', { tab: 'position', posId: app.S.cfg.positions[0].id });
  assert(shows('Who can play it'), 'position editor missing');
  app.open('backup');
  assert(shows('Export a backup file'), 'backup sheet missing');
  app.close();
  walk(layerEl, n => assert(!/\bsheet\b/.test(n.className || ''), 'a sheet is still open'));
});

test('positions and format are locked while a game is on', () => {
  app.open('setup', { tab: 'game' });
  assert(shows('locked while a game is on'), 'format not locked mid-game');
  app.open('setup', { tab: 'positions' });
  assert(shows('Positions are locked'), 'positions not locked mid-game');
  app.close();
});

test('moving the clock moves the minutes of whoever is on the court', () => {
  const g = app.S.game;
  app.syncClock();
  const before = Object.fromEntries(g.squad.map(id => [id, app.playedNow(g, id)]));
  const court = app.onCourt(g);
  const t = g.clockMs;
  app.setClock(t + 3 * 60000);
  const g2 = app.S.game;
  g2.squad.forEach(id => {
    const d = app.playedNow(g2, id) - before[id];
    if (court.includes(id)) assert(Math.abs(d - 3 * 60000) < 100, `${nameOf(id)} on the court should gain 3:00, gained ${d}ms`);
    else assert(Math.abs(d) < 100, `${nameOf(id)} on the bench should gain nothing, gained ${d}ms`);
  });
  app.setClock(t);
});

/* --------------------------- the final buzzer ----------------------- */
test('a one-period game goes straight from the clock to full time', () => {
  const g = app.S.game;
  app.syncClock();
  g.clockMs = app.periodMs(app.S.cfg) - 1000;
  g.runBase = g.clockMs; g.runFrom = Date.now();
  advance(2000);
  eq(app.S.game.state, 'ft', 'should be full time, not a break');
  assert(!shows('Half time'), 'a one-period game must never show a break');
});

test('the final screen shows the box score and offers to save it', () => {
  assert(shows('Final'), 'no full-time curtain');
  assert(shows('Box score'), 'no box score');
  assert(shows('Save to the season'), 'no save button');
  assert(shows('Rockets · Winter 2026'), 'does not say where it will be saved');
  // the notes field is on this screen, as promised
  let notes = null;
  walk(layerEl, n => { if (n.tagName === 'TEXTAREA') notes = n; });
  assert(notes, 'no notes field');
  (notes.handlers.input || []).forEach(f => f({ target: { value: 'Short bench, Maya everywhere.' } }));
  eq(app.S.game.meta.notes, 'Short bench, Maya everywhere.');
});

test('the record carries points, minutes and role time per player', () => {
  const rec = app.gameRecord(app.S.game);
  eq(rec.season, 'Rockets · Winter 2026');
  eq(rec.date, '2026-11-29');
  eq(rec.opponent, 'Hawks');
  eq(rec.notes, 'Short bench, Maya everywhere.');
  eq(rec.players.length, app.S.game.squad.length, 'every player in the box score');
  rec.players.forEach(p => {
    assert(typeof p.name === 'string' && p.name.length, 'a player lost their name');
    assert(p.ms >= 0 && p.pts >= 0, 'negative points or minutes');
  });
  const totalPts = rec.players.reduce((a, p) => a + p.pts, 0);
  assert(totalPts <= rec.final.us, 'attributed points exceed the team score');
  const totalMs = rec.players.reduce((a, p) => a + p.ms, 0);
  eq(Math.round(totalMs / 60000), app.S.cfg.onField * app.S.cfg.periodMin,
    'total court time should be five players for thirty minutes');
  // the role ledger is denormalised alongside
  const pg = app.S.cfg.positions[0];
  const roleMs = rec.players.reduce((a, p) => a + ((p.roles || {})[pg.id] || 0), 0);
  eq(Math.round(roleMs / 60000), app.S.cfg.periodMin, 'the point was manned all game');
});

test('saving files the game under the season and clears the board', () => {
  const g = app.S.game;
  const id = app.saveFinishedGame(g);
  eq(app.S.game, null, 'the game should be over');
  eq(app.S.history.length, 1, 'nothing was saved');
  eq(app.S.history[0].id, id, 'saveFinishedGame should report the id it saved');
  eq(app.S.next.opponent, '', 'the next fixture should be cleared for the next week');
  app.render();
  assert(shows('1 game saved'), 'the team screen does not mention the saved game');
});

/* ------------------------------ the season -------------------------- */
test('the season screen totals points and minutes per player', () => {
  app.go('season', { season: 'Rockets · Winter 2026' });
  assert(shows('Rockets'), 'season title missing');
  assert(shows('Leading the season'), 'no leaders');
  assert(shows('Every player'), 'no stat table');
  assert(shows('Ppg') && shows('Mpg'), 'missing averages: ' + screenText(appEl).slice(0, 400));
  assert(shows('Game by game'), 'no game list');
  assert(shows('Hawks'), 'the opponent is not listed');
});

test('the stat table sorts when a header is tapped', () => {
  const header = buttons(appEl).find(b => screenText(b).trim().startsWith('Min'));
  assert(header, 'no Min column header');
  header.click();
  assert(/Min\s+↓/.test(screenText(appEl)), 'sorting did not take: ' + screenText(appEl).slice(0, 400));
  header.click();
  assert(/Min\s+↑/.test(screenText(appEl)), 'tapping again should reverse the sort');
});

test('season totals match the single game they came from', () => {
  const games = app.gamesIn('Rockets · Winter 2026');
  eq(games.length, 1);
  const rows = app.seasonTotals(games);
  eq(rows.length, games[0].players.length, 'one row per player');
  rows.forEach(r => eq(r.games, 1, r.name + ' should have played one game'));
  const pts = rows.reduce((a, r) => a + r.pts, 0);
  eq(pts, games[0].players.reduce((a, p) => a + p.pts, 0), 'points lost in aggregation');
});

test('tapping a game opens its box score and its scoring ledger', () => {
  const row = buttons(appEl).find(b => /\bgamerow\b/.test(b.className));
  assert(row, 'no game row to tap');
  row.click();
  assert(shows('Box score'), 'no box score on the saved game');
  assert(shows('How it was scored'), 'no scoring ledger');
  assert(shows('Short bench'), 'the notes did not survive the save');
  assert(shows('Copy summary'), 'no way to copy it to the team chat');
});

test('a saved game can be deleted from its own screen', () => {
  const del = buttons(appEl).find(b => screenText(b).includes('Delete this game'));
  assert(del, 'no delete button');
  const keep = JSON.parse(JSON.stringify(app.S.history));
  del.click();
  eq(app.S.history.length, 0, 'the game was not deleted');
  assert(shows('No games saved yet'), 'did not fall back to the empty season');
  app.S.history = keep;             // put it back for the backup test
  app.go('season', { season: 'Rockets · Winter 2026' });
});

/* ------------------------------- backup ----------------------------- */
test('a backup round-trips the whole season', () => {
  const blob = app.backupBlob();
  const parsed = JSON.parse(blob);
  eq(parsed.app, 'playtime-basketball');
  eq(parsed.history.length, 1, 'the game is not in the backup');
  eq(parsed.roster.length, 9, 'the roster is not in the backup');
  eq(parsed.cfg.positions.length, 1, 'the positions are not in the backup');

  app.S.history = [];
  app.importBackup(blob);
  eq(app.S.history.length, 1, 'the game did not come back');
  eq(app.S.history[0].opponent, 'Hawks', 'the game came back wrong');

  // importing the same file again must not duplicate it
  app.importBackup(blob);
  eq(app.S.history.length, 1, 'a second import duplicated the game');
});

test('rubbish in the import is refused rather than swallowed', () => {
  const n = app.S.history.length;
  app.importBackup('not json at all');
  app.importBackup('{"app":"something-else","history":[]}');
  eq(app.S.history.length, n, 'a bad file changed the season');
});

test('exporting does not throw', () => {
  app.downloadBackup();
});

/* The two summaries only ever run inside an async clipboard call, where a
   throw would be swallowed, so they are worth calling in the open. */
test('a game summary reads like something you would paste into the team chat', () => {
  const rec = app.gamesIn('Rockets · Winter 2026')[0];
  const text = app.gameSummary(rec);
  assert(text.includes('Rockets'), 'no season: ' + text);
  assert(text.includes('Hawks'), 'no opponent: ' + text);
  assert(/Won|Lost|Tied/.test(text), 'no result: ' + text);
  assert(text.includes('Points:'), 'no scorers: ' + text);
  assert(text.includes('Minutes:'), 'no minutes: ' + text);
  assert(text.includes('Short bench'), 'the notes did not make it: ' + text);
  rec.players.filter(p => p.pts > 0).forEach(p =>
    assert(text.includes(p.name + ' ' + p.pts), 'missing scorer ' + p.name));
});

test('a season summary lists every player with their averages', () => {
  const games = app.gamesIn('Rockets · Winter 2026');
  const rows = app.seasonTotals(games);
  const text = app.seasonSummary('Rockets · Winter 2026', games, rows);
  assert(text.startsWith('Rockets'), 'no season name: ' + text);
  assert(/\d+-\d+/.test(text), 'no win-loss record: ' + text);
  rows.forEach(r => assert(text.includes(r.name), 'missing player ' + r.name));
  assert(text.includes('pts ('), 'no per-game average: ' + text);
});

test('dates and averages render for a human, not a machine', () => {
  eq(app.prettyDate('2026-11-29'), 'Sun 29 Nov');
  eq(app.prettyDate('2026-11-29', true), 'Sun 29 Nov 2026');
  eq(app.prettyDate(''), '', 'a missing date should not read "NaN"');
  eq(app.avg1(14, 4), '3.5');
  eq(app.avg1(12, 4), '3', 'a whole number should not read "3.0"');
  eq(app.avg1(5, 0), '—', 'no games means no average, not a division by zero');
});

/* --------------------------- the rotation chart --------------------- */
/** Every element carrying a class, anywhere on screen. */
function byClass(cls, node) {
  const found = [];
  walk(node || root, n => {
    if (String(n.className || '').split(' ').includes(cls)) found.push(n);
  });
  return found;
}

test('the lineup screen draws the rotation as a chart, not just a list', () => {
  const S = app.S;
  S.game = app.newGame(S.lastSquad.slice());
  app.render();

  const rows = byClass('gantt-row', appEl).filter(r => !String(r.className).includes('gantt-head'));
  eq(rows.length, S.game.squad.length, 'one chart row per player');
  S.game.squad.forEach(id => assert(screenText(appEl).includes(nameOf(id)), 'missing from the chart: ' + nameOf(id)));

  // the court is always full, and the drawing has to agree: the bars
  // across every player must cover exactly onField columns per shift
  const stints = app.stintsPerPeriod(S.cfg) * S.cfg.periods;
  const col = 100 / stints;
  const covered = byClass('gantt-bar', appEl).reduce((total, b) => {
    const w = parseFloat(b.style.width);
    assert(w > 0, 'a bar with no width');
    const left = parseFloat(b.style.left);
    assert(left >= -0.01 && left + w <= 100.01, 'a bar outside the chart: ' + left + ' + ' + w);
    return total + w / col;
  }, 0);
  eq(Math.round(covered), S.cfg.onField * stints, 'the bars do not fill the court every shift');
});

test('a position shows as its own colour and carries its tag', () => {
  const pg = app.S.cfg.positions[0];
  const roleBars = byClass('gantt-bar', appEl).filter(b => String(b.className).includes('role'));
  assert(roleBars.length, 'no position bars drawn');
  const stints = app.stintsPerPeriod(app.S.cfg) * app.S.cfg.periods;
  const col = 100 / stints;
  const covered = roleBars.reduce((t, b) => t + parseFloat(b.style.width) / col, 0);
  eq(Math.round(covered), stints, 'the point should be manned for exactly one slot every shift');
  assert(screenText(roleBars[0]).includes(pg.tag), 'the bar does not say which position it is');
});

test('before tip-off there is no "now" line, and during the game there is', () => {
  eq(byClass('gantt-now', appEl).length, 0, 'a clock marker before the game has started');
  app.startClock();
  app.open('sheet', { tab: 'rotation' });
  assert(byClass('gantt-row', layerEl).length > 1, 'no chart on the rotation page');
  const now = byClass('gantt-now', layerEl);
  assert(now.length, 'no clock marker during the game');
  const left = parseFloat(now[0].style.left);
  assert(left >= 0 && left <= 100, 'the clock marker is off the chart: ' + left);
  app.close();
});

test('the chart shrinks as the game goes, covering only what is left', () => {
  const all = app.stintsPerPeriod(app.S.cfg);
  advance(5 * 60000);
  app.applySubs();                       // one shift gone
  app.open('sheet', { tab: 'rotation' });
  const shifts = byClass('gantt-cell', layerEl).filter(c => !String(c.className).includes('period'));
  eq(shifts.length, all - 1, 'the chart should cover only the shifts still to come');
  // and the bars still fill the court for each of them
  const col = 100 / (all - 1);
  const covered = byClass('gantt-bar', layerEl)
    .reduce((t, b) => t + parseFloat(b.style.width) / col, 0);
  eq(Math.round(covered), app.S.cfg.onField * (all - 1), 'the shortened chart does not fill the court');
  app.close();
  app.S.game = null;
  app.render();
});

/* ---------------------------- the sub board -------------------------- */
test('a position change rides on the name instead of taking its own row', () => {
  const S = app.S;
  S.game = app.newGame(S.lastSquad.slice());
  app.startClock();
  const g = S.game;
  const pg = S.cfg.positions[0];
  const court = app.onCourt(g);
  const holder = g.posOf[pg.id];
  const bench = g.squad.filter(id => court.indexOf(id) < 0);

  // the point guard comes off; somebody from the bench takes the point
  g.pending = {
    posOf: { [pg.id]: bench[0] },
    field: court.filter(id => id !== holder).slice(0, S.cfg.onField - 1),
    out: [holder],
    in: [bench[0]],
    roleMoves: [{ id: pg.id, name: pg.name, tag: pg.tag, from: holder, to: bench[0] }],
  };
  app.render();

  eq(byClass('role-moves', appEl).length, 0, 'the separate role row is still being drawn');
  const names = byClass('col-names', appEl);
  eq(names.length, 2, 'expected a coming-off and a going-on column');
  const both = names.map(n => screenText(n)).join(' | ');
  const tag = '(' + pg.tag + ')';
  eq(both.split(tag).length - 1, 2, 'the tag should appear once per column: ' + both);
  assert(screenText(names[0]).includes(nameOf(holder)) && screenText(names[0]).includes(tag),
    'the departing point guard is not tagged: ' + screenText(names[0]));
  assert(screenText(names[1]).includes(nameOf(bench[0])) && screenText(names[1]).includes(tag),
    'the arriving point guard is not tagged: ' + screenText(names[1]));
});

test('a handover between two players who both stay on still gets reported', () => {
  const S = app.S;
  const g = S.game;
  const pg = S.cfg.positions[0];
  const court = app.onCourt(g);
  // nobody leaves the court, so neither name appears in either column
  g.pending = {
    posOf: { [pg.id]: court[1] },
    field: court.filter(id => id !== court[1]),
    out: [], in: [],
    roleMoves: [{ id: pg.id, name: pg.name, tag: pg.tag, from: court[0], to: court[1] }],
  };
  app.render();
  eq(byClass('role-moves', appEl).length, 1,
    'a handover with nowhere to hang the tag went unreported');
  const line = screenText(byClass('role-moves', appEl)[0]);
  assert(line.includes(nameOf(court[0])) && line.includes(nameOf(court[1])),
    'the handover line does not name both players: ' + line);
  S.game = null;
  app.render();
});

/* ------------------------------- skins ------------------------------ */
const PALETTE = [
  'ground', 'raised', 'sunk', 'line', 'line-hard', 'ink', 'ink-2', 'ink-3',
  'on', 'on-fill', 'on-ink', 'on-soft', 'off', 'off-fill', 'off-ink', 'off-soft',
  'role', 'role-fill', 'role-ink', 'role-soft',
  'alert', 'alert-fill', 'alert-ink', 'alert-soft',
];

/** Every :root[data-skin=...] rule in the stylesheet, by skin and kind. */
function skinBlocks() {
  const out = {};
  const re = /:root\[data-skin="([a-z]+)"\]([^{]*)\{([^}]*)\}/g;
  let m;
  while ((m = re.exec(html))) {
    const [, skin, rest, body] = m;
    // :not([data-theme="day"]) contains the substring data-theme="day",
    // so the media block has to be recognised before the plain ones
    const kind = rest.includes(':not(') ? 'auto-night'
      : rest.includes('data-theme="night"') ? 'night'
        : rest.includes('data-theme="day"') ? 'day' : 'auto-day';
    const vars = {};
    body.split(';').forEach(d => {
      const i = d.indexOf(':');
      if (i < 0) return;
      const k = d.slice(0, i).trim();
      if (k.startsWith('--')) vars[k.slice(2)] = d.slice(i + 1).trim();
    });
    (out[skin] || (out[skin] = {}))[kind] = vars;
  }
  return out;
}

test('every skin is complete in both daylight and night', () => {
  const blocks = skinBlocks();
  const names = Object.keys(blocks);
  eq(names.length, 3, 'expected three alternative skins, got ' + names.join(', '));
  for (const skin of names) {
    for (const kind of ['auto-day', 'auto-night', 'night', 'day']) {
      const vars = blocks[skin][kind];
      assert(vars, `${skin} has no ${kind} block`);
      PALETTE.forEach(k => assert(k in vars, `${skin}/${kind} is missing --${k}`));
    }
  }
});

test('no skin ships a malformed colour', () => {
  // the kind of thing a stray keystroke produces, and nothing else catches
  const ok = /^(#[0-9a-fA-F]{3,8}|rgba?\([0-9.,\s%]+\))$/;
  const blocks = skinBlocks();
  for (const skin of Object.keys(blocks)) {
    for (const kind of Object.keys(blocks[skin])) {
      const vars = blocks[skin][kind];
      PALETTE.forEach(k => {
        if (!(k in vars)) return;
        assert(ok.test(vars[k]), `${skin}/${kind}: --${k} is "${vars[k]}"`);
      });
    }
  }
});

test('a skin changes the look and nothing else', () => {
  const S = app.S;
  S.game = app.newGame(S.lastSquad.slice());
  app.startClock();
  const before = screenText(appEl);
  for (const [key, title] of [['scoreboard', 'Scoreboard'], ['blueprint', 'Blueprint'], ['varsity', 'Varsity']]) {
    S.cfg.skin = key;
    app.render();
    eq(document.documentElement.getAttribute('data-skin'), key, title + ' did not apply');
    assert(buttons(appEl).length > 3, title + ' broke the screen');
    eq(screenText(appEl), before, title + ' changed the words, not just the look');
  }
  // Hardwood lives in :root itself, but the attribute is still stated
  S.cfg.skin = 'hardwood';
  app.render();
  eq(document.documentElement.getAttribute('data-skin'), 'hardwood');
  S.cfg.skin = 'blueprint';
  app.render();
  S.game = null;
});

test('Blueprint is where a new phone starts, and the choice sticks', () => {
  const key = 'playtime.bb.v1';
  const keep = store.get(key);

  // a phone that has never run this app
  store.clear();
  const fresh = () => new Function(src + ';return {get S(){return S}, save};')();
  const virgin = fresh();
  eq(virgin.S.cfg.skin, 'blueprint', 'a new install should open in Blueprint');

  // the coach picks something else, and it is written down
  virgin.S.cfg.skin = 'varsity';
  virgin.save(true);
  assert(String(store.get(key)).includes('"skin":"varsity"'), 'the choice never reached storage');

  // ...and it is still there the next time the page is opened
  eq(fresh().S.cfg.skin, 'varsity', 'the choice did not survive a reload');

  // a phone that saved its settings before skins existed gets the new default
  store.set(key, JSON.stringify({ v: 1, roster: [], cfg: { periodMin: 24 } }));
  const upgraded = fresh();
  eq(upgraded.S.cfg.skin, 'blueprint', 'an older save should pick up the new default');
  eq(upgraded.S.cfg.periodMin, 24, 'upgrading must not trample settings already there');

  store.set(key, keep);
});

test('the look can be chosen from Setup, and says what each one is', () => {
  app.open('setup', { tab: 'app' });
  assert(shows('Look'), 'no skin picker in Setup');
  ['Hardwood', 'Scoreboard', 'Blueprint', 'Varsity'].forEach(t =>
    assert(shows(t), 'missing skin: ' + t));
  const varsity = buttons(layerEl).find(b => screenText(b).includes('Varsity'));
  varsity.click();
  eq(app.S.cfg.skin, 'varsity', 'tapping a skin did not take');
  assert(shows('Varsity'), 'the picker vanished after choosing');
  buttons(layerEl).find(b => screenText(b).includes('Hardwood')).click();
  eq(app.S.cfg.skin, 'hardwood');
  app.close();
});

/* --------------------- installing and offline ----------------------- */
/* These files ship beside index.html, so nothing in the app would notice
   if they went missing or stopped agreeing with each other. */
const sibling = (f) => join(here, '..', 'basketball', f);

test('the page points at a manifest and an iOS icon', () => {
  assert(/<link rel="manifest" href="manifest\.json">/.test(html), 'no manifest link');
  assert(/<link rel="apple-touch-icon" href="icons\/apple-touch-icon\.png">/.test(html), 'no apple-touch-icon');
  assert(/<meta name="apple-mobile-web-app-capable"/.test(html), 'not flagged as web-app capable');
});

test('the manifest is valid and every icon it names exists', () => {
  const raw = readFileSync(sibling('manifest.json'), 'utf8');
  const m = JSON.parse(raw);
  ['name', 'short_name', 'start_url', 'scope', 'display', 'icons',
   'background_color', 'theme_color'].forEach(k =>
    assert(k in m, 'manifest is missing ' + k));
  eq(m.display, 'standalone', 'it should open as an app, not a tab');
  // relative, because this is served from a subdirectory, not a domain root
  assert(m.start_url.startsWith('./'), 'start_url must be relative: ' + m.start_url);
  assert(m.scope.startsWith('./'), 'scope must be relative: ' + m.scope);
  assert(m.icons.length >= 2, 'needs at least a 192 and a 512');
  assert(m.icons.some(i => i.purpose === 'maskable'), 'no maskable icon for Android');
  m.icons.forEach(i => {
    const f = sibling(i.src);
    assert(existsSync(f), 'icon missing from disk: ' + i.src);
    assert(statSync(f).size > 200, 'icon looks empty: ' + i.src);
    // the declared size has to be the real one, or launchers pick wrong
    const px = Number(i.sizes.split('x')[0]);
    const buf = readFileSync(f);
    eq(buf.readUInt32BE(16), px, i.src + ' width');
    eq(buf.readUInt32BE(20), px, i.src + ' height');
  });
});

test('the service worker parses and precaches files that are really there', () => {
  const sw = readFileSync(sibling('sw.js'), 'utf8');
  new Function(sw.replace(/self\./g, 'this.'));      // throws on a syntax error
  const shell = sw.slice(sw.indexOf('const SHELL'), sw.indexOf('];', sw.indexOf('const SHELL')));
  const files = (shell.match(/'\.\/[^']*'/g) || []).map(x => x.slice(1, -1));
  assert(files.length >= 3, 'the shell list looks empty: ' + files.join(','));
  files.forEach(f => {
    if (f === './') return;                          // the directory itself
    assert(existsSync(sibling(f)), 'precached file does not exist: ' + f);
  });
  assert(files.includes('./index.html'), 'the app itself is not precached');
  assert(/VERSION/.test(sw) && /caches\.delete/.test(sw), 'no way to retire an old cache');
});

test('an update can actually reach an installed app', () => {
  const sw = readFileSync(sibling('sw.js'), 'utf8');
  const has = (hay, needle, why) => assert(hay.includes(needle), why);
  // the page must be asked for over the network, not served from cache
  has(sw, "req.mode === 'navigate'", 'navigations are not handled specially');
  has(sw, "cache: 'reload'",
    "the navigation fetch would go through the browser's HTTP cache, stalling updates");
  assert(!sw.includes('withTimeout(fetch(req)'),
    'plain fetch(req) on a navigation re-reads the HTTP cache');
  has(sw, 'skipWaiting', 'a new worker would wait until every tab was closed');
  has(sw, 'clients.claim', 'a new worker would not take over open pages');
  // and the worker script itself must not come from the browser cache
  has(html, "updateViaCache: 'none'",
    'sw.js is registered without updateViaCache, so a new one may go unnoticed');
  has(html, 'reg.update()', 'nothing ever asks for an update check');
});

test('the icons use the same navy as the manifest says it will', () => {
  const m = JSON.parse(readFileSync(sibling('manifest.json'), 'utf8'));
  eq(m.background_color, '#0b1f33', 'splash colour should be Blueprint night');
  eq(m.theme_color, m.background_color, 'theme and splash should agree');
});

test('a season nags for a backup once it is worth losing', () => {
  const S = app.S;
  const keep = S.history.slice();
  const rec = S.history[0];
  // three more games since the last export
  S.history = [rec, { ...rec, id: 'x1' }, { ...rec, id: 'x2' }, { ...rec, id: 'x3' }];
  S.backupGames = 1;
  app.go('season', { season: rec.season });
  assert(shows('since your last backup'), 'no nudge after three unsaved games');
  assert(shows('Back up now'), 'the nudge offers no way to act on it');

  // exporting clears it
  app.downloadBackup();
  eq(S.backupGames, S.history.length, 'the export was not recorded');
  app.go('season', { season: rec.season });
  assert(!shows('since your last backup'), 'the nudge outstayed its welcome');

  S.history = keep;
  S.backupGames = keep.length;
  app.go('team');
});

test('Setup explains how to install, whatever the browser is', () => {
  app.open('setup', { tab: 'app' });
  assert(shows('This phone'), 'no install section');
  // the stub browser offers no prompt, so the honest fallback should show
  assert(shows('Add to Home Screen') || shows('Install on this phone') || shows('works offline'),
    'no guidance at all: ' + screenText(layerEl).slice(-300));
  app.close();
});

/* -------------------------- the other formats ----------------------- */
test('halves still produce a break, and the break screen builds', () => {
  const S = app.S;
  S.cfg.periods = 2; S.cfg.periodMin = 10; S.cfg.stintMin = 5;
  S.game = app.newGame(S.lastSquad.slice());
  app.startClock();
  app.syncClock();
  S.game.clockMs = app.periodMs(S.cfg) - 1000;
  S.game.runBase = S.game.clockMs; S.game.runFrom = Date.now();
  advance(2000);
  eq(app.S.game.state, 'break', 'end of the first half should be a break');
  assert(shows('Half time'), 'no half-time curtain');
  assert(shows('Start the 2nd half'), 'no way to restart');
  app.startNextPeriod();
  eq(app.S.game.period, 2);
  assert(app.S.game.clockMs < 1000, 'the second half starts from zero, got ' + app.S.game.clockMs);
});

test('a game with no positions at all works exactly as before', () => {
  const S = app.S;
  S.cfg.periods = 1; S.cfg.periodMin = 30; S.cfg.stintMin = 5;
  S.cfg.positions = [];
  S.game = app.newGame(S.lastSquad.slice());
  app.render();
  eq(Object.keys(S.game.pending.posOf).length, 0, 'no positions means no holders');
  eq(S.game.pending.field.length, S.cfg.onField, 'the court is filled by ordinary players');
  assert(!shows('PG'), 'a removed position should leave no trace');
  app.startClock();
  advance(5 * 60000);
  eq(app.S.game.due, true, 'the plain rotation still buzzes');
  app.applySubs();
  eq(app.S.game.stint, 1);
  S.game = null;
});

test('every button on every screen survives being clicked', () => {
  const S = app.S;
  S.game = app.newGame(S.lastSquad.slice());
  app.startClock();
  // a blunt instrument: click everything and prove nothing throws
  const seen = new Set();
  for (let round = 0; round < 3; round++) {
    for (const b of buttons()) {
      if (seen.has(b) || b.attrs.disabled != null) continue;
      seen.add(b);
      b.click();
    }
  }
  assert(seen.size > 20, 'suspiciously few buttons were exercised: ' + seen.size);
});

/* ------------------------------- report ----------------------------- */
console.log(`\n  ${pass} passing, ${fail} failing\n`);
if (fail) {
  console.log('Failures:');
  failures.forEach(f => console.log('  - ' + f));
  process.exit(1);
}
