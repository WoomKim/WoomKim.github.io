// Uno Chess: the turns, the cards, the input and the drawing.
import {
  FILES, VAL, applyMove, buildDeck, findKing, genMoves, initialBoard, newContext, opp, pickKingHit, pickRevive,
  revivable, reviveSquares, simplePick, square, toFEN, uciToMove,
  type Board, type Card, type Color, type Context, type Kind, type Move,
} from './rules';
import { startEngine } from './stockfish';
import { words, type Lang, type Words } from './words';

type Player = 'P1' | 'P2';
type Phase = 'draw' | 'resolving' | 'wild' | 'revive' | 'revivePlace' | 'move' | 'done' | 'over';
type Says = Words['says'];
type Spot = [number, number];
interface Game {
  mode: string;
  board: Board;
  ctx: Context;
  lives: Record<Player, number>;
  deck: Card[];
  card: Card | null;
  movesLeft: number;
  maxMoves: number;
  colorOf: Record<Player, Color>;
  turn: Player;
  turnNo: number;
  phase: Phase;
  sel: Spot | null;
  last: Pick<Move, 'fr' | 'fc' | 'tr' | 'tc'> | null;
  /** Kept as a key and arguments, so the log can change language. '@' is a player, '#' a colour, '$' a piece. */
  log: { key: keyof Says; args: unknown[] }[];
  thinking: boolean;
  lost: Record<Color, Kind[]>;
  lastHitTurn: number;
  lastHitter: Player | null;
  suddenSince: number | null;
  reviving: Kind | null;
  dragFrom: Spot | null;
  loser: Player | null;
  how: 'normal' | 'tie' | 'draw';
}

const SUDDEN_AFTER = 40;
/** How long a finger rests on a square before it draws. */
const HOLD = 450;
const LANGUAGE = 'augchess-lang';
const GLYPH: Record<Kind, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟\uFE0E' };
const SYMBOL = { num: '', reverse: '⇄', skip: '⊘', wild: '?', heal: '♥\uFE0E', revive: '✚\uFE0E' };
const PLAYERS: Player[] = ['P1', 'P2'];

