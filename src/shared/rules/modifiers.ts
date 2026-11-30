import { Ability, Skill } from './abilities';
import type { ActorData, Change } from './actor';
import { CONDITION_NAMES, conditionChanges } from './conditions';

/** Chaves que identificam uma jogada, usadas para descobrir quais efeitos se aplicam a ela. */
export const keysFor = {
  attack: (kind: 'melee' | 'ranged' | 'spell') => ['attack.all', `attack.${kind}`],
  save: (ab: Ability) => ['save.all', `save.${ab}`],
  deathSave: () => ['save.death'],
  check: (ab: Ability, skill?: Skill) => ['check.all', `check.${ab}`, ...(skill ? [`check.skill.${skill}`] : [])],
  initiative: () => ['check.all', 'check.dex', 'initiative'],
  damage: (kind: 'melee' | 'ranged' | 'spell') => ['damage.all', `damage.${kind}`],
};

export interface Collected {
  advantage: string[];
  disadvantage: string[];
  autoFail: string[];
  autoSucceed: string[];
  bonuses: { label: string; value: string }[];
}

/** Junta tudo que afeta uma jogada: efeitos ativos, condições e exaustão. */
export function collectChanges(actor: ActorData, keys: string[]): Collected {
  const want = new Set(keys);
  const out: Collected = { advantage: [], disadvantage: [], autoFail: [], autoSucceed: [], bonuses: [] };

  const apply = (label: string, ch: Change) => {
    if (!want.has(ch.key)) return;
    switch (ch.mode) {
      case 'advantage': out.advantage.push(label); break;
      case 'disadvantage': out.disadvantage.push(label); break;
      case 'autoFail': out.autoFail.push(label); break;
      case 'autoSucceed': out.autoSucceed.push(label); break;
      case 'bonus': if (ch.value !== undefined && ch.value !== '') out.bonuses.push({ label, value: ch.value }); break;
    }
  };

  for (const e of actor.effects) if (!e.disabled) for (const ch of e.changes) apply(e.label, ch);
  for (const c of actor.conditions) for (const ch of conditionChanges(c)) apply(CONDITION_NAMES[c], ch);
  if (actor.exhaustion > 0) {
    // Exaustão (regras de 2024): -2 por nível em todo Teste de d20.
    for (const key of ['attack.all', 'check.all', 'save.all']) {
      apply(`Exaustão ${actor.exhaustion}`, { key, mode: 'bonus', value: String(-2 * actor.exhaustion) });
    }
  }
  return out;
}
