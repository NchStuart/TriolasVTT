import type { Power, RulesReference, Sheet } from './protocol';
import { abilityNames, backgrounds, expertiseCount, originFeats } from './creation.js';
import type { CreationChoices } from './creation.js';

export const xpThresholds = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000,
  85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];
export const xpLevel = (xp: number) => xpThresholds.filter(threshold => xp >= threshold).length;
export const sheetXp = (sheet: Sheet) => sheet.progression?.xp ?? Math.max(sheet.details?.counters.xp ?? 0, xpThresholds[sheet.level - 1] ?? 0);
export type ClassEntry = RulesReference['classes'][number];
export interface LevelChoices {
  subclass?: string;
  increases?: number[];
  expertise?: string[];
  magic?: string[];
  spellbook?: string[];
  prepared?: string[];
  style?: string;
  hpMode?: 'fixed' | 'rolled';
  feat?: string;
  arcanum?: string;
}
export interface LevelStep extends LevelChoices {
  level: number;
  hpGain: number;
  die?: number;
  before?: { subclass: string; talents: string; magic: string[]; expertise: string[]; spellbook?: string[] };
}
export interface Progression {
  xp: number;
  approved?: number;
  steps?: LevelStep[];
}

export const classSubclasses = (entry: ClassEntry) => [...new Set(entry.abilities.flatMap(feature => feature.subclass ? [feature.subclass] : []))];
const subclassLabels: Record<string, string> = Object.assign(Object.create(null), {
  'Path of the Berserker': 'Trilha do Berserker', 'Path of the Wild Heart': 'Trilha do Coração Selvagem',
  'Path of the World Tree': 'Trilha da Árvore do Mundo', 'Path of the Zealot': 'Trilha do Fanático',
  'College of Lore': 'Colégio do Conhecimento', 'College of Dance': 'Colégio da Dança',
  'College of Glamour': 'Colégio do Glamour', 'College of Valor': 'Colégio da Bravura',
  'Life Domain': 'Domínio da Vida', 'Light Domain': 'Domínio da Luz', 'Trickery Domain': 'Domínio da Trapaça', 'War Domain': 'Domínio da Guerra',
  'Circle of the Land': 'Círculo da Terra', 'Circle of the Moon': 'Círculo da Lua', 'Circle of the Sea': 'Círculo do Mar', 'Circle of the Stars': 'Círculo das Estrelas',
  Champion: 'Campeão', 'Battle Master': 'Mestre da Batalha', 'Eldritch Knight': 'Cavaleiro Místico', 'Psi Warrior': 'Combatente Psíquico',
  'Warrior of the Open Hand': 'Combatente da Mão Espalmada', 'Warrior of Mercy': 'Combatente da Misericórdia',
  'Warrior of Shadow': 'Combatente das Sombras', 'Warrior of the Elements': 'Combatente dos Elementos',
  'Oath of Devotion': 'Juramento da Devoção', 'Oath of the Ancients': 'Juramento dos Anciões',
  'Oath of Glory': 'Juramento da Glória', 'Oath of Vengeance': 'Juramento da Vingança',
  Hunter: 'Caçador', 'Beast Master': 'Senhor das Feras', 'Fey Wanderer': 'Andarilho Feérico', 'Gloom Stalker': 'Vigilante das Sombras',
  Thief: 'Ladrão', 'Arcane Trickster': 'Trapaceiro Arcano', Assassin: 'Assassino', Soulknife: 'Adaga Espiritual',
  'Draconic Sorcery': 'Feitiçaria Dracônica', 'Aberrant Sorcery': 'Feitiçaria Aberrante',
  'Clockwork Sorcery': 'Feitiçaria Mecânica', 'Wild Magic Sorcery': 'Feitiçaria Selvagem',
  'Fiend Patron': 'Patrono Ínfero', 'Archfey Patron': 'Patrono Arquifada', 'Celestial Patron': 'Patrono Celestial',
  'Great Old One Patron': 'Patrono Grande Antigo',
  Evoker: 'Evocador', Abjurer: 'Abjurador', Diviner: 'Adivinhador', Illusionist: 'Ilusionista',
});
const subclassKey = (name: string) => name.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const subclassIds = new Map(Object.entries(subclassLabels).flatMap(([id, label]) => [[subclassKey(id), id], [subclassKey(label), id]]));
export const canonicalSubclass = (name: string) => subclassIds.get(subclassKey(name)) ?? name.trim();
export const subclassLabel = (name: string) => subclassLabels[canonicalSubclass(name)] ?? name;
export const arcaneSubclass = (subclass: string) => subclass === 'Arcane Trickster' || subclass === 'Eldritch Knight';
const subclassSpells: Record<string, Record<number, string>> = {
  'Arcane Trickster': { 3: 'Mage Hand' },
  'College of Glamour': { 3: 'Charm Person|Mirror Image', 6: 'Command' },
  'Life Domain': { 3: 'Aid|Bless|Cure Wounds|Lesser Restoration', 5: 'Mass Healing Word|Revivify',
    7: 'Aura of Life|Death Ward', 9: 'Greater Restoration|Mass Cure Wounds' },
  'Light Domain': { 3: 'Faerie Fire|Burning Hands|Scorching Ray|See Invisibility', 5: 'Fireball|Daylight',
    7: 'Wall of Fire|Arcane Eye', 9: 'Flame Strike|Scrying' },
  'Trickery Domain': { 3: 'Disguise Self|Charm Person|Invisibility|Pass without Trace', 5: 'Nondetection|Hypnotic Pattern',
    7: 'Confusion|Dimension Door', 9: 'Dominate Person|Modify Memory' },
  'War Domain': { 3: 'Spiritual Weapon|Magic Weapon|Shield of Faith|Guiding Bolt', 5: 'Spirit Guardians|Crusader’s Mantle',
    7: 'Fire Shield|Freedom of Movement', 9: 'Steel Wind Strike|Hold Monster' },
  'Circle of the Moon': { 3: 'Cure Wounds|Starry Wisp|Moonbeam', 5: 'Conjure Animals', 7: 'Fount of Moonlight', 9: 'Mass Cure Wounds' },
  'Circle of the Sea': { 3: 'Shatter|Gust of Wind|Fog Cloud|Thunderwave|Ray of Frost', 5: 'Lightning Bolt|Water Breathing',
    7: 'Control Water|Ice Storm', 9: 'Conjure Elemental|Hold Monster' },
  'Circle of the Stars': { 3: 'Guidance|Guiding Bolt' },
  'Warrior of the Elements': { 3: 'Elementalism' },
  'Warrior of Shadow': { 3: 'Minor Illusion|Darkness' },
  'Aberrant Sorcery': { 3: 'Calm Emotions|Arms of Hadar|Detect Thoughts|Dissonant Whispers|Mind Sliver',
    5: 'Hunger of Hadar|Sending', 7: 'Summon Aberration|Evard’s Black Tentacles', 9: 'Rary’s Telepathic Bond|Telekinesis' },
  'Draconic Sorcery': { 3: 'Alter Self|Command|Chromatic Orb|Dragon’s Breath', 5: 'Fear|Fly', 7: 'Charm Monster|Arcane Eye',
    9: 'Summon Dragon|Legend Lore' },
  'Clockwork Sorcery': { 3: 'Alarm|Aid|Protection from Evil and Good|Lesser Restoration', 5: 'Dispel Magic|Protection from Energy',
    7: 'Summon Construct|Freedom of Movement', 9: 'Wall of Force|Greater Restoration' },
  'Fey Wanderer': { 3: 'Charm Person', 5: 'Misty Step', 9: 'Summon Fey', 13: 'Dimension Door', 17: 'Mislead' },
  'Gloom Stalker': { 3: 'Disguise Self', 5: 'Rope Trick', 9: 'Fear', 13: 'Greater Invisibility', 17: 'Seeming' },
  'Oath of Glory': { 3: 'Heroism|Guiding Bolt', 5: 'Enhance Ability|Magic Weapon', 9: 'Haste|Protection from Energy',
    13: 'Compulsion|Freedom of Movement', 17: 'Legend Lore|Yolande’s Regal Presence' },
  'Oath of Devotion': { 3: 'Shield of Faith|Protection from Evil and Good', 5: 'Aid|Zone of Truth',
    9: 'Dispel Magic|Beacon of Hope', 13: 'Guardian of Faith|Freedom of Movement', 17: 'Flame Strike|Commune' },
  'Oath of the Ancients': { 3: 'Speak with Animals|Ensnaring Strike', 5: 'Misty Step|Moonbeam', 9: 'Plant Growth|Protection from Energy',
    13: 'Stoneskin|Ice Storm', 17: 'Commune with Nature|Tree Stride' },
  'Oath of Vengeance': { 3: 'Hunter’s Mark|Bane', 5: 'Hold Person|Misty Step', 9: 'Haste|Protection from Energy',
    13: 'Banishment|Dimension Door', 17: 'Hold Monster|Scrying' },
  'Celestial Patron': { 3: 'Aid|Sacred Flame|Cure Wounds|Light|Guiding Bolt|Lesser Restoration', 5: 'Daylight|Revivify',
    7: 'Guardian of Faith|Wall of Fire', 9: 'Summon Celestial|Greater Restoration' },
  'Archfey Patron': { 3: 'Calm Emotions|Faerie Fire|Phantasmal Force|Misty Step|Sleep', 5: 'Plant Growth|Blink',
    7: 'Dominate Beast|Greater Invisibility', 9: 'Dominate Person|Seeming' },
  'Fiend Patron': { 3: 'Command|Burning Hands|Scorching Ray|Suggestion', 5: 'Fireball|Stinking Cloud',
    7: 'Fire Shield|Wall of Fire', 9: 'Geas|Insect Plague' },
  'Great Old One Patron': { 3: 'Detect Thoughts|Phantasmal Force|Tasha’s Hideous Laughter|Dissonant Whispers', 5: 'Clairvoyance|Hunger of Hadar',
    7: 'Confusion|Summon Aberration', 9: 'Modify Memory|Telekinesis' },
};
export const subclassSpellNames = (subclass: string, level: number): string[] => Object.entries(subclassSpells[subclass] ?? {})
  .filter(([required]) => Number(required) <= level).flatMap(([, names]) => names.split('|'));
