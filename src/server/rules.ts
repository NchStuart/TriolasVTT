import { randomInt } from 'crypto';
import { Power, RulesReference, Sheet } from '../shared/protocol';
import { grantedSubclassSpell, spellAvailable } from '../shared/progression';
import catalog from './srd-catalog.json';
import { extraSubclassFeatures } from './subclasses';
import translation from './srd-pt-br.json';
import { featureDescriptions, reviseDescription, speciesDescriptions, spellDescriptions, spellNames, spellRequirements } from './pt-br';
const pt = translation as Record<string, string>;

function localizedText(key: string): string {
  const text = pt[key];
  if (!text?.trim()) throw new Error(`Tradução do SRD ausente: ${key}`);
  return reviseDescription(text);
}

export function ruleName(name: string): string {
  const key = name.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  if (key === 'guardiao' || key === 'ranger') return 'patrulheiro';
  if (key === 'pequenino') return 'halfling';
  if (key === 'tiferino') return 'tiefling';
  const characterClass = catalog.classes.find(entry => entry.english.toLowerCase() === key);
  if (characterClass) return characterClass.name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  return key;
}
export const speciesSpeed = (name: string) => ['golias', 'goliath', 'elfo da floresta', 'wood elf'].includes(ruleName(name)) ? 35 : 30;

const skillEntries = [
  ['Acrobatics', 'Acrobacia', 1, 'Manter o equilíbrio, fazer acrobacias ou se mover com agilidade em situação difícil.'],
  ['Arcana', 'Arcanismo', 3, 'Recordar informações sobre magias, itens mágicos, tradições arcanas ou planos.'],
  ['Athletics', 'Atletismo', 0, 'Superar desafios físicos de escalada, salto ou natação.'],
  ['Performance', 'Atuação', 5, 'Entreter uma plateia com música, dança, atuação ou narração.'],
  ['Deception', 'Enganação', 5, 'Ocultar a verdade, sustentar um disfarce ou convencer alguém com uma mentira.'],
  ['Stealth', 'Furtividade', 1, 'Mover-se em silêncio ou passar despercebido.'],
  ['History', 'História', 3, 'Recordar acontecimentos, povos, lugares ou personagens históricos.'],
  ['Intimidation', 'Intimidação', 5, 'Influenciar alguém por ameaça ou demonstração de força.'],
  ['Insight', 'Intuição', 4, 'Interpretar intenções, humor e sinais do comportamento de uma criatura.'],
  ['Investigation', 'Investigação', 3, 'Examinar pistas e deduzir informações a partir delas.'],
  ['Animal Handling', 'Lidar com Animais', 4, 'Acalmar, treinar ou orientar um animal ou uma montaria.'],
  ['Medicine', 'Medicina', 4, 'Reconhecer enfermidades ou prestar primeiros socorros.'],
  ['Nature', 'Natureza', 3, 'Recordar informações sobre terreno, fauna, flora ou clima.'],
  ['Perception', 'Percepção', 4, 'Notar algo por meio dos sentidos, como um som distante ou uma criatura escondida.'],
  ['Persuasion', 'Persuasão', 5, 'Convencer alguém por argumento, boa vontade ou tato.'],
  ['Sleight of Hand', 'Prestidigitação', 1, 'Fazer um truque manual, ocultar um objeto ou furtar um bolso.'],
  ['Religion', 'Religião', 3, 'Recordar divindades, ritos, símbolos e tradições religiosas.'],
  ['Survival', 'Sobrevivência', 4, 'Rastrear, orientar-se, reconhecer perigos naturais ou sobreviver ao ambiente.'],
] as const;
const abilities = ['Força', 'Destreza', 'Constituição', 'Inteligência', 'Sabedoria', 'Carisma'];
export const skills = new Map(skillEntries.map(([name, legacy, ability]) => [name as string, { name, legacy, ability }]));
export const skillDetails = Object.fromEntries(skillEntries.map(([name, , ability, detail]) =>
  [name, `${abilities[ability]} por padrão. ${detail} Role 1d20 e some o modificador e a proficiência, se aplicável.`]));

