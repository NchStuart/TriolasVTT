export const abilityNames = ['Força', 'Destreza', 'Constituição', 'Inteligência', 'Sabedoria', 'Carisma'];
export const commonLanguages = ['Língua de Sinais Comum', 'Dracônico', 'Anão', 'Élfico', 'Gigante', 'Gnômico', 'Goblin', 'Pequenino', 'Orc'];
export const alignments = ['Leal e Bom', 'Neutro e Bom', 'Caótico e Bom', 'Leal e Neutro', 'Neutro', 'Caótico e Neutro', 'Leal e Mau', 'Neutro e Mau', 'Caótico e Mau'];
export const standardScores = [15, 14, 13, 12, 10, 8];
export interface CreationChoices {
  baseScores: number[];
  increases: number[];
  classSkills: string[];
  speciesSkill: string;
  languages: string[];
  tool: string;
  armor: string;
  fightingStyle: string;
  expertise: string[];
  method: 'standard' | 'point-buy' | 'manual';
  subclass: string;
  speciesFeat?: string;
  advances?: Record<number, string>;
  additionalStyle?: string;
  startingPack?: boolean;
  startingGold?: boolean;
  size?: 'small' | 'medium';
}

export const fightingStyles = ['Archery', 'Blind Fighting', 'Defense', 'Dueling', 'Great Weapon Fighting', 'Interception', 'Protection', 'Thrown Weapon Fighting', 'Two-Weapon Fighting', 'Unarmed Fighting'];
export const originFeats = ['Alert', 'Crafter', 'Healer', 'Lucky', 'Magic Initiate (Cleric)', 'Magic Initiate (Druid)', 'Magic Initiate (Wizard)', 'Musician', 'Savage Attacker', 'Skilled', 'Tavern Brawler', 'Tough'];
export const styleAvailable = (className: string, level: number) => className === 'Fighter' || (['Paladin', 'Ranger'].includes(className) && level >= 2);
export const expertiseCount = (className: string, level: number) => className === 'Rogue' ? (level >= 6 ? 4 : 2)
  : className === 'Bard' && level >= 2 ? (level >= 9 ? 4 : 2) : className === 'Ranger' && level >= 9 ? 2 : 0;

export const backgrounds: Record<string, { abilities: number[]; skills: string[]; feat: string; tool: string }> = Object.create(null);
for (const [name, indices, skills, feat, tool] of [
  ['Acólito', '345', 'Insight,Religion', 'Magic Initiate (Cleric)', 'Suprimentos de Calígrafo'],
  ['Artesão', '013', 'Investigation,Persuasion', 'Crafter', '@artisan'],
  ['Artista', '015', 'Acrobatics,Performance', 'Musician', '@instrument'],
  ['Charlatão', '125', 'Deception,Sleight of Hand', 'Skilled', 'Kit de Falsificação'],
  ['Criminoso', '123', 'Stealth,Sleight of Hand', 'Alert', 'Ferramentas de Ladrão'],
  ['Eremita', '245', 'Medicine,Religion', 'Healer', 'Kit de Herbalismo'],
  ['Escriba', '134', 'Investigation,Perception', 'Skilled', 'Suprimentos de Calígrafo'],
  ['Fazendeiro', '024', 'Animal Handling,Nature', 'Tough', 'Ferramentas de Carpinteiro'],
  ['Guarda', '034', 'Athletics,Perception', 'Alert', '@game'],
  ['Guia', '124', 'Stealth,Survival', 'Magic Initiate (Druid)', 'Ferramentas de Cartógrafo'],
  ['Marinheiro', '014', 'Acrobatics,Perception', 'Tavern Brawler', 'Ferramentas de Navegador'],
  ['Mercador', '235', 'Animal Handling,Persuasion', 'Lucky', 'Ferramentas de Navegador'],
  ['Nobre', '035', 'History,Persuasion', 'Skilled', '@game'],
  ['Sábio', '234', 'Arcana,History', 'Magic Initiate (Wizard)', 'Suprimentos de Calígrafo'],
  ['Soldado', '012', 'Athletics,Intimidation', 'Savage Attacker', '@game'],
  ['Andarilho', '145', 'Stealth,Insight', 'Lucky', 'Ferramentas de Ladrão'],
]) backgrounds[name] = { abilities: [...indices].map(Number), skills: skills.split(','), feat, tool };

