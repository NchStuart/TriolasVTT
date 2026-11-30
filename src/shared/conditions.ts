import type { Change } from './actor';

const disAttack: Change = { key: 'attack.all', mode: 'disadvantage' };
const failStrDex: Change[] = [
  { key: 'save.str', mode: 'autoFail' },
  { key: 'save.dex', mode: 'autoFail' },
];

export function conditionChanges(c: string): Change[] {
  if (c === 'blinded') return [disAttack];
  if (c === 'frightened') return [disAttack, { key: 'check.all', mode: 'disadvantage' }];
  if (c === 'poisoned') return [disAttack, { key: 'check.all', mode: 'disadvantage' }];
  if (c === 'prone') return [disAttack];
  if (c === 'restrained') return [disAttack, { key: 'save.dex', mode: 'disadvantage' }];
  if (c === 'paralyzed' || c === 'stunned' || c === 'unconscious' || c === 'petrified') return failStrDex;
  return [];
}