export function speciesDarkvision(species: string): number {
  switch (ruleName(species)) {
    case 'anao': case 'dwarf': case 'orc': case 'drow': case 'elfo drow': return 120;
    case 'elfo': case 'elf': case 'gnomo': case 'gnome': case 'tiefling': case 'goblin': return 60;
    default: return 0;
  }
}

const implemented: Power[] = [
  { id: 'fire-bolt', name: 'Raio de Fogo', classes: ['feiticeiro', 'mago'], minLevel: 1, spell: true,
    requirements: 'Truque · ação · 120 pés · verbal e somático.',
    description: 'Ataque mágico à distância. Causa 1d10 de fogo no acerto. O dano aumenta nos níveis 5, 11 e 17.' },
  { id: 'magic-missile', name: 'Mísseis Mágicos', classes: ['feiticeiro', 'mago'], minLevel: 1, spell: true,
    requirements: 'Magia de 1º círculo · ação · 120 pés · verbal e somático · preparar e gastar espaço.',
    description: 'Três dardos atingem criaturas visíveis à sua escolha. Cada dardo causa 1d4 + 1 de força. A barra lança no círculo base.' },
  { id: 'healing-word', name: 'Palavra Curativa', classes: ['bardo', 'clerigo', 'druida'], minLevel: 1, spell: true,
    requirements: 'Magia de 1º círculo · ação bônus · 60 pés · verbal · preparar e gastar espaço.',
    description: 'Uma criatura que você vê recupera 2d4 + seu modificador de conjuração em PV. A barra lança no círculo base.' },
  { id: 'bless', name: 'Bênção', classes: ['clerigo', 'paladino'], minLevel: 1, spell: true,
    requirements: 'Magia de 1º círculo · ação · 30 pés · V, S e aspersão de água benta · concentração até 1 min · preparar e gastar espaço.',
    description: 'Até três criaturas somam 1d4 aos ataques e salvaguardas enquanto a magia durar.' },
  { id: 'second-wind', name: 'Second Wind', classes: ['guerreiro'], minLevel: 1,
    requirements: 'Ação bônus · pessoal · um uso de Second Wind.',
    description: 'Recupere 1d10 + seu nível de guerreiro em PV.' },
  { id: 'stonecunning', name: 'Stonecunning', classes: [], species: 'anao', minLevel: 1,
    requirements: 'Ação bônus · tocar ou estar sobre pedra · usos iguais ao bônus de proficiência, recuperados em descanso longo.',
    description: 'Concede sentido sísmico de 60 pés por 10 minutos, enquanto a condição de contato com pedra se aplica. O acompanhamento é manual.' },
];

const spellId: Record<string, string> = { 'Fire Bolt': 'fire-bolt', 'Magic Missile': 'magic-missile',
  'Healing Word': 'healing-word', Bless: 'bless' };
const implementedById = new Map(implemented.map(power => [power.id, power]));
export const reference: RulesReference = {
  classes: catalog.classes.map(entry => ({
    ...entry,
    name: entry.english === 'Ranger' ? 'Guardião' : entry.name,
    abilities: [...entry.abilities.map((feature, index) => ({ ...feature,
      description: localizedText(`class:${entry.english}:${index}`), summary: featureDescriptions[feature.name] })), ...extraSubclassFeatures(entry.english)],
  })),
  species: catalog.species.map(entry => ({
    ...entry,
    name: entry.english === 'Halfling' ? 'Pequenino' : entry.english === 'Tiefling' ? 'Tiferino' : entry.name,
    description: localizedText(`species:${entry.english}`),
    summary: speciesDescriptions[entry.english],
  })),
};
export const powers: Power[] = [
  ...implemented.filter(power => !power.spell),
  ...catalog.spells.map(spell => {
    const id = spellId[spell.name] ?? 'srd:' + spell.name;
    const localized = implementedById.get(id);
    const levels = Object.fromEntries(spell.classes.flatMap(name => {
      const characterClass = reference.classes.find(entry => ruleName(entry.name) === ruleName(name));
      if (!characterClass) return [];
      const level = spell.circle === 0 ? 1 : characterClass.english === 'Warlock' && spell.circle >= 6
        ? 11 + (spell.circle - 6) * 2
        : characterClass.rows.find(row => row.slots[spell.circle - 1] > 0 || (row.pactCircle ?? 0) >= spell.circle)?.level;
      return level ? [[ruleName(name), level]] : [];
    }));
    return { ...spell, id, english: spell.name, name: spell.name, localizedName: spellNames[spell.name],
      requirements: spellRequirements(spell.requirements, localizedText(`requirement:${spell.name}`)),
      description: localizedText(`spell:${spell.name}`), summary: spellDescriptions[spell.name] ?? localized?.description, spell: true,
      ritual: /\bor Ritual\b/i.test(spell.requirements),
      classes: spell.classes.map(ruleName), minLevel: 1, levels };
  }),
];

