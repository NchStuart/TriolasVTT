// Contrato de rede entre host e clientes. Mudou algo aqui? Suba PROTOCOL_VERSION.
export const PROTOCOL_VERSION = 2;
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

export interface WorldSnapshot {
  name: string;
  documents: VttDocument[];
  users: UserInfo[];
}

export interface Scene { id: string; name: string; image: string }
export interface Sheet {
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
export interface Token {
  id: string;
  name: string;
  scene: string;
  owner: string;
  x: number;
  y: number;
  hidden: boolean;
  sheet?: Sheet;
}
export interface Table {
  level: number;
  defaultScene: string;
  scenes: Scene[];
  assignments: Record<string, string>;
  tokens: Token[];
  notes?: string;
}
export type TableAction =
  | { kind: 'level'; level: number }
  | { kind: 'notes'; text: string }
  | { kind: 'scene'; name: string; image: string }
  | { kind: 'transfer'; scene: string; users: string[]; x: number; y: number }
  | { kind: 'spawn'; scene: string; name: string; owner: string; hidden: boolean; x: number; y: number; creature?: 'goblin-minion' }
  | { kind: 'move'; id: string; x: number; y: number }
  | { kind: 'visibility'; id: string; hidden: boolean }
  | { kind: 'sheet'; id: string; sheet: Sheet }
  | { kind: 'remove'; id: string };

export type ClientMessage =
  | { type: 'hello'; protocol: number; name: string; userKey: string; gmToken?: string }
  | { type: 'chat'; text: string }
  | { type: 'table'; action: TableAction }
  | { type: 'roll'; formula: string; visibility: 'public' | 'private' | 'blind' }
  | { type: 'check:request'; name: string; dc: number; users: string[] }
  | { type: 'check:roll'; id: string; bonus: number; mode: 'normal' | 'advantage' | 'disadvantage' }
  | { type: 'ability:roll'; id: string; ability: number; proficiency: boolean; mode: 'normal' | 'advantage' | 'disadvantage' }
  | { type: 'attack:roll'; id: string; target: string; mode: 'normal' | 'advantage' | 'disadvantage' }
  | { type: 'doc:upsert'; doc: VttDocument }
  | { type: 'doc:delete'; id: string };

export type ServerMessage =
  | { type: 'welcome'; userId: string; role: Role; world: WorldSnapshot }
  | { type: 'users'; users: UserInfo[] }
  | { type: 'chat'; from: string; text: string; at: number }
  | { type: 'table'; table: Table }
  | { type: 'check'; id: string; name: string }
  | { type: 'check:done'; id: string }
  | { type: 'doc:upsert'; doc: VttDocument }
  | { type: 'doc:delete'; id: string }
  | { type: 'error'; message: string };
