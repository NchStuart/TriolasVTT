// === Tipos de abilities SKILLS proficiencies ===

export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
export type Ability = (typeof ABILITIES)[number];

export type Proficiency = 'none' | 'proficient' | 'expertise';