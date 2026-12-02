// Contrato de rede entre host e clientes. Mudou algo aqui? Suba PROTOCOL_VERSION.
export const PROTOCOL_VERSION = 9;
export const DEFAULT_PORT = 30500;

export type Role = 'gm' | 'player';

export const Ownership = { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 } as const;
export type OwnershipLevel = 0 | 1 | 2 | 3;

/** Unidade básica de dado do mundo (ator, item, cena, diário...). */
export interface VttDocument {
  id: string;
  type: string;
  name: string;
  /** Dados visíveis para quem tem permissão de ver o documento. */
  data: Record<string, unknown>;
  /** Dados exclusivos do mestre. NUNCA são enviados a jogadores. */
  secret: Record<string, unknown>;
  ownership: { default: OwnershipLevel; users: Record<string, OwnershipLevel> };
}

export interface UserInfo {
  id: string;
  name: string;
  role: Role;
  online: boolean;
}

export interface ChatMessage { type: 'chat'; from: string; text: string; at: number }
export interface CampaignInfo { id: string; name: string; saved: boolean; preset: boolean }

export interface WorldSnapshot {
  name: string;
  documents: VttDocument[];
  users: UserInfo[];
}

export interface Scene {
  id: string;
  name: string;
  image: string;
  feet?: number;
  calibration?: { widthFeet: number; heightFeet: number };
  dark?: boolean;
  turn?: { actor: string | null; inProgress: boolean; version?: string };
  initiative?: Record<string, number>;
}
export interface Sheet {
  inventory?: import('./inventory').ItemStack[];
  equippedArmor?: string;
  size?: import('./inventory').CreatureSize;
  characterName?: string;
  alignment?: string;
  languages?: string;
  skills?: string;
  creation?: import('./creation').CreationChoices;
  progression?: import('./progression').Progression;
  talents?: string;
  magic?: string[];
  spellbook?: string[];
  details?: SheetDetails;
  level: number;
  className: string;
  species: string;
  background: string;
  scores: number[];
  hp: number;
  maxHp: number;
  armor: number;
  speed: number;
  notes: string;
  weapon?: { name: string; ability: number; dice: string; proficient: boolean };
}
export interface SheetDetails {
  notes: Record<string, string>;
  counters: Record<string, number>;
  inspiration: boolean;
  shield: boolean;
  slots: { total: number; spent: number }[];
}
export interface Monster {
  id: string;
  name: string;
  kind: string;
  armor: number;
  initiative: number;
  hp: number;
  hitDice: string;
  speed: number;
  speedText: string;
  scores: number[];
  saves: Record<string, number>;
  senses: string;
  cr: string;
  xp?: number;
  lairXp?: number;
  legendaryUses?: { normal: number; lair?: number };
  stats: string;
  actions: { section: string; name: string; description: string }[];
}
export interface Token {
  lastSpellSlotTurn?: string;
  handling?: { item: string; action: 'push' | 'drag' | 'lift' };
  effectiveSpeed?: number;
  id: string;
  name: string;
  scene: string;
  owner: string;
  x: number;
  y: number;
  hidden: boolean;
  vision?: number;
  darkvisionFeet?: number;
  effectiveDarkvisionFeet?: number;
  visibleRange?: number;
  visibleRangeY?: number;
  movementSpent?: number;
  attackRange?: number;
  sheet?: Sheet;
  monsterId?: string;
  monster?: Monster;
  needsSheet?: boolean;
  attributeRolls?: import('./creation').AttributeRoll[];
  defeated?: boolean;
}
export interface Table {
  enforceWeight?: boolean;
  starterPackEnabled?: boolean;
  groundItems?: import('./inventory').GroundItem[];
  inventoryRequests?: import('./inventory').InventoryRequest[];
  level: number;
  defaultScene: string;
  scenes: Scene[];
  assignments: Record<string, string>;
  tokens: Token[];
  archivedCharacters?: Token[];
  notes?: string;
  perception?: Record<string, { visible: string[]; nearby: string[] }>;
}
export type TableAction =
  | { kind: 'level'; level: number }
  | { kind: 'notes'; text: string }
  | { kind: 'scene'; name: string; image: string }
  | { kind: 'scene:delete'; id: string }
  | { kind: 'scene:vision'; id: string; feet: number; dark: boolean }
  | { kind: 'scene:calibrate'; id: string; start: { x: number; y: number }; end: { x: number; y: number }; feet: number; aspect: number }
  | { kind: 'scene:resetScale'; id: string }
  | { kind: 'turn:start'; scene: string; id: string }
  | { kind: 'turn:advance'; scene: string; id: string; version: string }
  | { kind: 'turn:initiative'; scene: string; id: string; score: number | null }
  | { kind: 'turn:rollInitiative'; scene: string; id: string; mode: 'normal' | 'advantage' | 'disadvantage'; group?: boolean }
  | { kind: 'turn:exit'; scene: string }
  | { kind: 'transfer'; scene: string; users: string[]; x: number; y: number }
  | { kind: 'spawn'; scene: string; name: string; owner: string; hidden: boolean; x: number; y: number; creature?: string }
  | { kind: 'move'; id: string; x: number; y: number }
  | { kind: 'visibility'; id: string; hidden: boolean }
  | { kind: 'perception'; id: string; vision: number | null; attackRange: number; darkvisionFeet?: number | null }
  | { kind: 'sheet'; id: string; sheet: Sheet }
  | { kind: 'remove'; id: string };