const spellKey = (name: string) => name.replace(/[’']/g, '').toLowerCase();
export const grantedSubclassSpell = (name: string, subclass: string, level: number): boolean =>
  subclassSpellNames(subclass, level).some(entry => spellKey(entry) === spellKey(name));
export const initiativeBonus = (sheet: Sheet, bonus: number): number => Math.floor((sheet.scores[1] - 10) / 2)
  + (sheet.talents?.split(',').some(feat => feat.trim() === 'Alert') ? bonus : 0)
  + (sheet.level >= 3 && sheet.details?.notes.subclass === 'Gloom Stalker' ? Math.floor((sheet.scores[4] - 10) / 2) : 0);
const thirdSlots = [
  [], [], [2], [3], [3], [3], [4, 2], [4, 2], [4, 2], [4, 3], [4, 3], [4, 3], [4, 3, 2],
  [4, 3, 2], [4, 3, 2], [4, 3, 3], [4, 3, 3], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 1],
];
export function spellSlots(entry: ClassEntry | undefined, level: number, subclass: string): number[] {
  const row = entry?.rows[level - 1];
  return Array.from({ length: 9 }, (_, index) => arcaneSubclass(subclass) ? thirdSlots[level - 1]?.[index] ?? 0
    : row?.slots[index] ?? (row?.pactCircle === index + 1 ? row.pactSlots ?? 0 : 0));
}
export type SpellCast = { mode: 'slot'; circle: number } | { mode: 'arcanum'; circle: number } | { mode: 'cantrip' } | { mode: 'ritual' };
export const isArcanum = (entry: ClassEntry | undefined, circle: number) => entry?.english === 'Warlock' && circle >= 6;
export function availableCasts(sheet: Sheet, entry: ClassEntry | undefined, power: Power): SpellCast[] {
  if (!power.spell) return [];
  const circle = power.circle ?? 0;
  const prepared = sheet.magic?.includes(power.id);
  if (circle === 0) return prepared ? [{ mode: 'cantrip' }] : [];
  const options: SpellCast[] = [];
  if (prepared) {
    if (isArcanum(entry, circle)) {
      if (sheet.level >= 11 + (circle - 6) * 2 && !sheet.details?.counters['arcanum' + circle]) options.push({ mode: 'arcanum', circle });
    } else {
      spellSlots(entry, sheet.level, sheet.details?.notes.subclass ?? '').forEach((total, index) => {
        if (index + 1 >= circle && total > (sheet.details?.slots[index]?.spent ?? 0)) options.push({ mode: 'slot', circle: index + 1 });
      });
    }
  }
  if (power.ritual && (prepared || entry?.english === 'Wizard' && sheet.spellbook?.includes(power.id))) options.push({ mode: 'ritual' });
  return options;
}
export const isMatchingCast = (option: SpellCast, requested: SpellCast | undefined): boolean =>
  option.mode === requested?.mode && (!('circle' in option) || 'circle' in requested && requested.circle === option.circle);
export function spellLimits(entry: ClassEntry | undefined, level: number, subclass: string): [number, number] {
  if (!entry) return [0, 0];
  if (arcaneSubclass(subclass)) return level < 3 ? [0, 0] : [level >= 10 ? 3 : 2,
    [0, 0, 3, 4, 4, 4, 5, 6, 6, 7, 8, 8, 9, 10, 10, 11, 11, 11, 12, 13][level - 1] ?? 0];
  const values = entry.rows[level - 1]?.resources?.split(/\s+/) ?? [];
  if (['Paladin', 'Ranger'].includes(entry.english)) return [0, Number(values[1]) || 0];
  const offsets: Record<string, number> = { Bard: 1, Cleric: 1, Druid: 1, Sorcerer: 1, Warlock: 1, Wizard: 0 };
  const offset = offsets[entry.english];
  return offset === undefined ? [0, 0] : [Number(values[offset]) || 0, Number(values[offset + 1]) || 0];
}
export const asiAt = (english: string, level: number) =>
  [4, 8, 12, 16].includes(level) || english === 'Fighter' && [6, 14].includes(level) || english === 'Rogue' && level === 10;
export const epicFeats = ['Boon of Combat Prowess', 'Boon of Skill', 'Boon of Speed'];
export const additionalStyleAtStart = (english: string, level: number, subclass: string) =>
  english === 'Fighter' && level >= 7 && subclass === 'Champion';

export function startingAdvancement(choice: CreationChoices, background: string, english: string, level: number) {
  const scores = choice.baseScores.map((value, index) => value + choice.increases[index]);
  const feats = [backgrounds[background]?.feat, choice.speciesFeat].filter((feat): feat is string => !!feat);
  const steps: { level: number; options: { value: string; label: string }[]; valid: boolean }[] = [];
  for (let step = 2; step <= level; step++) {
    if (!asiAt(english, step) && step !== 19) continue;
    const epic = step === 19;
    const options: { value: string; label: string; feat?: string; increases?: number[] }[] = [];
    if (!epic) {
      for (const [index, name] of abilityNames.entries()) {
        if (scores[index] + 2 <= 20) options.push({ value: 'asi:' + index, label: name + ' +2', increases: [index, index] });
        for (let other = index + 1; other < abilityNames.length; other++) {
          if (scores[index] < 20 && scores[other] < 20) {
            options.push({ value: `asi:${index}:${other}`, label: `${name} +1 e ${abilityNames[other]} +1`, increases: [index, other] });
          }
        }
      }
    }
    for (const feat of epic ? epicFeats : originFeats) {
      if (feat !== 'Skilled' && feats.includes(feat)) continue;
      if (!epic) options.push({ value: 'feat:' + feat, label: 'Talento · ' + feat, feat });
      else for (const [index, name] of abilityNames.entries()) {
        if (scores[index] < 30) options.push({ value: `feat:${feat}:${index}`, label: `${feat} · ${name} +1`, feat, increases: [index] });
      }
    }
    const selected = options.find(option => option.value === choice.advances?.[step]);
    if (selected?.feat) feats.push(selected.feat);
    for (const index of selected?.increases ?? []) scores[index]++;
    steps.push({ level: step, options, valid: !!selected });
  }
  return { scores, feats, steps };
}
export function progressionExpertise(sheet: Sheet): string[] {
  const expertise = sheet.progression?.steps?.at(-1)?.expertise ?? sheet.creation?.expertise ?? [];
  const key = sheet.className.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const english = ({ ladino: 'Rogue', rogue: 'Rogue', bardo: 'Bard', bard: 'Bard',
    guardiao: 'Ranger', patrulheiro: 'Ranger', ranger: 'Ranger' } as Record<string, string>)[key];
  return english ? expertise.slice(0, expertiseCount(english, sheet.level)) : expertise;
}
export const spellAvailable = (wizardLevel: number, baseLevel: number, circle: number, subclass: string, level: number) =>
  arcaneSubclass(subclass) ? level >= 3 && wizardLevel < Infinity && (circle === 0 || (thirdSlots[level - 1]?.[circle - 1] ?? 0) > 0) : baseLevel <= level;

export function levelRequirements(sheet: Sheet, entry: ClassEntry, level: number, subclass: string) {
  const previous = sheet.details?.notes.subclass ?? '';
  const oldLimits = spellLimits(entry, sheet.level, previous);
  const newLimits = spellLimits(entry, level, subclass);
  return {
    subclass: level === 3 && !previous,
    asi: asiAt(entry.english, level), epic: level === 19,
    expertise: entry.english === 'Rogue' && level === 6 || entry.english === 'Bard' && [2, 9].includes(level)
      || entry.english === 'Ranger' && level === 9 ? 2 : 0,
    style: ['Paladin', 'Ranger'].includes(entry.english) && level === 2 || entry.english === 'Fighter' && subclass === 'Champion' && level === 7,
    cantrips: Math.max(0, newLimits[0] - oldLimits[0]),
    spells: entry.english === 'Wizard' ? 0 : Math.max(0, newLimits[1] - oldLimits[1]),
    book: entry.english === 'Wizard' ? 2 : 0,
    prepared: entry.english === 'Wizard' ? newLimits[1] : 0,
    arcanum: entry.english === 'Warlock' && [11, 13, 15, 17].includes(level) ? 6 + (level - 11) / 2 : 0,
  };
}
