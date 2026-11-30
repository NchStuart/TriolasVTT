/** Gerador de dados: retorna um inteiro de 1 a `sides`. O servidor injeta um gerador seguro (crypto). */
export type Rng = (sides: number) => number;

export type DiceTerm =
  | { kind: 'dice'; count: number; sides: number; sign: 1 | -1 }
  | { kind: 'flat'; value: number };

export interface DicePart { text: string; rolls: number[]; subtotal: number }
export interface DiceResult { formula: string; total: number; parts: DicePart[] }

const TERM = /([+-]?)(?:(\d*)d(\d+)|(\d+))/y;

/** "2d6+3-1d4" -> termos. Aceita "d20", espaços e maiúsculas. */
export function parseDice(expr: string): DiceTerm[] {
  if (/[0-9]\s+[0-9]/.test(expr)) throw new Error(`Fórmula inválida: "${expr.trim()}"`); // evita "2d6 3" virar 2d63
  const s = expr.replace(/\s+/g, '').toLowerCase();
  if (!s) throw new Error('Fórmula vazia.');
  const terms: DiceTerm[] = [];
  let pos = 0;
  while (pos < s.length) {
    TERM.lastIndex = pos;
    const m = TERM.exec(s);
    if (!m || (pos > 0 && m[1] === '')) throw new Error(`Fórmula inválida: "${expr.trim()}"`);
    const sign: 1 | -1 = m[1] === '-' ? -1 : 1;
    if (m[3] !== undefined) {
      const count = m[2] === '' ? 1 : Number(m[2]);
      const sides = Number(m[3]);
      if (count < 1 || count > 100 || sides < 2 || sides > 1000) throw new Error(`Dados fora do limite: "${m[0]}"`);
      terms.push({ kind: 'dice', count, sides, sign });
    } else {
      terms.push({ kind: 'flat', value: sign * Number(m[4]) });
    }
    pos = TERM.lastIndex;
  }
  return terms;
}

/** Rola uma fórmula. Em acerto crítico (`critical`), todos os dados são rolados em dobro; números fixos não. */
export function rollDice(expr: string, rng: Rng, opts: { critical?: boolean } = {}): DiceResult {
  const parts: DicePart[] = [];
  let total = 0;
  for (const t of parseDice(expr)) {
    if (t.kind === 'flat') {
      parts.push({ text: (t.value < 0 ? '-' : '+') + Math.abs(t.value), rolls: [], subtotal: t.value });
      total += t.value;
      continue;
    }
    const count = opts.critical ? t.count * 2 : t.count;
    const rolls = Array.from({ length: count }, () => rng(t.sides));
    const subtotal = t.sign * rolls.reduce((a, b) => a + b, 0);
    parts.push({ text: `${t.sign < 0 ? '-' : ''}${count}d${t.sides}`, rolls, subtotal });
    total += subtotal;
  }
  return { formula: expr.trim(), total, parts };
}

/** "2d6(3,5) +3" */
export function describeDice(r: DiceResult): string {
  return r.parts.map(p => (p.rolls.length ? `${p.text}(${p.rolls.join(',')})` : p.text)).join(' ');
}

export type RollMode = 'normal' | 'advantage' | 'disadvantage';
export interface D20Roll { rolls: number[]; kept: number; mode: RollMode }

export function rollD20(mode: RollMode, rng: Rng): D20Roll {
  const a = rng(20);
  if (mode === 'normal') return { rolls: [a], kept: a, mode };
  const b = rng(20);
  return { rolls: [a, b], kept: mode === 'advantage' ? Math.max(a, b) : Math.min(a, b), mode };
}

/** Regra do 5e: vantagem e desvantagem de qualquer fonte se anulam, sem importar quantas sejam. */
export function combineModes(hasAdvantage: boolean, hasDisadvantage: boolean): RollMode {
  if (hasAdvantage && hasDisadvantage) return 'normal';
  return hasAdvantage ? 'advantage' : hasDisadvantage ? 'disadvantage' : 'normal';
}
