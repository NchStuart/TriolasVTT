import type { VttDocument } from '../protocol';
import { ABILITIES, Ability, Skill } from './abilities';
import type { Condition } from './conditions';

export type Proficiency = 'none' | 'proficient' | 'expertise';

/**
 * Uma alteração nas jogadas. `key` diz a quais jogadas se aplica:
 *   attack.all | attack.melee | attack.ranged | attack.spell
 *   save.all | save.<hab> | save.death
 *   check.all | check.<hab> | check.skill.<perícia> | initiative
 *   damage.all | damage.<melee|ranged|spell>
 * `value` é um número ou fórmula de dados ("1d4", "-2") quando `mode` = 'bonus'.
 */
export interface Change {
  key: string;
  mode: 'bonus' | 'advantage' | 'disadvantage' | 'autoFail' | 'autoSucceed';
  value?: string;
}

export interface ActiveEffect { id: string; label: string; changes: Change[]; disabled?: boolean }
export interface HitPoints { max: number; value: number; temp: number }
export interface DeathSaves { successes: number; failures: number }

export interface ActorData {
  level: number;
  abilities: Record<Ability, number>;
  saveProficiencies: Ability[];
  skills: Partial<Record<Skill, Proficiency>>;
  hp: HitPoints;
  deathSaves: DeathSaves;
  inspiration: boolean;
  conditions: Condition[];
  exhaustion: number;
  effects: ActiveEffect[];
}

export function defaultActorData(): ActorData {
  return {
    level: 1,
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    saveProficiencies: [],
    skills: {},
    hp: { max: 1, value: 1, temp: 0 },
    deathSaves: { successes: 0, failures: 0 },
    inspiration: false,
    conditions: [],
    exhaustion: 0,
    effects: [],
  };
}

/** Lê os dados de um documento do tipo ator, completando o que faltar com valores padrão. */
export function actorDataOf(doc: VttDocument): ActorData {
  const d = defaultActorData();
  const raw = doc.data as Partial<ActorData>;
  return {
    ...d,
    ...raw,
    abilities: { ...d.abilities, ...(raw.abilities ?? {}) },
    hp: { ...d.hp, ...(raw.hp ?? {}) },
    deathSaves: { ...d.deathSaves, ...(raw.deathSaves ?? {}) },
  };
}

export const isAbility = (v: string): v is Ability => (ABILITIES as readonly string[]).includes(v);

// ---------- pontos de vida ----------
export interface DamageResult { hp: HitPoints; droppedToZero: boolean; instantDeath: boolean }

/** Dano consome PV temporários primeiro. Se o excedente após chegar a 0 for >= PV máximos, morte instantânea. */
export function applyDamage(hp: HitPoints, amount: number): DamageResult {
  let remaining = Math.max(0, Math.floor(amount));
  const absorbed = Math.min(hp.temp, remaining);
  remaining -= absorbed;
  const value = Math.max(0, hp.value - remaining);
  const overflow = remaining - hp.value;
  return {
    hp: { max: hp.max, value, temp: hp.temp - absorbed },
    droppedToZero: hp.value > 0 && value === 0,
    instantDeath: value === 0 && overflow >= hp.max,
  };
}

export function applyHealing(hp: HitPoints, amount: number): HitPoints {
  return { ...hp, value: Math.min(hp.max, hp.value + Math.max(0, Math.floor(amount))) };
}