export const toolChoices: Record<string, string[]> = {
  '@artisan': ['Suprimentos de Alquimista', 'Suprimentos de Calígrafo', 'Suprimentos de Cervejeiro', 'Suprimentos de Pintor', 'Ferramentas de Carpinteiro', 'Ferramentas de Cartógrafo', 'Ferramentas de Chapeleiro', 'Ferramentas de Coureiro', 'Ferramentas de Entalhador', 'Ferramentas de Ferreiro', 'Ferramentas de Funileiro', 'Ferramentas de Joalheiro', 'Ferramentas de Oleiro', 'Ferramentas de Pedreiro', 'Ferramentas de Sapateiro', 'Ferramentas de Tecelão', 'Ferramentas de Vidreiro', 'Utensílios de Cozinheiro'],
  '@game': ['Dados', 'Cartas', 'Dragonchess', 'Three-Dragon Ante'],
  '@instrument': ['Alaúde', 'Flauta', 'Flauta de Pã', 'Gaita de Foles', 'Lira', 'Tambor', 'Trompa', 'Viola', 'Xerém'],
};

export const classTraining: Record<string, { saves: number[]; count: number; skills: string; armor: string; weapons: string }> = {};
for (const [name, saves, count, skills, armor, weapons] of [
  ['Barbarian', '02', 2, 'Animal Handling,Athletics,Intimidation,Nature,Perception,Survival', 'LM+', 'SM'],
  ['Bard', '15', 3, '*', 'L', 'S'],
  ['Cleric', '45', 2, 'History,Insight,Medicine,Persuasion,Religion', 'LM+', 'S'],
  ['Druid', '34', 2, 'Arcana,Animal Handling,Insight,Medicine,Nature,Perception,Religion,Survival', 'LM+', 'S'],
  ['Fighter', '02', 2, 'Acrobatics,Animal Handling,Athletics,History,Insight,Intimidation,Perception,Persuasion,Survival', 'LMH+', 'SM'],
  ['Monk', '01', 2, 'Acrobatics,Athletics,History,Insight,Religion,Stealth', '', 'S e marciais corpo a corpo leves'],
  ['Paladin', '45', 2, 'Athletics,Insight,Intimidation,Medicine,Persuasion,Religion', 'LMH+', 'SM'],
  ['Ranger', '01', 3, 'Animal Handling,Athletics,Insight,Investigation,Nature,Perception,Stealth,Survival', 'LM+', 'SM'],
  ['Rogue', '13', 4, 'Acrobatics,Athletics,Deception,Insight,Intimidation,Investigation,Perception,Persuasion,Sleight of Hand,Stealth', 'L', 'S e marciais com Acuidade ou Leve'],
  ['Sorcerer', '25', 2, 'Arcana,Deception,Insight,Intimidation,Persuasion,Religion', '', 'S'],
  ['Warlock', '45', 2, 'Arcana,Deception,History,Intimidation,Investigation,Nature,Religion', 'L', 'S'],
  ['Wizard', '34', 2, 'Arcana,History,Insight,Investigation,Medicine,Nature,Religion', '', 'S'],
] as const) classTraining[name] = { saves: [...saves].map(Number), count, skills, armor, weapons };

export const armorCatalog: Record<string, { type: string; base: number; dex: number }> = {
  'Sem armadura': { type: '', base: 10, dex: Infinity },
  'Acolchoada': { type: 'L', base: 11, dex: Infinity }, 'Couro': { type: 'L', base: 11, dex: Infinity },
  'Couro batido': { type: 'L', base: 12, dex: Infinity }, 'Gibão de peles': { type: 'M', base: 12, dex: 2 },
  'Camisão de malha': { type: 'M', base: 13, dex: 2 }, 'Brunea': { type: 'M', base: 14, dex: 2 },
  'Peitoral': { type: 'M', base: 14, dex: 2 }, 'Meia armadura': { type: 'M', base: 15, dex: 2 },
  'Cota de anéis': { type: 'H', base: 14, dex: 0 }, 'Cota de malha': { type: 'H', base: 16, dex: 0 },
  'Cota de talas': { type: 'H', base: 17, dex: 0 }, 'Placas': { type: 'H', base: 18, dex: 0 },
};

