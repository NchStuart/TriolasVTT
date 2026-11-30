export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
export type Ability = (typeof ABILITIES)[number];

export const ABILITY_NAMES: Record<Ability, string> = {
  str: 'Força', dex: 'Destreza', con: 'Constituição', int: 'Inteligência', wis: 'Sabedoria', cha: 'Carisma',
};

export const SKILLS = {
  acrobatics: 'dex', animalHandling: 'wis', arcana: 'int', athletics: 'str', deception: 'cha', history: 'int',
  insight: 'wis', intimidation: 'cha', investigation: 'int', medicine: 'wis', nature: 'int', perception: 'wis',
  performance: 'cha', persuasion: 'cha', religion: 'int', sleightOfHand: 'dex', stealth: 'dex', survival: 'wis',
} as const satisfies Record<string, Ability>;
export type Skill = keyof typeof SKILLS;

export const SKILL_NAMES: Record<Skill, string> = {
  acrobatics: 'Acrobacia', animalHandling: 'Lidar com Animais', arcana: 'Arcanismo', athletics: 'Atletismo',
  deception: 'Enganação', history: 'História', insight: 'Intuição', intimidation: 'Intimidação',
  investigation: 'Investigação', medicine: 'Medicina', nature: 'Natureza', perception: 'Percepção',
  performance: 'Atuação', persuasion: 'Persuasão', religion: 'Religião', sleightOfHand: 'Prestidigitação',
  stealth: 'Furtividade', survival: 'Sobrevivência',
};

export const abilityMod = (score: number): number => Math.floor((score - 10) / 2);
export const proficiencyBonus = (level: number): number => Math.ceil(Math.min(Math.max(level, 1), 20) / 4) + 1;
