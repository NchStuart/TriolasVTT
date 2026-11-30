import * as fs from 'fs';
import * as path from 'path';
import { Role, VttDocument } from '../shared/protocol';

export interface StoredUser { id: string; name: string; role: Role }

export interface WorldData {
  version: 1;
  name: string;
  createdAt: number;
  users: Record<string, StoredUser>;
  documents: Record<string, VttDocument>;
}

/** Persistência do mundo em um único arquivo JSON (escrita atômica). */
export class WorldStore {
  data: WorldData;
  private timer: NodeJS.Timeout | null = null;

  constructor(private file: string, name: string) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    this.data = fs.existsSync(file)
      ? JSON.parse(fs.readFileSync(file, 'utf8'))
      : { version: 1, name, createdAt: Date.now(), users: {}, documents: {} };
  }

  /** Agenda uma gravação (agrupa várias mudanças seguidas). */
  save(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => this.flush(), 500);
  }

  flush(): void {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    fs.renameSync(tmp, this.file);
  }
}
