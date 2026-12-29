// Stockfish 19 in a worker, so the page does not freeze while it thinks.
// The engine is GPL software. It sits unchanged in public/stockfish/ with its licence.

/** Stockfish can hold itself back to a rating between 1320 and 3190. */
export const ELOS = [1320, 1500, 1700, 1900, 2100, 2300, 2500, 2800, 3190];
const THINK = 600;
const RESTARTS = 3;

export type EngineState = 'loading' | 'ready' | 'missing';

export function startEngine(source: string, changed: (state: EngineState) => void) {
  let state: EngineState = 'loading';
  let worker: Worker | null = null;
  let restarts = 0;
  // Answers come back in the order of the questions, so a late one never lands on the wrong move.
  let waiting: ((move: string | null) => void)[] = [];

  const set = (next: EngineState) => {
    state = next;
    changed(next);
  };

  function stopped() {
    const ran = state === 'ready';
    worker?.terminate();
    worker = null;
    const left = waiting;
    waiting = [];
    // It gives up on positions that cannot happen in normal chess, so it gets another chance.
    if (ran && restarts++ < RESTARTS) launch();
    else set('missing');
    left.forEach((answer) => answer(null));
  }

  function launch() {
    set('loading');
    try {
      const mine = new Worker(source);
      worker = mine;
      const lost = () => mine === worker && stopped();
      mine.onerror = lost;
      mine.onmessage = ({ data }) => {
        if (mine !== worker || typeof data !== 'string') return;
        if (data === 'uciok' && state === 'loading') set('ready');
        if (data.startsWith('bestmove')) waiting.shift()?.(data.split(' ')[1]);
      };
      mine.postMessage('uci');
      setTimeout(() => state === 'loading' && lost(), 30000);
    } catch {
      stopped();
    }
  }
  launch();

  return {
    get state() {
      return state;
    },
    /** The best move such as "e2e4", or null when there is no answer in time. */
    best(fen: string, elo: number): Promise<string | null> {
      const engine = worker;
      if (state !== 'ready' || !engine) return Promise.resolve(null);
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          resolve(null);
          if (engine === worker) stopped();
        }, 9000);
        if (waiting.length) engine.postMessage('stop');
        waiting.push((move) => {
          clearTimeout(timer);
          resolve(move);
        });
        engine.postMessage('setoption name UCI_LimitStrength value true');
        engine.postMessage(`setoption name UCI_Elo value ${elo}`);
        engine.postMessage(`position fen ${fen}`);
        engine.postMessage(`go movetime ${THINK}`);
      });
    },
  };
}
