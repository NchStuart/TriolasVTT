import { Monster, Sheet } from '../shared/protocol';
import entries from './srd-monsters.json';
import translations from './srd-monsters-pt-br.json';
import { reviseDescription } from './pt-br';
import { skills } from './rules';
import { creatureSizes } from '../shared/inventory';
import type { CreatureSize } from '../shared/inventory';

const monsters = entries as Monster[];
const byId = new Map(monsters.map(monster => [monster.id, monster]));
const translatedActions = translations as Record<string, string>;

const vocabulary: Record<string, string> = {
  Tiny: 'minúsculo', Small: 'pequeno', Medium: 'médio', Large: 'grande', Huge: 'enorme', Gargantuan: 'colossal',
  Aberration: 'aberração', Beast: 'besta', Celestial: 'celestial', Construct: 'constructo', Dragon: 'dragão',
  Elemental: 'elemental', Fey: 'feérico', Fiend: 'ínfero', Giant: 'gigante', Humanoid: 'humanoide',
  Monstrosity: 'monstruosidade', Ooze: 'limo', Plant: 'planta', Undead: 'morto-vivo',
  'Chaotic Evil': 'caótico e mau', 'Chaotic Good': 'caótico e bom', 'Chaotic Neutral': 'caótico e neutro',
  'Lawful Evil': 'ordeiro e mau', 'Lawful Good': 'ordeiro e bom', 'Lawful Neutral': 'ordeiro e neutro',
  'Neutral Evil': 'neutro e mau', 'Neutral Good': 'neutro e bom', Neutral: 'neutro', Unaligned: 'sem alinhamento',
  Chromatic: 'cromático', Metallic: 'metálico', Goblinoid: 'goblinoide', Shapechanger: 'metamorfo',
  Demon: 'demônio', Devil: 'diabo', 'Swarm of Tiny Undead': 'enxame de mortos-vivos minúsculos',
  'Swarm of Tiny Beasts': 'enxame de bestas minúsculas', Angel: 'anjo', Genie: 'gênio',
  Druid: 'druida', Titan: 'titã', Wizard: 'mago', Cleric: 'clérigo', Lycanthrope: 'licantropo', Dinosaur: 'dinossauro',
  Burrow: 'escavação', Climb: 'escalada', Fly: 'voo', Swim: 'natação', '(hover)': '(paira)',
  Darkvision: 'visão no escuro', Blindsight: 'visão às cegas', Tremorsense: 'sentido sísmico',
  Truesight: 'visão verdadeira', 'Passive Perception': 'percepção passiva',
  'unimpeded by magical darkness': 'sem impedimento por escuridão mágica',
  Acid: 'ácido', Bludgeoning: 'contundente', Cold: 'frio', Fire: 'fogo', Force: 'força', Lightning: 'elétrico',
  Necrotic: 'necrótico', Piercing: 'perfurante', Poison: 'veneno', Psychic: 'psíquico', Radiant: 'radiante',
  Slashing: 'cortante', Thunder: 'trovejante', Blinded: 'cego', Charmed: 'enfeitiçado', Deafened: 'surdo',
  Exhaustion: 'exaustão', Frightened: 'amedrontado', Grappled: 'agarrado', Incapacitated: 'incapacitado',
  Invisible: 'invisível', Paralyzed: 'paralisado', Petrified: 'petrificado', Poisoned: 'envenenado',
  Prone: 'caído', Restrained: 'contido', Stunned: 'atordoado', Unconscious: 'inconsciente',
  Common: 'comum', Elvish: 'élfico', Dwarvish: 'anão', Sylvan: 'silvestre', Draconic: 'dracônico',
  Abyssal: 'abissal', Infernal: 'infernal', Primordial: 'primordial', Druidic: 'druídico',
  'Deep Speech': 'fala profunda', Undercommon: 'subcomum', 'Thieves’ Cant': 'gíria de ladrão',
  telepathy: 'telepatia', None: 'nenhum', All: 'todos',
  'plus one other language': 'e mais um idioma', 'plus two other languages': 'e mais dois idiomas',
  'plus three other languages': 'e mais três idiomas', 'plus five other languages': 'e mais cinco idiomas',
  'can’t speak them': 'não consegue falá-los', 'can’t speak': 'não consegue falar',
  'understands commands given in any language': 'entende ordens dadas em qualquer idioma', understands: 'entende',
  'works only with creatures that understand': 'funciona apenas com criaturas que entendem',
  'doesn’t allow the receiving creature to respond telepathically': 'a criatura que recebe não consegue responder por telepatia',
  'in bear form': 'na forma de urso', 'in boar form': 'na forma de javali', 'in rat form': 'na forma de rato',
  'in tiger form': 'na forma de tigre', 'in wolf form': 'na forma de lobo', 'but': 'mas', 'and': 'e',
  'in its true form only': 'apenas em sua forma verdadeira', 'in all forms': 'em todas as formas',
  'Leather Armor': 'armadura de couro', 'Studded Leather Armor': 'armadura de couro batido', 'Hide Armor': 'armadura de peles',
  'Chain Shirt': 'camisão de malha', 'Chain Mail': 'cota de malha', 'Half Plate Armor': 'meia armadura de placas',
  'Plate Armor': 'armadura de placas', 'Splint Armor': 'armadura de talas', Breastplate: 'peitoral',
  'Light Crossbow': 'besta leve', 'Heavy Crossbow': 'besta pesada', 'Hand Crossbow': 'besta de mão',
  Shortsword: 'espada curta', Longsword: 'espada longa', Greatsword: 'espadão', Scimitar: 'cimitarra', Rapier: 'rapieira',
  Longbow: 'arco longo', Shortbow: 'arco curto', Pistol: 'pistola', Greataxe: 'machado grande',
  Battleaxe: 'machado de batalha', Handaxes: 'machadinhas', Javelins: 'azagaias', Morningstar: 'maça estrelada',
  'Light Hammers': 'martelos leves', Warhammer: 'martelo de guerra', Mace: 'maça', Club: 'clava', Greatclub: 'clava grande',
  Pike: 'pique', Sickle: 'foice', Shield: 'escudo', Spear: 'lança', Spears: 'lanças', Daggers: 'adagas',
  'Holy Symbol': 'símbolo sagrado', 'Component Pouch': 'bolsa de componentes', Wand: 'varinha', 'Thieves’ Tools': 'ferramentas de ladrão',
  PB: 'bônus de proficiência', 'or': 'ou', 'in lair': 'no covil',
};