const startingWeapons: Record<string, { dice: string; kind: string }> = {
  Adaga: { dice: '1d4', kind: 'SF' }, Clava: { dice: '1d4', kind: 'S' },
  Cajado: { dice: '1d6', kind: 'S' }, Lança: { dice: '1d6', kind: 'S' },
  Maça: { dice: '1d6', kind: 'S' }, Machadinha: { dice: '1d6', kind: 'S' },
  'Arco curto': { dice: '1d6', kind: 'SR' }, 'Besta leve': { dice: '1d8', kind: 'SR' },
  'Espada curta': { dice: '1d6', kind: 'MFL' }, Cimitarra: { dice: '1d6', kind: 'MFL' },
  Rapieira: { dice: '1d8', kind: 'MF' }, 'Espada longa': { dice: '1d8', kind: 'M' },
  'Machado de batalha': { dice: '1d8', kind: 'M' }, 'Martelo de guerra': { dice: '1d8', kind: 'M' },
  'Espada grande': { dice: '2d6', kind: 'M' }, 'Machado grande': { dice: '1d12', kind: 'M' },
  'Arco longo': { dice: '1d8', kind: 'MR' },
};
export const weaponNames = Object.keys(startingWeapons);
export function catalogWeapon(name: string, ability: number, englishClass: string) {
  if (!Object.hasOwn(startingWeapons, name)) return undefined;
  const { dice, kind } = startingWeapons[name];
  const proficient = kind.includes('S') || classTraining[englishClass]?.weapons === 'SM'
    || englishClass === 'Rogue' && (kind.includes('F') || kind.includes('L'))
    || englishClass === 'Monk' && kind.includes('L') && !kind.includes('R');
  return { name, dice, ability: kind.includes('R') || kind.includes('F') && ability === 1 ? 1 : 0, proficient };
}

export const modifier = (value: number) => Math.floor((value - 10) / 2);
export const secondWindUses = (level: number) => level >= 10 ? 4 : level >= 4 ? 3 : 2;
export function startingSpeed(species: string, englishClass: string, level: number, armor: string, shield: boolean): number {
  const base = ['goliath', 'golias', 'elfo da floresta', 'wood elf'].includes(species) ? 35 : 30;
  const type = armorCatalog[armor]?.type;
  if (englishClass === 'Barbarian' && level >= 5 && type !== 'H') return base + 10;
  if (englishClass === 'Monk' && level >= 2 && type === '' && !shield) return base + 10 + 5 * Math.floor((level - 2) / 4);
  return base;
}
export function initialHp(hitDie: number, level: number, constitution: number, dwarf: boolean, tough: boolean): number {
  return Math.max(1, hitDie + modifier(constitution)) + (level - 1) * Math.max(1, hitDie / 2 + 1 + modifier(constitution))
    + (Number(dwarf) + 2 * Number(tough)) * level;
}

export function armorClass(scores: number[], armorName: string, shield: boolean, englishClass: string, defense: boolean, subclass = ''): number {
  const armor = armorCatalog[armorName] ?? armorCatalog['Sem armadura'];
  const dexterity = modifier(scores[1]);
  const unarmored = !armor.type && englishClass === 'Barbarian' ? modifier(scores[2])
    : !armor.type && !shield && englishClass === 'Monk' ? modifier(scores[4])
    : !armor.type && subclass === 'Draconic Sorcery' || !armor.type && !shield && subclass === 'College of Dance' ? modifier(scores[5]) : 0;
  return armor.base + (armor.type === 'H' ? 0 : Math.min(armor.dex, dexterity)) + unarmored
    + (shield ? 2 : 0) + (defense && armor.type ? 1 : 0);
}

export const pointCosts = [0, 1, 2, 3, 4, 5, 7, 9];
export const pointBudget = 27;
export const scorePoolMatches = (scores: number[], pool: number[]) =>
  scores.length === pool.length && [...scores].sort((a, b) => a - b).join() === [...pool].sort((a, b) => a - b).join();
export const pointsSpent = (scores: number[]) => scores.reduce((sum, score) => sum + (pointCosts[score - 8] ?? 0), 0);
export interface AttributeRoll { dice: number[]; total: number }
export const increaseChoices = (name: string): { label: string; values: number[] }[] => {
  const allowed = backgrounds[name]?.abilities ?? [];
  const make = (indices: number[]) => abilityNames.map((_, index) => indices.filter(value => value === index).length);
  if (!allowed.length) return [];
  return [{ label: allowed.map(index => abilityNames[index] + ' +1').join(', '), values: make(allowed) },
    ...allowed.flatMap(first => allowed.filter(second => second !== first).map(second =>
      ({ label: abilityNames[first] + ' +2, ' + abilityNames[second] + ' +1', values: make([first, first, second]) })))];
};

export const speciesSkills = (name: string, all: string[]): string[] => ['elf', 'drow', 'elfo drow', 'wood elf', 'elfo da floresta'].includes(name)
  ? ['Insight', 'Perception', 'Survival'] : ['human', 'humano'].includes(name) ? all : [];

