// Contrato de rede entre host e clientes.
export const PROTOCOL_VERSION = 1;
export const DEFAULT_PORT = 30500;

export type Role = 'gm' | 'player';

export const Ownership = { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 } as const;
export type OwnershipLevel = 0 | 1 | 2 | 3;

export type DocumentType = 'actor' | 'item' | 'scene' | 'journal' | 'playlist';
export const DOCUMENT_TYPES: readonly DocumentType[] = ['actor', 'item', 'scene', 'journal', 'playlist'];

export interface VttDocument {
  id: string;
  type: DocumentType;
  name: string;
  any: Record<string, unknown>;
  secret: Record<string, unknown>;
  ownership: { default: OwnershipLevel; users: Record<string, OwnershipLevel> };
  createdAt: number;
  updatedAt: number;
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

export type ClientMessage =
  | { type: 'hello'; protocol: number; name: string; userKey: string; gmToken?: string }
  | { type: 'chat'; text: string }
  | { type: 'doc:upsert'; doc: VttDocument }
  | { type: 'doc:delete'; id: string };

export type ServerMessage =
  | { type: 'welcome'; userId: string; role: Role; world: WorldSnapshot }
  | { type: 'users'; users: UserInfo[] }
  | { type: 'chat'; from: string; text: string; at: number }
  | { type: 'doc:upsert'; doc: VttDocument }
  | { type: 'doc:delete'; id: string }
  | { type: 'error'; message: string };