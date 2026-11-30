// Contrato de rede entre host e clientes. Mudou algo aqui? Suba PROTOCOL_VERSION.
export const PROTOCOL_VERSION = 1;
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