const terms = Object.keys(vocabulary).sort((a, b) => b.length - a.length);
const words = new RegExp(`(?<![\\p{L}])(?:${terms.map(term => term.replace(/[.*+?^$${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}])`, 'giu');
const normalizedTerms = new Map(terms.map(term => [term.toLowerCase(), vocabulary[term]]));
function localizeStats(text: string): string {
  return text.replace(words, term => normalizedTerms.get(term.toLowerCase()) ?? term)
    .replace(/\b1 ft\./g, '1 pé').replace(/\bft\./g, 'pés')
    .replace(/(\d),(?=\d{3}\b)/g, '$1.');
}

export const monsterIndex = monsters.map(({ id, name, cr, armor, hp }) => ({ id, name, cr: localizeStats(cr), armor, hp }));

export function monsterXp(cr: string, lair = false): number {
  const match = /XP\s*([\d,.]+)(?:,\s*or\s*([\d,.]+)\s*in lair)?/i.exec(cr);
  const combatXp = /XP\s*0\s+or\s+10/i.test(cr) ? '10' : undefined;
  return Number((lair && match?.[2] || combatXp || match?.[1] || '0').replace(/[,.]/g, ''));
}

const fieldLabels: Record<string, string> = {
  Skills: 'Perícias', Resistances: 'Resistências', Vulnerabilities: 'Vulnerabilidades', Immunities: 'Imunidades',
  Gear: 'Equipamento', Languages: 'Idiomas',
};
const actionOverrides: Record<string, string> = {
  'The goblin takes the Disengage or Hide action.': 'O goblin realiza a ação Desengajar ou Esconder-se.',
  'Melee or Ranged Attack Roll: +4, reach 5 ft. or range 20/60 ft. Hit: 4 (1d4 + 2) Piercing damage.':
    'Jogada de ataque corpo a corpo ou à distância: +4, alcance de 5 pés ou distância de 20/60 pés. Acerto: 4 (1d4 + 2) de dano perfurante.',
  'The wolf has Advantage on attack rolls against a creature if at least one of the wolf’s allies is within 5 feet of the creature and the ally doesn’t have the Incapacitated condition.':
    'O lobo tem vantagem em ataques contra uma criatura se pelo menos um aliado do lobo estiver a até 5 pés dela e esse aliado não estiver Incapacitado.',
  'Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Piercing damage. If the target is a Medium or smaller creature, it has the Prone condition.':
    'Jogada de ataque corpo a corpo: +4, alcance de 5 pés. Acerto: 5 (1d6 + 2) de dano perfurante. Se o alvo for Médio ou menor, fica Caído.',
  'Trigger: A creature or a source of Bright Light moves within 30 feet of the shrieker. Response: The shrieker emits a shriek audible within 300 feet of itself for 1 minute or until the shrieker dies.':
    'Gatilho: uma criatura ou fonte de luz plena se move a até 30 pés do fungo. Resposta: o fungo emite um grito audível a até 300 pés durante 1 minuto ou até morrer.',
};

