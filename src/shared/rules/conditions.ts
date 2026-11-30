import type { Change } from './actor';

export const CONDITIONS = [
  'blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated', 'invisible',
  'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious',
] as const;
export type Condition = (typeof CONDITIONS)[number];

export const CONDITION_NAMES: Record<Condition, string> = {
  blinded: 'Cego', charmed: 'Enfeitiçado', deafened: 'Surdo', frightened: 'Amedrontado', grappled: 'Agarrado',
  incapacitated: 'Incapacitado', invisible: 'Invisível', paralyzed: 'Paralisado', petrified: 'Petrificado',
  poisoned: 'Envenenado', prone: 'Caído', restrained: 'Contido', stunned: 'Atordoado', unconscious: 'Inconsciente',
};

const disAttack: Change = { key: 'attack.all', mode: 'disadvantage' };
const failStrDex: Change[] = [
  { key: 'save.str', mode: 'autoFail' },
  { key: 'save.dex', mode: 'autoFail' },
];

/**
 * Efeitos das condições sobre as jogadas do PRÓPRIO personagem.
 * Efeitos sobre ataques CONTRA ele (ex.: vantagem contra um alvo Cego) dependem do alvo e
 * entram junto com o combate. A condição "Amedrontado" exige a fonte do medo à vista; por ora
 * é aplicada sempre (o mestre pode desmarcá-la).
 */
export function conditionChanges(c: Condition): Change[] {
  switch (c) {
    case 'blinded':    return [disAttack];
    case 'frightened': return [disAttack, { key: 'check.all', mode: 'disadvantage' }];
    case 'poisoned':   return [disAttack, { key: 'check.all', mode: 'disadvantage' }];
    case 'prone':      return [disAttack];
    case 'restrained': return [disAttack, { key: 'save.dex', mode: 'disadvantage' }];
    case 'paralyzed':
    case 'stunned':
    case 'unconscious':
    case 'petrified':  return failStrDex;
    default:           return [];
  }
}