export type ClientMessage =
  | { type: 'inventory:mode'; enforced: boolean; starterPack?: boolean }
  | { type: 'inventory:edit'; id: string; item: import('./inventory').ItemSpec; quantity: number }
  | { type: 'inventory:place'; scene: string; x: number; y: number; item: import('./inventory').ItemSpec; quantity: number }
  | { type: 'inventory:remove'; id: string }
  | ({ type: 'inventory:request' } & Omit<import('./inventory').InventoryRequest, 'id'>)
  | { type: 'inventory:decide'; id: string; approved: boolean }
  | { type: 'hello'; protocol: number; name: string; userKey: string; gmToken?: string; recoveryCode?: string }
  | { type: 'recovery:issue'; userId: string }
  | { type: 'attributes:roll' | 'attributes:reset'; id: string }
  | { type: 'xp:adjust'; id: string; amount: number; reason: string; confirmLoss?: boolean }
  | { type: 'xp:defeat'; id: string; recipients: string[]; lair?: boolean }
  | { type: 'level:approve'; id: string }
  | { type: 'level:commit'; id: string; level: number; choices: import('./progression').LevelChoices }
  | { type: 'feature:declare'; id: string; feature: string; target?: string }
  | { type: 'character:select'; id: string }
  | { type: 'character:request' }
  | { type: 'character:decide'; userId: string; approved: boolean }
  | { type: 'chat'; text: string }
  | { type: 'chat:clear' }
  | { type: 'table'; action: TableAction }
  | { type: 'roll'; formula: string; visibility: 'public' | 'private' | 'blind' }
  | { type: 'check:request'; name: string; dc: number; users: string[]; skill?: string; save?: number }
  | { type: 'check:roll'; id: string; bonus: number; mode: 'normal' | 'advantage' | 'disadvantage' }
  | { type: 'ability:roll'; id: string; ability: number; proficiency: boolean; mode: 'normal' | 'advantage' | 'disadvantage' }
  | { type: 'attack:roll'; id: string; target: string; mode: 'normal' | 'advantage' | 'disadvantage' }
  | { type: 'power:use'; id: string; power: string; cast?: import('./progression').SpellCast }
  | { type: 'magic:rest'; id: string; rest: 'short' | 'long'; recovery?: number[] }
  | { type: 'magic:cunning'; id: string }
  | { type: 'skill:roll'; id: string; skill: string }
  | { type: 'monster:roll'; id: string; action: number; target: string }
  | { type: 'doc:upsert'; doc: VttDocument }
  | { type: 'doc:delete'; id: string };

export type ServerMessage =
  | { type: 'welcome'; userId: string; role: Role; world: WorldSnapshot; chatHistory?: ChatMessage[] }
  | { type: 'recovery:code'; name: string; code: string; expiresAt: number }
  | { type: 'character:list'; characters: { id: string; name: string; needsSheet: boolean }[]; pending: boolean; notice?: string }
  | { type: 'character:selected' }
  | { type: 'sheet:saved'; id: string }
  | { type: 'character:requests'; requests: { id: string; name: string }[] }
  | { type: 'users'; users: UserInfo[] }
  | ChatMessage
  | { type: 'chat:clear' }
  | { type: 'table'; table: Table }
  | { type: 'powers'; powers: Power[]; skills: string[]; skillDetails?: Record<string, string>; skillAliases?: Record<string, string>; skillLabels?: Record<string, string>; reference: RulesReference }
  | { type: 'monsters'; monsters: Pick<Monster, 'id' | 'name' | 'cr' | 'armor' | 'hp'>[] }
  | { type: 'check'; id: string; name: string; bonus?: number }
  | { type: 'check:done'; id: string }
  | { type: 'doc:upsert'; doc: VttDocument }
  | { type: 'doc:delete'; id: string }
  | { type: 'error'; message: string };

export interface Power {
  id: string;
  name: string;
  classes: string[];
  species?: string;
  minLevel: number;
  spell?: boolean;
  ritual?: boolean;
  circle?: number;
  english?: string;
  levels?: Record<string, number>;
  dice?: string[];
  attack?: boolean;
  save?: boolean;
  summary?: string;
  localizedName?: string;
  requirements: string;
  description: string;
}

export interface RuleFeature {
  name: string;
  description: string;
  dice: string[];
  level?: number;
  subclass?: string;
  summary?: string;
}
export interface RulesReference {
  classes: { name: string; english: string; hitDie?: number; rows: { level: number; bonus: number; features: string; slots: number[]; resources?: string;
    pactSlots?: number; pactCircle?: number }[]; abilities: RuleFeature[] }[];
  species: (RuleFeature & { english: string })[];
}
