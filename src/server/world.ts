import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';
import { ChatMessage, Role, Table, Token, VttDocument } from '../shared/protocol';

export interface StoredUser { id: string; name: string; role: Role; deviceId?: string }

export const playerId = (key: string) => 'player-' + createHash('sha256').update(key).digest('hex');

export interface WorldData {
  version: 1;
  name: string;
  createdAt: number;
  users: Record<string, StoredUser>;
  documents: Record<string, VttDocument>;
  table?: Table;
  archivedCharacters?: Token[];
  characterRequests?: string[];
  chat?: { message: ChatMessage; recipients?: string[] }[];
  checks?: Record<string, { name: string; dc: number; pending: string[]; skill?: string; save?: number }>;
}

/** Persistência do mundo em um único arquivo JSON (escrita atômica). */
export class WorldStore {
  data: WorldData;
  onSaveError?: (error: unknown) => void;
  private timer: NodeJS.Timeout | null = null;

  constructor(private file: string, name: string) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    this.data = fs.existsSync(file)
      ? JSON.parse(fs.readFileSync(file, 'utf8'))
      : { version: 1, name, createdAt: Date.now(), users: {}, documents: {} };
    for (const [old, user] of Object.entries(this.data.users)) {
      if (!old.startsWith('p-') || user.role !== 'player') continue;
      const id = playerId(old.slice(2));
      this.data.users[id] = { ...user, id };
      delete this.data.users[old];
      for (const doc of Object.values(this.data.documents)) {
        if (!Object.hasOwn(doc.ownership.users, old)) continue;
        doc.ownership.users[id] = doc.ownership.users[old];
        delete doc.ownership.users[old];
      }
    }
  }

  /** Agenda uma gravação (agrupa várias mudanças seguidas). */
  save(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      try { this.flush(); }
      catch (error) { this.onSaveError?.(error); }
    }, 500);
  }

  flush(): void {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data), { flush: true });
    fs.renameSync(tmp, this.file);
  }
}