export function creationIssues(choice: CreationChoices, background: string, englishClass: string, level: number, all: string[], species: string, subclasses: string[], rolls: AttributeRoll[] = []): { field: string; message: string }[] {
  const issues: { field: string; message: string }[] = [];
  const add = (field: string, message: string) => issues.push({ field, message });
  const origin = backgrounds[background];
  const training = classTraining[englishClass];
  if (!training) add('className', 'Escolha uma classe do catálogo.');
  if (!species) add('species', 'Escolha uma espécie do catálogo.');
  if (!origin) add('background', 'Escolha um antecedente do catálogo.');
  if (choice?.method === 'manual' && rolls.length !== 6) add('attribute-roll', 'Role os atributos na ficha antes de distribuí-los.');
  else if (!choice || !['standard', 'point-buy', 'manual'].includes(choice.method)
    || !Array.isArray(choice.baseScores) || choice.baseScores.length !== 6
    || !choice.baseScores.every(value => Number.isInteger(value) && value >= 3 && value <= 18)) add('score0', 'Preencha os seis atributos base com valores de 3 a 18.');
  else if (choice.method === 'manual' && !scorePoolMatches(choice.baseScores, rolls.map(roll => roll.total))) add('score0', 'Distribua os seis totais rolados, usando cada resultado uma vez.');
  else if (choice.method === 'standard' && !scorePoolMatches(choice.baseScores, standardScores)) add('score0', 'Distribua cada valor do conjunto padrão uma vez.');
  else if (choice.method === 'point-buy' && (!choice.baseScores.every(value => value >= 8 && value <= 15)
    || pointsSpent(choice.baseScores) > pointBudget)) add('score0', 'Na compra de pontos, use valores de 8 a 15 e até 27 pontos.');
  if (!choice) return issues;
  if (origin && (!Array.isArray(choice.increases) || !increaseChoices(background).some(entry => entry.values.join() === choice.increases.join()))) add('increases', 'Escolha os aumentos de atributo do antecedente.');
  const valid = (selected: string[], allowed: string[], count: number) => Array.isArray(selected) && selected.length === count
    && new Set(selected).size === count && selected.every(value => allowed.includes(value));
  const chosenSkills = Array.isArray(choice.classSkills) ? choice.classSkills : [];
  const originSkills = origin?.skills ?? [];
  if (training) {
    const choices = (training.skills === '*' ? all : training.skills.split(',')).filter(value => !originSkills.includes(value));
    if (!valid(choice.classSkills, choices, training.count)) add('skill', `Escolha ${training.count} perícias distintas da classe.`);
  }
  const speciesOptions = speciesSkills(species, all).filter(value => !originSkills.includes(value) && !chosenSkills.includes(value));
  if (species && (speciesOptions.length ? !speciesOptions.includes(choice.speciesSkill) : !!choice.speciesSkill)) add('speciesSkill', 'Escolha uma perícia disponível da espécie.');
  const trained = [...originSkills, ...chosenSkills, choice.speciesSkill].filter(Boolean);
  if (training && !valid(choice.expertise, trained, expertiseCount(englishClass, level))) add('expertise', 'Escolha as perícias com Especialização.');
  if (!valid(choice.languages, commonLanguages, 2)) add('language', 'Escolha dois idiomas comuns diferentes.');
  const human = ['human', 'humano'].includes(species);
  if (human ? !originFeats.includes(choice.speciesFeat ?? '') || (choice.speciesFeat === origin?.feat && origin.feat !== 'Skilled')
    : !!choice.speciesFeat) add('speciesFeat', 'Escolha um talento de origem para o Humano.');
  const tools = origin && toolChoices[origin.tool];
  if (origin && (tools ? !tools.includes(choice.tool) : choice.tool !== origin.tool)) add('tool', 'Escolha a ferramenta do antecedente.');
  if (!Object.hasOwn(armorCatalog, choice.armor)) add('armor', 'Escolha uma armadura do catálogo.');
  if (styleAvailable(englishClass, level) ? !fightingStyles.includes(choice.fightingStyle) : !!choice.fightingStyle) add('style', 'Escolha um estilo de luta.');
  if (subclasses.length ? !subclasses.includes(choice.subclass) : !!choice.subclass) add('subclass', 'Escolha uma subclasse disponível.');
  return issues;
}

export function creationError(...args: Parameters<typeof creationIssues>): string {
  return creationIssues(...args)[0]?.message ?? '';
}