const box = document.querySelector<HTMLElement>('[data-chess]');
if (box) {
  const part = <T extends Element = HTMLElement>(name: string) => box.querySelector<T>(`[data-part="${name}"]`)!;
  const boardEl = part('board');
  const arrows = part<SVGElement>('arrows');
  const card = part('card');
  const mode = part<HTMLSelectElement>('mode');
  const side = part<HTMLSelectElement>('side');
  const level = part<HTMLSelectElement>('level');
  const result = part<HTMLDialogElement>('result');

  const make = (tag: string, className = '', text = '') => {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = text;
    return el;
  };
  const makeButton = (text: string, className: string, press: () => void) => {
    const el = make('button', className, text) as HTMLButtonElement;
    el.type = 'button';
    el.onclick = press;
    return el;
  };

  let lang: Lang = navigator.language.toLowerCase().startsWith('ko') ? 'ko' : 'en';
  try {
    const kept = localStorage.getItem(LANGUAGE);
    if (kept === 'ko' || kept === 'en') lang = kept;
  } catch {}
  const w = () => words[lang];

  let G!: Game;
  let round = 0;
  let notes: { arrows: [number, number, number, number][]; marks: Spot[] } = { arrows: [], marks: [] };

  const engine = startEngine(box.dataset.engine!, (state) => {
    showEngine(state);
    if (G) showPlayers();
  });
  function showEngine(state: keyof Words['engine']) {
    part('engine').textContent = w().engine[state];
  }

  /** Runs later, unless a new game has started by then. */
  const later = (run: () => void, ms: number) => {
    const mine = round;
    setTimeout(() => mine === round && run(), ms);
  };
  const other = (p: Player): Player => (p === 'P1' ? 'P2' : 'P1');
  const isAI = (p: Player) => G.mode === 'ai' && p === 'P2';
  const mine = () => G.colorOf[G.turn];
  const nameOf = (p: Player) => (G.mode === 'ai' ? (p === 'P1' ? w().you : w().ai) : p === 'P1' ? w().p1 : w().p2);
  const moves = () => genMoves(G.board, mine(), G.ctx);

  const say = <K extends keyof Says>(key: K, ...args: unknown[]) => {
    G.log.unshift({ key, args });
    G.log.length = Math.min(G.log.length, 80);
  };
  const spell = (a: unknown) => {
    if (typeof a !== 'string') return a;
    if (a[0] === '@') return nameOf(a.slice(1) as Player);
    if (a[0] === '#') return w().color[a.slice(1) as Color];
    if (a[0] === '$') return w().pieces[a.slice(1) as Kind];
    return a;
  };

  function newGame() {
    round++;
    const first: Color = mode.value === 'local' ? 'w' : (side.value as Color);
    G = {
      mode: mode.value,
      board: initialBoard(),
      ctx: newContext(),
      lives: { P1: 3, P2: 3 },
      deck: buildDeck(),
      card: null,
      movesLeft: 0,
      maxMoves: 0,
      colorOf: { P1: first, P2: opp(first) },
      turn: first === 'w' ? 'P1' : 'P2',
      turnNo: 0,
      phase: 'draw',
      sel: null,
      last: null,
      log: [],
      thinking: false,
      lost: { w: [], b: [] },
      lastHitTurn: 0,
      lastHitter: null,
      suddenSince: null,
      reviving: null,
      dragFrom: null,
      loser: null,
      how: 'normal',
    };
    notes = { arrows: [], marks: [] };
    boardEl.classList.remove('spin');
    if (result.open) result.close();
    say('newGame', '@P1', `#${first}`);
    startTurn();
  }

  function startTurn() {
    if (G.suddenSince === null) {
      const onlyKings = G.board.flat().every((p) => !p || p[1] === 'k');
      if (onlyKings || G.turnNo - G.lastHitTurn >= SUDDEN_AFTER) {
        G.suddenSince = G.turnNo;
        say('sudden', onlyKings ? 'kings' : 'stall');
      }
    }
    if (G.suddenSince !== null && (G.turnNo - G.suddenSince) % 2 === 0) {
      for (const p of PLAYERS) G.lives[p] = Math.max(0, G.lives[p] - 1);
      say('suddenTick', '@P1', G.lives.P1, '@P2', G.lives.P2);
      const out = PLAYERS.filter((p) => G.lives[p] === 0);
      if (out.length === 2) return G.lastHitter ? endGame(other(G.lastHitter), 'tie') : endGame(null, 'draw');
      if (out.length === 1) return endGame(out[0]);
    }
    G.phase = 'draw';
    G.sel = null;
    G.card = null;
    G.movesLeft = 0;
    // En passant is only for the turn right after the double step.
    G.ctx.eps = G.ctx.eps.filter((e) => e.t === G.turnNo - 1);
    card.classList.remove('flip');
    render();
    later(drawCard, 700);
  }

  function endTurn() {
    G.turnNo++;
    G.turn = other(G.turn);
    startTurn();
  }

  function drawCard() {
    if (!G.deck.length) {
      G.deck = buildDeck();
      say('reshuffle');
    }
    G.card = G.deck.pop()!;
    card.classList.remove('flip');
    void card.offsetWidth;
    showCard();
    card.classList.add('flip');
    G.phase = 'resolving';
    render();
    later(resolveCard, 550);
  }

  function resolveCard() {
    const p = G.turn;
    const me = `@${p}`;
    const { type, n } = G.card!;
    if (type === 'num') {
      say('card', me, n);
      setMoves(n);
    } else if (type === 'wild') {
      say('wild', me);
      if (isAI(p)) return setMoves(3);
      G.phase = 'wild';
      render();
    } else if (type === 'reverse') {
      G.colorOf = { P1: G.colorOf.P2, P2: G.colorOf.P1 };
      say('reverse', me, '@P1', `#${G.colorOf.P1}`, '@P2', `#${G.colorOf.P2}`);
      notes = { arrows: [], marks: [] };
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!still) boardEl.classList.add('spin');
      later(() => {
        boardEl.classList.remove('spin');
        render();
        later(endTurn, 500);
      }, still ? 0 : 750);
    } else if (type === 'skip') {
      say('skip', me);
      render();
      later(drawCard, 1100);
    } else if (type === 'heal') {
      G.lives[p] = Math.min(5, G.lives[p] + 1);
      say('heal', me, G.lives[p]);
      setMoves(1);
    } else {
      say('revive', me);
      const pick = pickRevive(G.board, mine(), G.lost[mine()]);
      if (!pick) {
        say('reviveNone', me);
        setMoves(1);
      } else if (isAI(p)) {
        render();
        later(() => placeRevived(pick.kind, ...pick.at), 600);
      } else {
        G.phase = 'revive';
        render();
      }
    }
  }

  function placeRevived(kind: Kind, r: number, c: number) {
    const lost = G.lost[mine()];
    lost.splice(lost.indexOf(kind), 1);
    G.board[r][c] = `${mine()}${kind}`;
    G.last = { fr: r, fc: c, tr: r, tc: c };
    G.reviving = null;
    say('revived', `@${G.turn}`, `$${kind}`, square(r, c));
    setMoves(1);
  }

  function setMoves(n: number) {
    G.movesLeft = G.maxMoves = n;
    G.phase = 'move';
    if (!moves().length) {
      say('noMoves', `@${G.turn}`);
      G.phase = 'done';
      render();
      later(endTurn, 900);
      return;
    }
    render();
    if (isAI(G.turn)) later(aiMove, 450);
  }

  function doMove(m: Move) {
    const p = G.turn;
    const me = `@${p}`;
    const col = mine();
    const done = applyMove(G.board, m, G.ctx);
    const kind = done.piece[1] as Kind;
    if (m.dbl) G.ctx.eps.push({ r: (m.fr + m.tr) / 2, c: m.fc, pr: m.tr, pc: m.tc, color: col, t: G.turnNo });
    G.last = m;
    G.sel = null;
    G.movesLeft--;
    notes = { arrows: [], marks: [] };
    if (done.kind === 'hit') {
      const victim = other(p);
      G.lost[col].push(kind);
      G.lastHitTurn = G.turnNo;
      G.lastHitter = p;
      G.lives[victim] = Math.max(0, G.lives[victim] - 1);
      say('hit', me, `$${kind}`, `#${done.victim}`, `@${victim}`, G.lives[victim]);
      if (G.lives[victim] === 0) return endGame(victim);
    } else if (m.castle) {
      say('castle', me, m.castle);
    } else {
      if (done.cap) G.lost[done.cap[0] as Color].push(done.cap[1] as Kind);
      say('move', me, `$${kind}`, square(m.fr, m.fc), square(m.tr, m.tc), done.cap ? `$${done.cap[1]}` : '', done.promo, !!m.ep);
    }
    if (G.movesLeft <= 0 || !moves().length) {
      G.phase = 'done';
      render();
      later(endTurn, isAI(p) ? 500 : 650);
    } else {
      render();
      if (isAI(p)) later(aiMove, 550);
    }
  }

  async function aiMove() {
    const now = round;
    let m = pickKingHit(G.board, mine(), G.ctx);
    if (!m && engine.state === 'ready') {
      G.thinking = true;
      render();
      const answer = await engine.best(toFEN(G.board, mine(), G.ctx), Number(level.value));
      if (now !== round) return;
      G.thinking = false;
      m = uciToMove(moves(), answer);
    }
    m ??= simplePick(G.board, mine(), G.ctx);
    if (m) doMove(m);
    else endTurn();
  }

  function endGame(loser: Player | null, how: Game['how'] = 'normal') {
    G.phase = 'over';
    G.loser = loser;
    G.how = how;
    if (!loser) say('overDraw');
    else if (how === 'tie') say('overTie', `@${other(loser)}`);
    else say('over', `@${loser}`, `@${other(loser)}`);
    render();
    later(() => result.showModal(), 500);
  }

  // Input: click, drag, and right-click for arrows and marks.
  const canAct = () => G.phase === 'move' && !isAI(G.turn);
  const same = (a: Spot | null, r: number, c: number) => !!a && a[0] === r && a[1] === c;
  const flipped = () => G.colorOf.P1 === 'b';
  /** Turns a square on the board into a place on the screen, and back. */
  const turned = (r: number, c: number): Spot => (flipped() ? [7 - r, 7 - c] : [r, c]);
  const findMove = (from: Spot, r: number, c: number) => moves().find((m) => same(from, m.fr, m.fc) && m.tr === r && m.tc === c);

  function press(r: number, c: number) {
    if (G.phase === 'revivePlace' && G.reviving) {
      if (reviveSquares(G.board, mine(), G.reviving).some((s) => same(s, r, c))) placeRevived(G.reviving, r, c);
      return;
    }
    if (!canAct()) return;
    const m = G.sel && findMove(G.sel, r, c);
    if (m) return doMove(m);
    G.sel = G.board[r][c]?.[0] === mine() && !same(G.sel, r, c) ? [r, c] : null;
    render();
  }

  const spotAt = (e: PointerEvent): Spot | null => {
    const at = boardEl.getBoundingClientRect();
    const c = Math.floor(((e.clientX - at.left) / at.width) * 8);
    const r = Math.floor(((e.clientY - at.top) / at.height) * 8);
    return r < 0 || r > 7 || c < 0 || c > 7 ? null : turned(r, c);
  };
  const toggle = <T extends number[]>(list: T[], item: T) => {
    const at = list.findIndex((x) => x.every((n, i) => n === item[i]));
    if (at >= 0) list.splice(at, 1);
    else list.push(item);
  };

  let marking: Spot | null = null;
  let held: { from: Spot; x: number; y: number; ghost: HTMLElement | null; round: number; hold: number } | null = null;

  boardEl.addEventListener('contextmenu', (e) => e.preventDefault());
  // A held finger draws, so the page must not scroll under it.
  boardEl.addEventListener('touchmove', (e) => marking && e.cancelable && e.preventDefault(), { passive: false });
  boardEl.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) return;
    const spot = spotAt(e);
    if (!spot) return;
    if (e.button === 2) marking = spot;
    if (e.button !== 0 || held) return;
    e.preventDefault();
    held = { from: spot, x: e.clientX, y: e.clientY, ghost: null, round, hold: 0 };
    if (e.pointerType !== 'mouse') {
      held.hold = window.setTimeout(() => {
        letGo();
        marking = spot;
        target(spot);
      }, HOLD);
    }
    boardEl.setPointerCapture(e.pointerId);
  });
  boardEl.addEventListener('pointermove', (e) => {
    if (!e.isPrimary) return;
    if (marking && e.pointerType !== 'mouse') target(spotAt(e));
    if (!held) return;
    if (Math.hypot(e.clientX - held.x, e.clientY - held.y) >= 6) clearTimeout(held.hold);
    const piece = G.board[held.from[0]][held.from[1]];
    if (!held.ghost) {
      if (!canAct() || piece?.[0] !== mine() || Math.hypot(e.clientX - held.x, e.clientY - held.y) < 6) return;
      G.sel = G.dragFrom = held.from;
      render();
      held.ghost = make('span', `pc ghost ${piece[0]}${e.pointerType === 'mouse' ? '' : ' touch'}`, GLYPH[piece[1] as Kind]);
      held.ghost.style.fontSize = `${(boardEl.clientWidth / 8) * 0.82}px`;
      box.append(held.ghost);
    }
    held.ghost.style.left = `${e.clientX}px`;
    held.ghost.style.top = `${e.clientY}px`;
    target(spotAt(e));
  });
  boardEl.addEventListener('pointerup', (e) => {
    if (!e.isPrimary) return;
    const spot = spotAt(e);
    if (e.button === 2 || marking) {
      target(null);
      if (marking && spot) {
        if (same(marking, ...spot)) toggle(notes.marks, spot);
        else toggle(notes.arrows, [...marking, ...spot]);
        drawNotes();
      }
      marking = null;
      return;
    }
    if (e.button !== 0) return;
    const was = letGo();
    if (!was || was.round !== round) return;
    if (!was.ghost) return press(...was.from);
    const m = spot && canAct() && findMove(was.from, ...spot);
    if (m) doMove(m);
    else render();
  });
  boardEl.addEventListener('pointercancel', (e) => {
    if (!e.isPrimary) return;
    marking = null;
    target(null);
    if (letGo()) render();
  });
  /** Shows which square the finger or the piece is over. */
  function target(spot: Spot | null) {
    boardEl.querySelectorAll('.over').forEach((el) => el.classList.remove('over'));
    if (spot) boardEl.querySelector(`[data-square="${square(...spot)}"]`)?.classList.add('over');
  }
  function letGo() {
    const was = held;
    held = null;
    clearTimeout(was?.hold);
    was?.ghost?.remove();
    target(null);
    G.dragFrom = null;
    return was;
  }

  // Drawing.
  function render() {
    const t = w();
    const col = mine();
    // The squares are made again each time, so the keyboard keeps its place by hand.
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.square : undefined;
    boardEl.querySelectorAll('.sq').forEach((el) => el.remove());

    const from = G.sel;
    const targets: Partial<Move>[] =
      G.phase === 'revivePlace' && G.reviving
        ? reviveSquares(G.board, col, G.reviving).map(([tr, tc]) => ({ tr, tc }))
        : from
          ? moves().filter((m) => same(from, m.fr, m.fc))
          : [];
    const danger = (['w', 'b'] as const).flatMap((c) =>
      genMoves(G.board, opp(c), G.ctx).some((m) => m.kingHit) ? [findKing(G.board, c)] : [],
    );
    const squares = document.createDocumentFragment();
    for (let i = 0; i < 64; i++) {
      const vr = Math.floor(i / 8);
      const vc = i % 8;
      const [r, c] = turned(vr, vc);
      const piece = G.board[r][c];
      const el = make('button', 'sq') as HTMLButtonElement;
      el.type = 'button';
      el.dataset.square = square(r, c);
      el.classList.toggle('dark', (r + c) % 2 === 1);
      el.classList.toggle('last', !!G.last && ((G.last.fr === r && G.last.fc === c) || (G.last.tr === r && G.last.tc === c)));
      // Only a piece that can be dragged stops the page from scrolling.
      el.classList.toggle('mine', canAct() && piece?.[0] === col);
      el.classList.toggle('sel', same(from, r, c));
      el.classList.toggle('danger', danger.some((s) => same(s, r, c)));
      el.setAttribute('aria-label', square(r, c) + (piece ? ` ${t.color[piece[0] as Color]} ${t.pieces[piece[1] as Kind]}` : ''));
      if (piece) el.append(make('span', `pc ${piece[0]}${same(G.dragFrom, r, c) ? ' lift' : ''}`, GLYPH[piece[1] as Kind]));
      const target = targets.find((m) => m.tr === r && m.tc === c);
      if (target) el.append(make('span', target.kingHit ? 'ring hit' : target.cap ? 'ring' : 'dot'));
      if (vc === 0) el.append(make('span', 'coord rank', String(8 - r)));
      if (vr === 7) el.append(make('span', 'coord file', FILES[c]));
      // The pointer is handled above. This is for the keyboard.
      el.addEventListener('click', (e) => e.detail === 0 && press(r, c));
      squares.append(el);
    }
    boardEl.insertBefore(squares, arrows);
    if (focused) boardEl.querySelector<HTMLElement>(`[data-square="${focused}"]`)?.focus({ preventScroll: true });
    drawNotes();
    showPlayers();
    showStatus();
    part('log').replaceChildren(
      ...G.log.map(({ key, args }) => make('li', '', (t.says[key] as (...a: unknown[]) => string)(...args.map(spell)))),
    );
    part('result-title').textContent = !G.loser ? t.draw : G.mode === 'ai' ? (G.loser === 'P2' ? t.win : t.lose) : t.wins(nameOf(other(G.loser)));
    part('result-text').textContent = G.loser && G.how === 'normal' ? t.noLives(nameOf(G.loser)) : t.bothOut;
  }

  function showStatus() {
    const t = w();
    const col = mine();
    const who = nameOf(G.turn);
    const ai = isAI(G.turn);
    const status: Record<Phase, string> = {
      over: t.over,
      draw: t.drawing(ai, who),
      wild: t.chooseWild,
      resolving: t.resolving,
      revive: t.revivePick,
      revivePlace: t.revivePlace,
      move: ai ? (G.thinking ? t.thinking : t.aiMoving) : t.move(who, t.color[col], G.movesLeft),
      done: t.passing,
    };
    if (part('status').textContent !== status[G.phase]) part('status').textContent = status[G.phase];

    const left = part('left');
    left.replaceChildren();
    if (G.phase === 'move' || G.phase === 'done') {
      for (let i = 0; i < G.maxMoves; i++) left.append(make('span', i < G.movesLeft ? 'pip on' : 'pip'));
      left.append(make('small', '', t.movesLeft));
    }

    const choices = part('choices');
    choices.replaceChildren();
    if (G.phase === 'wild') {
      for (const n of [1, 2, 3]) {
        choices.append(
          makeButton(t.pick(n), 'btn', () => {
            say('wildPick', `@${G.turn}`, n);
            setMoves(n);
          }),
        );
      }
    }
    if (G.phase === 'revive' || G.phase === 'revivePlace') {
      for (const kind of revivable(G.board, col, G.lost[col])) {
        const n = G.lost[col].filter((k) => k === kind).length;
        const el = makeButton(t.pieces[kind] + (n > 1 ? ` ×${n}` : ''), G.reviving === kind ? 'btn on' : 'btn', () => {
          G.reviving = kind;
          G.phase = 'revivePlace';
          render();
        });
        el.setAttribute('aria-pressed', String(G.reviving === kind));
        choices.append(el);
      }
    }
    if (canAct()) {
      choices.append(
        makeButton(t.endTurn, 'btn', () => {
          say('early', `@${G.turn}`);
          G.phase = 'done';
          G.sel = null;
          render();
          later(endTurn, 300);
        }),
      );
    }
    const sudden = G.suddenSince !== null;
    part('meta').textContent = `${t.deck(G.deck.length)} · ${sudden ? t.suddenOn : t.suddenIn(Math.max(0, SUDDEN_AFTER - (G.turnNo - G.lastHitTurn)))}`;
    part('meta').classList.toggle('sudden', sudden);
  }

  function showPlayers() {
    showPlayer(part('mine'), 'P1');
    showPlayer(part('theirs'), 'P2');
  }

  function showPlayer(el: HTMLElement, p: Player) {
    const t = w();
    const col = G.colorOf[p];
    const name = make('b', '', nameOf(p));
    const about = make('span', 'side', t.side(t.color[col]) + (isAI(p) && engine.state === 'ready' ? ` · Elo ${level.value}` : ''));
    const lost = G.lost[col].slice().sort((x, y) => VAL[y] - VAL[x]);
    const graves = make('span', 'graves', lost.map((k) => GLYPH[k]).join(''));
    if (lost.length) {
      graves.setAttribute('role', 'img');
      graves.setAttribute('aria-label', `${t.lost}: ${lost.map((k) => t.pieces[k]).join(', ')}`);
    }
    const hearts = make('span', 'hearts');
    hearts.setAttribute('role', 'img');
    hearts.setAttribute('aria-label', t.lives(G.lives[p]));
    for (let i = 0; i < Math.max(3, G.lives[p]); i++) hearts.append(make('span', i < G.lives[p] ? '' : 'off', '♥\uFE0E'));
    el.replaceChildren(make('span', `chip ${col}`), name, about);
    if (G.turn === p && G.phase !== 'over') el.append(make('span', 'turn', t.turn));
    el.append(graves, hearts);
  }

  function showCard() {
    if (!G.card) return;
    const { type, n } = G.card;
    const front = part('front');
    front.className = `face front ${type}${n || ''}`;
    front.replaceChildren(make('span', 'big', type === 'num' ? String(n) : SYMBOL[type]), make('span', 'what', w().card[type](n)));
  }

  function drawNotes() {
    boardEl.querySelectorAll<HTMLElement>('.sq').forEach((el) => {
      el.classList.toggle('marked', notes.marks.some(([r, c]) => square(r, c) === el.dataset.square));
    });
    const shape = (tag: string, points: number[][], className: string) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
      el.setAttribute('points', points.map((p) => p.join(',')).join(' '));
      el.setAttribute('class', className);
      return el;
    };
    arrows.replaceChildren(
      ...notes.arrows.flatMap(([r0, c0, r1, c1]) => {
        const [y0, x0] = turned(r0, c0).map((n) => n * 100 + 50);
        const [y1, x1] = turned(r1, c1).map((n) => n * 100 + 50);
        const dx = Math.abs(c1 - c0);
        const dy = Math.abs(r1 - r0);
        // A knight's arrow bends.
        const bend = dx * dy === 2 ? [dy > dx ? [x0, y1] : [x1, y0]] : [];
        const path = [[x0, y0], ...bend];
        const [px, py] = path.at(-1)!;
        const angle = Math.atan2(y1 - py, x1 - px);
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        const tip = [x1 - cos * 12, y1 - sin * 12];
        const neck = [tip[0] - cos * 34, tip[1] - sin * 34];
        return [
          shape('polyline', [...path, neck], 'shaft'),
          shape('polygon', [tip, [neck[0] - sin * 24, neck[1] + cos * 24], [neck[0] + sin * 24, neck[1] - cos * 24]], 'head'),
        ];
      }),
    );
  }

  function speak() {
    const t = w();
    box!.lang = lang;
    box!.querySelectorAll<HTMLElement>('[data-word]').forEach((el) => {
      el.textContent = t[el.dataset.word as 'close'];
    });
    boardEl.setAttribute('aria-label', t.board);
    part('rules').replaceChildren(...t.ruleList.map((rule) => make('li', '', rule)));
    box!.querySelectorAll<HTMLButtonElement>('[data-language]').forEach((el) => {
      el.setAttribute('aria-pressed', String(el.dataset.language === lang));
    });
    showEngine(engine.state);
  }

  box.querySelectorAll<HTMLButtonElement>('[data-language]').forEach((el) => {
    el.onclick = () => {
      lang = el.dataset.language as Lang;
      try {
        localStorage.setItem(LANGUAGE, lang);
      } catch {}
      speak();
      showCard();
      render();
    };
  });
  const syncSettings = () => {
    side.disabled = level.disabled = mode.value === 'local';
  };
  mode.onchange = syncSettings;
  level.onchange = showPlayers;
  part('new').onclick = newGame;
  part('again').onclick = newGame;
  part('close').onclick = () => result.close();

  syncSettings();
  speak();
  newGame();
}
