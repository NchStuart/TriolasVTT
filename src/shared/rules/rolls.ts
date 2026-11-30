import { Ability, abilityMod, proficiencyBonus, Skill, SKILLS } from './abilities';
import type { ActorData, DeathSaves } from './actor';
import { collectChanges, keysFor } from './modifiers';
import { combineModes, describeDice, D20Roll, Rng, RollMode, rollD20, rollDice } from './dice';

export interface ModifierLine { label: string; value: number; detail?: string }

export interface RollOutcome {
  label: string;
  d20: D20Roll | null;            // null quando houve falha/sucesso automático (sem rolagem)
  natural: number | null;
  modifiers: ModifierLine[];
  total: number;
  mode: RollMode;
  dc?: number;
  targetAc?: number;
  success?: boolean;
  autoResult?: 'fail' | 'success';
  crit?: 'hit' | 'miss';          // só em ataques (20 natural / 1 natural)
  notes: string[];
}

const sum = (l: ModifierLine[]) => l.reduce((a, m) => a + m.value, 0);
const signed = (v: string) => (v.startsWith('-') || v.startsWith('+') ? v : '+' + v);

interface D20Args {
  actor: ActorData;
  label: string;
  keys: string[];
  base: ModifierLine[];
  rng: Rng;
  mode?: RollMode;                 // vantagem/desvantagem manual (ex.: escolhida pelo mestre)
  dc?: number;
  attack?: boolean;
  targetAc?: number;
}

/** Núcleo de todo Teste de d20: ataques, testes e salvaguardas passam por aqui. */
export function d20Test(a: D20Args): RollOutcome {
  const c = collectChanges(a.actor, a.keys);
  const notes: string[] = [];
  const empty = { d20: null, natural: null, modifiers: [], total: 0, mode: 'normal' as RollMode, dc: a.dc, targetAc: a.targetAc, label: a.label };

  if (c.autoFail.length) return { ...empty, success: false, autoResult: 'fail', notes: [`Falha automática: ${c.autoFail.join(', ')}`] };
  if (c.autoSucceed.length) return { ...empty, success: true, autoResult: 'success', notes: [`Sucesso automático: ${c.autoSucceed.join(', ')}`] };

  const hasAdv = c.advantage.length > 0 || a.mode === 'advantage';
  const hasDis = c.disadvantage.length > 0 || a.mode === 'disadvantage';
  const mode = combineModes(hasAdv, hasDis);
  if (c.advantage.length) notes.push(`Vantagem: ${c.advantage.join(', ')}`);
  if (c.disadvantage.length) notes.push(`Desvantagem: ${c.disadvantage.join(', ')}`);
  if (hasAdv && hasDis) notes.push('Vantagem e desvantagem se anulam.');

  const d20 = rollD20(mode, a.rng);
  const modifiers = [...a.base];
  for (const b of c.bonuses) {
    const r = rollDice(b.value, a.rng);
    modifiers.push({ label: b.label, value: r.total, detail: describeDice(r) });
  }
  const total = d20.kept + sum(modifiers);

  const out: RollOutcome = { label: a.label, d20, natural: d20.kept, modifiers, total, mode, dc: a.dc, targetAc: a.targetAc, notes };
  if (a.attack) {
    if (d20.kept === 20) out.crit = 'hit';
    else if (d20.kept === 1) out.crit = 'miss';
    if (out.crit) out.success = out.crit === 'hit';
    else if (a.targetAc !== undefined) out.success = total >= a.targetAc;
  } else if (a.dc !== undefined) {
    out.success = total >= a.dc;
  }
  return out;
}

interface Opts { rng: Rng; mode?: RollMode; dc?: number }

export function abilityCheck(actor: ActorData, ab: Ability, o: Opts): RollOutcome {
  return d20Test({ ...o, actor, label: `Teste de ${ab.toUpperCase()}`, keys: keysFor.check(ab), base: [{ label: ab.toUpperCase(), value: abilityMod(actor.abilities[ab]) }] });
}

export function skillCheck(actor: ActorData, skill: Skill, o: Opts): RollOutcome {
  const ab = SKILLS[skill];
  const prof = actor.skills[skill] ?? 'none';
  const base = [{ label: ab.toUpperCase(), value: abilityMod(actor.abilities[ab]) }];
  if (prof !== 'none') base.push({ label: prof === 'expertise' ? 'Proficiência (especialista)' : 'Proficiência', value: proficiencyBonus(actor.level) * (prof === 'expertise' ? 2 : 1) });
  return d20Test({ ...o, actor, label: `Teste de ${skill}`, keys: keysFor.check(ab, skill), base });
}