export function canPrepare(power: Power, className: string, level: number, subclass = ''): boolean {
  return !!power.spell && (grantedSubclassSpell(power.name, subclass, level)
    || spellAvailable(power.levels?.mago ?? Infinity, power.levels?.[ruleName(className)] ?? Infinity, power.circle ?? 0, subclass, level));
}

export function usePower(sheet: Sheet, id: string, castCircle?: number, ritual = false): string | undefined {
  const power = powers.find(entry => entry.id === id);
  const className = ruleName(sheet.className);
  const species = ruleName(sheet.species);
  const subclass = sheet.details?.notes.subclass ?? '';
  if (!power || (power.spell ? !sheet.magic?.includes(id) && !(ritual && className === 'mago' && sheet.spellbook?.includes(id))
    || !canPrepare(power, className, sheet.level, subclass)
    : sheet.level < power.minLevel || !power.classes.includes(className) && power.species !== species && !(power.species === 'anao' && species === 'dwarf'))) return;
  const modifier = Math.floor((sheet.scores[className === 'mago' || subclass === 'Arcane Trickster' || subclass === 'Eldritch Knight' ? 3 : ['clerigo', 'druida', 'patrulheiro'].includes(className) ? 4 : 5] - 10) / 2);
  const proficiency = 2 + Math.floor((sheet.level - 1) / 4);
  const d4 = () => randomInt(1, 5);
  const d10 = () => randomInt(1, 11);
  const extra = Math.max(0, (castCircle ?? power.circle ?? 0) - (power.circle ?? 0));
  const diceTotal = (count: number, sides: number) => Array.from({ length: count }, () => randomInt(1, sides + 1)).reduce((sum, die) => sum + die, 0);
  let detail = power.spell ? 'Uso declarado. Confirme alvos, componentes e efeitos com o mestre.' : power.requirements;
  switch (id) {
    case 'fire-bolt': {
      const die = randomInt(1, 21);
      const count = (1 + [5, 11, 17].filter(level => sheet.level >= level).length) * (die === 20 ? 2 : 1);
      const damage = Array.from({ length: count }, d10);
      detail = `ataque d20 (${die}) + modificadores = ${die + modifier + proficiency}${die === 1 ? ' (erro)' : die === 20 ? ' (crítico)' : ''}. Dano de fogo ${damage.join(' + ')} = ${damage.reduce((a, b) => a + b)} se acertar.`;
      break;
    }
    case 'magic-missile': {
      const damage = d4() + 1;
      detail = `${3 + extra} dardos · ${damage} de dano de força por dardo. Confirme os alvos com o mestre.`;
      break;
    }
    case 'healing-word': detail = `cura de ${Math.max(0, diceTotal(2 + 2 * extra, 4) + modifier)} PV. Confirme o alvo com o mestre.`; break;
    case 'srd:Cure Wounds': detail = `cura de ${Math.max(0, diceTotal(2 + 2 * extra, 8) + modifier)} PV. Confirme o alvo com o mestre.`; break;
    case 'srd:Burning Hands': case 'srd:Fireball': case 'srd:Lightning Bolt': {
      const count = (id === 'srd:Burning Hands' ? 3 : 8) + extra;
      detail = `dano de ${diceTotal(count, 6)} (${count}d6). Resolva alvos e salvaguardas com o mestre.`;
      break;
    }
    case 'second-wind': detail = `cura de ${d10() + sheet.level} PV. Uso registrado. Confirme a aplicação dos PV com o mestre.`; break;
  }
  return `${power.name} — ${detail}`;
}
