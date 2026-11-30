import test from 'node:test';
import assert from 'node:assert/strict';
import { abilityMod, proficiencyBonus } from '../src/shared/rules/abilities';
import { defaultActorData, applyDamage, applyHealing, ActorData } from '../src/shared/rules/actor';
import { parseDice, rollDice, describeDice, Rng } from '../src/shared/rules/dice';
import { abilityCheck, skillCheck, savingThrow, attackRoll, damageRoll, deathSave, applyDeathSave, groupSave } from '../src/shared/rules/rolls';

/** Gerador determinístico: devolve os resultados na ordem dada. */
const seq = (...v: number[]): Rng => {
  let i = 0;
  return sides => {
    const x = v[i++];
    if (x === undefined) throw new Error('rng esgotado');
    assert.ok(x >= 1 && x <= sides, `resultado ${x} inválido para d${sides}`);
    return x;
  };
};
const actor = (p: Partial<ActorData> = {}): ActorData => ({ ...defaultActorData(), ...p });

test('modificador e bônus de proficiência', () => {
  assert.deepEqual([8, 10, 15, 20].map(abilityMod), [-1, 0, 2, 5]);
  assert.deepEqual([1, 4, 5, 9, 13, 17, 20].map(proficiencyBonus), [2, 2, 3, 4, 5, 6, 6]);
});

test('parse de fórmulas', () => {
  assert.equal(parseDice('2d6+3-1d4').length, 3);
  assert.equal(parseDice('d20').length, 1);
  assert.throws(() => parseDice('2d6 3'));
  assert.throws(() => parseDice('abc'));
  assert.throws(() => parseDice('0d6'));
});

test('crítico dobra os dados mas não o bônus fixo', () => {
  const r = rollDice('1d8+3', seq(4, 6), { critical: true });
  assert.equal(r.total, 13);
  assert.equal(describeDice(r), '2d8(4,6) +3');
});

test('perícia com especialização', () => {
  const a = actor({ level: 5, abilities: { ...defaultActorData().abilities, dex: 16 }, skills: { stealth: 'expertise' } });
  const r = skillCheck(a, 'stealth', { rng: seq(10) });
  assert.equal(r.total, 10 + 3 + 6); // d20 + DEX + 2x proficiência(3)
});

test('salvaguarda com proficiência e Bênção (1d4)', () => {
  const a = actor({
    level: 1, saveProficiencies: ['wis'],
    abilities: { ...defaultActorData().abilities, wis: 14 },
    effects: [{ id: 'b', label: 'Bênção', changes: [{ key: 'save.all', mode: 'bonus', value: '1d4' }] }],
  });
  const r = savingThrow(a, 'wis', { rng: seq(12, 3), dc: 17 });
  assert.equal(r.total, 12 + 2 + 2 + 3);
  assert.equal(r.success, true);
});

test('vantagem pega o maior; vantagem + desvantagem se anulam', () => {
  const adv = abilityCheck(actor(), 'str', { rng: seq(5, 17), mode: 'advantage' });
  assert.equal(adv.natural, 17);
  const a = actor({
    conditions: ['poisoned'],
    effects: [{ id: 'e', label: 'Auxílio', changes: [{ key: 'check.all', mode: 'advantage' }] }],
  });
  const r = abilityCheck(a, 'str', { rng: seq(9) });
  assert.equal(r.mode, 'normal');
  assert.equal(r.d20?.rolls.length, 1);
});

test('condições: paralisado falha DEX automaticamente; exaustão reduz 2 por nível', () => {
  const p = savingThrow(actor({ conditions: ['paralyzed'] }), 'dex', { rng: seq(20), dc: 5 });
  assert.equal(p.autoResult, 'fail');
  assert.equal(p.success, false);
  const e = abilityCheck(actor({ exhaustion: 2 }), 'str', { rng: seq(10) });
  assert.equal(e.total, 10 - 4);
});

test('ataque: 20 natural acerta sempre, 1 natural erra sempre', () => {
  const a = actor();
  const hit = attackRoll(a, { ability: 'str', kind: 'melee', proficient: true, targetAc: 30, rng: seq(20) });
  assert.equal(hit.crit, 'hit');
  assert.equal(hit.success, true);
  const miss = attackRoll(a, { ability: 'str', kind: 'melee', proficient: true, targetAc: 5, rng: seq(1) });
  assert.equal(miss.crit, 'miss');
  assert.equal(miss.success, false);
  const normal = attackRoll(a, { ability: 'str', kind: 'melee', proficient: true, targetAc: 14, rng: seq(12) });
  assert.equal(normal.total, 12 + 0 + 2);
  assert.equal(normal.success, true);
});

test('dano crítico dobra todos os dados, inclusive de efeitos', () => {
  const a = actor({
    abilities: { ...defaultActorData().abilities, str: 16 },
    effects: [{ id: 'm', label: 'Marca', changes: [{ key: 'damage.all', mode: 'bonus', value: '1d6' }] }],
  });
  const d = damageRoll(a, { formula: '1d8', ability: 'str', kind: 'melee', critical: true, rng: seq(3, 4, 2, 5) });
  assert.equal(d.total, 3 + 4 + 2 + 5 + 3);
});

test('salvaguardas contra a morte', () => {
  const a = actor();
  assert.equal(deathSave(a, seq(20)).result, 'revived');
  assert.equal(deathSave(a, seq(1)).result, 'criticalFailure');
  assert.equal(deathSave(a, seq(10)).result, 'success');
  assert.equal(deathSave(a, seq(9)).result, 'failure');
  let ds = { successes: 0, failures: 0 };
  ds = applyDeathSave(ds, 'success').deathSaves;
  ds = applyDeathSave(ds, 'success').deathSaves;
  assert.equal(applyDeathSave(ds, 'success').status, 'stable');
  assert.equal(applyDeathSave({ successes: 0, failures: 1 }, 'criticalFailure').status, 'dead');
});

test('PV: temporários primeiro, morte instantânea, cura limitada ao máximo', () => {
  const r = applyDamage({ max: 20, value: 10, temp: 5 }, 8);
  assert.deepEqual(r.hp, { max: 20, value: 7, temp: 0 });
  assert.equal(r.droppedToZero, false);
  const z = applyDamage({ max: 20, value: 5, temp: 0 }, 10);
  assert.equal(z.droppedToZero, true);
  assert.equal(z.instantDeath, false);
  assert.equal(applyDamage({ max: 10, value: 5, temp: 0 }, 15).instantDeath, true);
  assert.equal(applyHealing({ max: 20, value: 18, temp: 0 }, 10).value, 20);
});

test('teste coletivo', () => {
  const strong = actor({ saveProficiencies: ['con'], abilities: { ...defaultActorData().abilities, con: 14 } });
  const res = groupSave([{ id: 'a', name: 'Ana', data: strong }, { id: 'b', name: 'Bia', data: actor() }], 'con', 12, seq(10, 10));
  assert.deepEqual(res.map(r => r.outcome.success), [true, false]);
});