export function savingThrow(actor: ActorData, ab: Ability, o: Opts): RollOutcome {
  const base = [{ label: ab.toUpperCase(), value: abilityMod(actor.abilities[ab]) }];
  if (actor.saveProficiencies.includes(ab)) base.push({ label: 'Proficiência', value: proficiencyBonus(actor.level) });
  return d20Test({ ...o, actor, label: `Salvaguarda de ${ab.toUpperCase()}`, keys: keysFor.save(ab), base });
}

export interface AttackOpts extends Opts {
  ability: Ability;
  kind: 'melee' | 'ranged' | 'spell';
  proficient: boolean;
  bonus?: number;                  // bônus mágico da arma, etc.
  targetAc?: number;
}

export function attackRoll(actor: ActorData, o: AttackOpts): RollOutcome {
  const base: ModifierLine[] = [{ label: o.ability.toUpperCase(), value: abilityMod(actor.abilities[o.ability]) }];
  if (o.proficient) base.push({ label: 'Proficiência', value: proficiencyBonus(actor.level) });
  if (o.bonus) base.push({ label: 'Bônus', value: o.bonus });
  return d20Test({ ...o, actor, label: 'Ataque', keys: keysFor.attack(o.kind), base, attack: true });
}

export interface DamageOpts {
  formula: string;                 // ex.: "1d8"
  ability?: Ability;               // soma o modificador, se informado
  kind: 'melee' | 'ranged' | 'spell';
  critical?: boolean;
  rng: Rng;
}
export interface DamageOutcome { total: number; detail: string; critical: boolean; notes: string[] }

/** Dano: em crítico, rola em dobro TODOS os dados (inclusive os de efeitos, como Marca do Caçador). */
export function damageRoll(actor: ActorData, o: DamageOpts): DamageOutcome {
  const c = collectChanges(actor, keysFor.damage(o.kind));
  let expr = o.formula;
  if (o.ability) {
    const m = abilityMod(actor.abilities[o.ability]);
    if (m !== 0) expr += (m > 0 ? '+' : '') + m;
  }
  for (const b of c.bonuses) expr += signed(b.value);
  const r = rollDice(expr, o.rng, { critical: o.critical });
  return { total: Math.max(0, r.total), detail: describeDice(r), critical: !!o.critical, notes: c.bonuses.map(b => `${b.label}: ${b.value}`) };
}

// ---------- salvaguardas contra a morte ----------
export type DeathSaveResult = 'success' | 'failure' | 'revived' | 'criticalFailure';

export interface DeathSaveOutcome { roll: RollOutcome; result: DeathSaveResult }

/** 10+ = sucesso; 20 natural = volta com 1 PV; 1 natural = 2 falhas. */
export function deathSave(actor: ActorData, rng: Rng, mode?: RollMode): DeathSaveOutcome {
  const roll = d20Test({ actor, label: 'Salvaguarda contra a morte', keys: keysFor.deathSave(), base: [], rng, mode, dc: 10 });
  const n = roll.natural ?? 0;
  const result: DeathSaveResult = n === 20 ? 'revived' : n === 1 ? 'criticalFailure' : roll.total >= 10 ? 'success' : 'failure';
  return { roll, result };
}

export interface DeathSaveState { deathSaves: DeathSaves; status: 'dying' | 'stable' | 'dead' | 'revived' }

export function applyDeathSave(ds: DeathSaves, result: DeathSaveResult): DeathSaveState {
  if (result === 'revived') return { deathSaves: { successes: 0, failures: 0 }, status: 'revived' };
  const successes = ds.successes + (result === 'success' ? 1 : 0);
  const failures = ds.failures + (result === 'failure' ? 1 : result === 'criticalFailure' ? 2 : 0);
  const status = failures >= 3 ? 'dead' : successes >= 3 ? 'stable' : 'dying';
  return { deathSaves: { successes: Math.min(successes, 3), failures: Math.min(failures, 3) }, status };
}

// ---------- teste coletivo (o mestre pede, o sistema processa) ----------
export interface GroupMember { id: string; name: string; data: ActorData }
export interface GroupSaveEntry { id: string; name: string; outcome: RollOutcome }

export function groupSave(members: GroupMember[], ab: Ability, dc: number, rng: Rng): GroupSaveEntry[] {
  return members.map(m => ({ id: m.id, name: m.name, outcome: savingThrow(m.data, ab, { rng, dc }) }));
}
