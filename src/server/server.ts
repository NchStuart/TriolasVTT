import { WebSocketServer, WebSocket } from 'ws';
import { randomBytes, randomInt } from 'crypto';
import {
  ClientMessage, OwnershipLevel, PROTOCOL_VERSION, Role, ServerMessage,
  UserInfo, VttDocument, WorldSnapshot,
} from '../shared/protocol';
import { redactFor } from '../shared/permissions';
import { describeDice, Rng, rollDice } from '../shared/rules/dice';
import { WorldStore } from './world';

interface Session { ws: WebSocket; userId: string | null; role: Role | null; name: string }

/** Dados do servidor: gerador criptográfico, só o host rola (ninguém consegue "escolher" o resultado). */
const serverRng: Rng = sides => randomInt(1, sides + 1);

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function sanitizeDoc(raw: any): VttDocument | null {
  if (!raw || typeof raw.id !== 'string' || typeof raw.type !== 'string' || typeof raw.name !== 'string') return null;
  const lvl = (v: unknown): OwnershipLevel => (v === 1 || v === 2 || v === 3 ? v : 0);
  const users: Record<string, OwnershipLevel> = {};
  if (isObj(raw.ownership?.users)) for (const [k, v] of Object.entries(raw.ownership.users)) users[k] = lvl(v);
  return {
    id: raw.id.slice(0, 64),
    type: raw.type.slice(0, 32),
    name: raw.name.slice(0, 200),
    data: isObj(raw.data) ? raw.data : {},
    secret: isObj(raw.secret) ? raw.secret : {},
    ownership: { default: lvl(raw.ownership?.default), users },
  };
}

export class GameServer {
  /** Quem apresentar este token no hello vira Mestre. Só o app do host o conhece. */
  readonly gmToken = randomBytes(16).toString('hex');
  private wss: WebSocketServer | null = null;
  private sessions = new Set<Session>();

  constructor(private store: WorldStore) {}

  start(port: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const wss = new WebSocketServer({ port, host: '0.0.0.0', maxPayload: 1_000_000 });
      wss.on('error', err => { if (!this.wss) reject(err); else console.error('[server]', err); });
      wss.on('listening', () => { this.wss = wss; resolve(); });
      wss.on('connection', ws => this.onConnection(ws));
    });
  }

  stop(): void {
    for (const s of this.sessions) s.ws.close(1001, 'Servidor encerrado');
    this.wss?.close();
    this.wss = null;
    this.store.flush();
  }

  // ---------- conexões ----------
  private onConnection(ws: WebSocket): void {
    const s: Session = { ws, userId: null, role: null, name: '' };
    this.sessions.add(s);
    const timeout = setTimeout(() => { if (!s.userId) ws.close(4001, 'hello timeout'); }, 5000);

    ws.on('message', raw => {
      let msg: ClientMessage;
      try { msg = JSON.parse(raw.toString()); } catch { return this.send(s, { type: 'error', message: 'Mensagem inválida' }); }
      if (!isObj(msg) || typeof msg.type !== 'string') return;
      this.onMessage(s, msg);
    });
    ws.on('close', () => {
      clearTimeout(timeout);
      this.sessions.delete(s);
      if (s.userId) this.broadcastUsers();
    });
    ws.on('error', () => ws.close());
  }

  private onMessage(s: Session, msg: ClientMessage): void {
    if (!s.userId) {
      if (msg.type === 'hello') this.onHello(s, msg);
      else s.ws.close(4002, 'hello esperado');
      return;
    }
    switch (msg.type) {
      case 'chat': {
        const text = String(msg.text ?? '').trim().slice(0, 2000);
        if (!text) break;
        const cmd = /^\/(?:r|roll)\s+(.+)$/i.exec(text);   // /r 2d6+3
        if (cmd) {
          try {
            const res = rollDice(cmd[1], serverRng);
            this.broadcast({ type: 'chat', from: s.name, text: `rolou ${res.formula}: ${describeDice(res)} = ${res.total}`, at: Date.now() });
          } catch (e) {
            this.send(s, { type: 'error', message: (e as Error).message });
          }
        } else {
          this.broadcast({ type: 'chat', from: s.name, text, at: Date.now() });
        }
        break;
      }
      case 'doc:upsert': {
        if (s.role !== 'gm') return this.deny(s);
        const doc = sanitizeDoc(msg.doc);
        if (!doc) return this.send(s, { type: 'error', message: 'Documento inválido' });
        this.store.data.documents[doc.id] = doc;
        this.store.save();
        this.broadcastDoc(doc);
        break;
      }
      case 'doc:delete': {
        if (s.role !== 'gm') return this.deny(s);
        delete this.store.data.documents[String(msg.id)];
        this.store.save();
        this.broadcast({ type: 'doc:delete', id: String(msg.id) });
        break;
      }
    }
  }

  private onHello(s: Session, msg: Extract<ClientMessage, { type: 'hello' }>): void {
    const fail = (message: string) => { this.send(s, { type: 'error', message }); s.ws.close(4003, message); };
    if (msg.protocol !== PROTOCOL_VERSION) return fail('Versão do app diferente da do mestre. Atualizem todos para a mesma versão.');
    const name = String(msg.name ?? '').trim().slice(0, 40);
    if (!name) return fail('Informe um nome.');

    const wantsGm = msg.gmToken !== undefined;
    if (wantsGm && msg.gmToken !== this.gmToken) return fail('Token de mestre inválido.');
    const role: Role = wantsGm ? 'gm' : 'player';
    const key = String(msg.userKey ?? '').slice(0, 64);
    if (!wantsGm && !key) return fail('Identificador ausente.');
    const userId = wantsGm ? 'gm' : 'p-' + key;

    for (const o of this.sessions) if (o !== s && o.userId === userId) return fail('Este usuário já está conectado.');

    s.userId = userId; s.role = role; s.name = name;
    this.store.data.users[userId] = { id: userId, name, role };
    this.store.save();
    this.send(s, { type: 'welcome', userId, role, world: this.snapshotFor(s) });
    this.broadcastUsers();
  }

  // ---------- envio ----------
  private snapshotFor(s: Session): WorldSnapshot {
    const documents = Object.values(this.store.data.documents)
      .map(d => redactFor(d, s.userId!, s.role!))
      .filter((d): d is VttDocument => d !== null);
    return { name: this.store.data.name, documents, users: this.users() };
  }

  private users(): UserInfo[] {
    const online = new Set([...this.sessions].map(s => s.userId));
    return Object.values(this.store.data.users).map(u => ({ ...u, online: online.has(u.id) }));
  }

  private broadcastUsers(): void { this.broadcast({ type: 'users', users: this.users() }); }

  private broadcastDoc(doc: VttDocument): void {
    for (const s of this.sessions) {
      if (!s.userId) continue;
      const visible = redactFor(doc, s.userId, s.role!);
      this.send(s, visible ? { type: 'doc:upsert', doc: visible } : { type: 'doc:delete', id: doc.id });
    }
  }

  private broadcast(msg: ServerMessage): void {
    for (const s of this.sessions) if (s.userId) this.send(s, msg);
  }

  private send(s: Session, msg: ServerMessage): void {
    if (s.ws.readyState === WebSocket.OPEN) s.ws.send(JSON.stringify(msg));
  }

  private deny(s: Session): void { this.send(s, { type: 'error', message: 'Apenas o mestre pode fazer isso.' }); }
}