function displayAction(monster: Monster, action: Monster['actions'][number], index: number): string {
  const source = action.description;
  if (/^The .+ can breathe air and water\.$/.test(source)) return 'A criatura pode respirar no ar e na água.';
  if (/^If the .+ fails a saving throw, it can choose to succeed instead\.$/.test(source)) {
    return 'Se a criatura falhar em uma salvaguarda, pode escolher passar.';
  }
  const simpleAttack = /^(Melee|Ranged|Melee or Ranged) Attack Roll: ([+−-]\d+), (reach|range) ([\d/]+) ft\. Hit: (\d+(?: \([^)]+\))?) (\w+) damage\.$/.exec(source);
  if (simpleAttack) {
    const [, type, bonus, reach, distance, damage, damageType] = simpleAttack;
    const attack = type === 'Melee' ? 'corpo a corpo' : type === 'Ranged' ? 'à distância' : 'corpo a corpo ou à distância';
    return `Jogada de ataque ${attack}: ${bonus}, ${reach === 'reach' ? 'alcance' : 'distância'} de ${distance} ${distance === '1' ? 'pé' : 'pés'}. Acerto: ${damage} de dano ${localizeStats(damageType)}.`;
  }
  const breath = /^(\w+) Saving Throw: DC (\d+), each creature in a (\d+)-foot Cone\. Failure: (\d+ \([^)]+\)) (\w+) damage\. Success: Half damage\.$/.exec(source);
  if (breath) {
    const [, ability, dc, range, damage, kind] = breath;
    const attribute: Record<string, string> = { Strength: 'Força', Dexterity: 'Destreza', Constitution: 'Constituição',
      Intelligence: 'Inteligência', Wisdom: 'Sabedoria', Charisma: 'Carisma' };
    return `Salvaguarda de ${attribute[ability]} CD ${dc} para cada criatura no cone de ${range} pés. Falha: ${damage} de dano ${localizeStats(kind)}. Sucesso: metade do dano.`;
  }
  const translation = actionOverrides[source] ?? translatedActions[`${monster.id}:${index}`];
  if (!translation?.trim() && action.description.trim()) throw new Error(`Tradução de ação ausente: ${monster.id}:${index}`);
  return reviseDescription(translation ?? '');
}

const localizedMonsters = new Map<string, Monster>();
export function monsterForDisplay(monster?: Monster): Monster | undefined {
  if (!monster) return;
  const cached = localizedMonsters.get(monster.id);
  if (cached) return cached;
  const labels = [...monster.stats.matchAll(/ (Skills|Resistances|Vulnerabilities|Immunities|Gear|Senses|Languages|CR) /g)];
  let senses = monster.senses;
  const details = labels.flatMap((match, index) => {
    const key = match[1];
    const value = monster.stats.slice(match.index + match[0].length, labels[index + 1]?.index);
    if (key === 'Senses') senses = value;
    const title = fieldLabels[key];
    if (!title) return [];
    const localized = key === 'Skills' ? value.replace(/[A-Za-z ]+(?=\s+[+−-]\d)/g, name => {
      const trimmed = name.trim();
      return name.replace(trimmed, skills.get(trimmed)?.legacy ?? trimmed);
    }) : localizeStats(value);
    return [`${title}: ${localized}`];
  });
  const saves = ['Str', 'Dex', 'Con', 'Int', 'Wis', 'Cha'].map((attribute, index) => {
    const value = monster.saves[attribute];
    return `${['Força', 'Destreza', 'Constituição', 'Inteligência', 'Sabedoria', 'Carisma'][index]} ${value >= 0 ? '+' : ''}${value}`;
  });
  if (monster.legendaryUses) {
    const { normal, lair } = monster.legendaryUses;
    details.push(`Usos de ações lendárias: ${normal}${lair ? ` (${lair} no covil)` : ''}`);
  }
  const localized = {
    ...monster, kind: localizeStats(monster.kind), cr: localizeStats(monster.cr),
    xp: monsterXp(monster.cr), lairXp: /in lair/.test(monster.cr) ? monsterXp(monster.cr, true) : undefined,
    speedText: localizeStats(monster.speedText), senses: localizeStats(senses),
    stats: ['Salvaguardas: ' + saves.join(', '), ...details].join('\n'),
    actions: monster.actions.map((action, index) => ({ ...action, description: displayAction(monster, action, index) })),
  };
  localizedMonsters.set(monster.id, localized);
  return localized;
}

export function getMonster(id?: string): Monster | undefined { return id ? byId.get(id) : undefined; }

export function monsterSheet(monster: Monster): Sheet {
  const size = monster.kind.split(' ')[0].toLowerCase() as CreatureSize;
  return { level: 1, className: '', species: '', background: '', scores: [...monster.scores],
    hp: monster.hp, maxHp: monster.hp, armor: monster.armor, speed: monster.speed, notes: '',
    size: Object.hasOwn(creatureSizes, size) ? size : undefined };
}
