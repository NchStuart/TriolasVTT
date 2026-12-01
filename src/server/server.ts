import { WebSocketServer, WebSocket } from 'ws';
import { randomBytes, randomInt, randomUUID } from 'crypto';
import {
  ClientMessage, OwnershipLevel, PROTOCOL_VERSION, Role, ServerMessage,
  Table, TableAction, UserInfo, VttDocument, WorldSnapshot,
} from '../shared/protocol';
import { redactFor } from '../shared/permissions';
import { playerId, WorldStore } from './world';
import { goblinSheet } from './adventures';

interface Session { ws: WebSocket; userId: string | null; role: Role | null; name: string; images: Set<string> }

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const rollModes = ['normal', 'advantage', 'disadvantage'];
const damageFormula = /^(\d{0,2})d(\d{1,4})$/i;
const abilityModifier = (score: number) => Math.floor((score - 10) / 2);
const proficiencyBonus = (level: number) => 2 + Math.floor((level - 1) / 4);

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
  private checks = new Map<string, { name: string; dc: number; pending: Set<string> }>();

  constructor(private store: WorldStore) {}

  start(port: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const wss = new WebSocketServer({ port, host: '0.0.0.0', maxPayload: 8_000_000 });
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
    const s: Session = { ws, userId: null, role: null, name: '', images: new Set() };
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
      case 'table': this.updateTable(s, msg.action); break;
      case 'roll': this.roll(s, msg); break;
      case 'check:request': this.requestCheck(s, msg); break;
      case 'check:roll': this.rollCheck(s, msg); break;
      case 'ability:roll': this.rollAbility(s, msg); break;
      case 'attack:roll': this.rollAttack(s, msg); break;
      case 'chat': {
        const text = String(msg.text ?? '').trim().slice(0, 2000);
        if (text) this.broadcast({ type: 'chat', from: s.name, text, at: Date.now() });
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
    const userId = wantsGm ? 'gm' : playerId(key);

    for (const o of this.sessions) if (o !== s && o.userId === userId) return fail('Este usuário já está conectado.');

    s.userId = userId; s.role = role; s.name = name;
    this.store.data.users[userId] = { id: userId, name, role };
    this.store.save();
    this.send(s, { type: 'welcome', userId, role, world: this.snapshotFor(s) });
    this.sendTable(s);
    for (const [id, check] of this.checks) {
      if (check.pending.has(userId)) this.send(s, { type: 'check', id, name: check.name });
    }
    this.broadcastUsers();
  }

  private get table(): Table {
    return this.store.data.table ??= {
      level: 1, defaultScene: '', scenes: [], assignments: {}, tokens: [],
    };
  }

  private sendTable(s: Session): void {
    const table = this.table;
    const withImages = (scenes: Table['scenes']) => scenes.map(entry => {
      if (s.images.has(entry.id)) return { ...entry, image: '' };
      s.images.add(entry.id);
      return entry;
    });
    if (s.role === 'gm') return this.send(s, { type: 'table', table: { ...table, scenes: withImages(table.scenes) } });
    const scene = table.assignments[s.userId!] ?? table.defaultScene;
    this.send(s, { type: 'table', table: {
      level: table.level, defaultScene: scene, assignments: {},
      scenes: withImages(table.scenes.filter(entry => entry.id === scene)),
      tokens: table.tokens.filter(token => token.scene === scene && !token.hidden)
        .map(token => ({ ...token, sheet: token.owner === s.userId ? token.sheet : undefined })),
    } });
  }

  private updateTable(s: Session, action: TableAction): void {
    if (!isObj(action)) return;
    if (s.role !== 'gm' && action.kind !== 'move' && action.kind !== 'sheet') return this.deny(s);
    const table = this.table;
    const point = (x: unknown, y: unknown) => typeof x === 'number' && typeof y === 'number'
      && x >= 0 && x <= 1 && y >= 0 && y <= 1;
    const sceneExists = (id: string) => table.scenes.some(scene => scene.id === id);
    switch (action.kind) {
      case 'level':
        if (!Number.isInteger(action.level) || action.level < 1 || action.level > 20) return;
        table.level = action.level;
        break;
      case 'notes':
        if (typeof action.text !== 'string') return;
        table.notes = action.text.slice(0, 20_000);
        break;
      case 'scene': {
        if (typeof action.name !== 'string' || !action.name.trim() || typeof action.image !== 'string'
          || action.image.length > 7_500_000
          || !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(action.image)) return;
        const id = randomUUID();
        table.scenes.push({ id, name: action.name.trim().slice(0, 100), image: action.image });
        table.defaultScene ||= id;
        break;
      }
      case 'transfer': {
        if (!sceneExists(action.scene) || !point(action.x, action.y) || !Array.isArray(action.users)) return;
        const everyone = action.users.includes('*');
        const targets = this.playerIds(action.users);
        if (everyone) {
          table.defaultScene = action.scene;
          table.assignments = {};
        } else {
          for (const user of targets) table.assignments[user] = action.scene;
        }
        for (const token of table.tokens) {
          if (token.owner && (everyone || targets.has(token.owner))) {
            Object.assign(token, { scene: action.scene, x: action.x, y: action.y });
          }
        }
        break;
      }
      case 'spawn':
        if (!sceneExists(action.scene) || !point(action.x, action.y)
          || typeof action.name !== 'string' || !action.name.trim()
          || (action.owner !== '' && this.store.data.users[action.owner]?.role !== 'player')) return;
        table.tokens.push({
          id: randomUUID(), scene: action.scene, name: action.name.trim().slice(0, 80),
          owner: action.owner, hidden: action.hidden === true, x: action.x, y: action.y,
          sheet: action.creature === 'goblin-minion' ? goblinSheet() : undefined,
        });
        break;
      case 'move':
      case 'sheet':
      case 'visibility':
      case 'remove': {
        const token = table.tokens.find(entry => entry.id === action.id);
        if (!token) return;
        if (!this.canControl(s, token)) return this.deny(s);
        if (action.kind === 'remove') table.tokens = table.tokens.filter(entry => entry !== token);
        else if (action.kind === 'visibility') token.hidden = action.hidden === true;
        else if (action.kind === 'sheet') {
          const sheet = action.sheet;
          const between = (value: unknown, min: number, max: number): value is number =>
            typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
          if (!isObj(sheet) || !between(sheet.level, 1, 20) || !between(sheet.maxHp, 1, 9999)
            || !between(sheet.hp, 0, sheet.maxHp) || !between(sheet.armor, 0, 99)
            || !between(sheet.speed, 0, 999) || !Array.isArray(sheet.scores) || sheet.scores.length !== 6
            || !sheet.scores.every(score => between(score, 1, 30))
            || typeof sheet.className !== 'string' || typeof sheet.species !== 'string'
            || typeof sheet.background !== 'string' || typeof sheet.notes !== 'string') return;
          const { level, hp, maxHp, armor, speed, scores, className, species, background, notes } = sheet;
          const weapon = sheet.weapon;
          if (weapon !== undefined && (!isObj(weapon) || typeof weapon.name !== 'string' || !weapon.name.trim()
            || !between(weapon.ability, 0, 5) || typeof weapon.dice !== 'string' || !this.damageDice(weapon.dice))) return;
          token.sheet = { level, hp, maxHp, armor, speed, scores, className: className.slice(0, 80),
            species: species.slice(0, 80), background: background.slice(0, 80), notes: notes.slice(0, 5000),
            weapon: weapon && { name: weapon.name.trim().slice(0, 80), ability: weapon.ability,
              dice: weapon.dice.trim(), proficient: weapon.proficient === true } };
        }
        else {
          if (!point(action.x, action.y)) return;
          Object.assign(token, { x: action.x, y: action.y });
        }
        break;
      }
      default: return;
    }
    this.store.save();
    for (const session of this.sessions) if (session.userId) this.sendTable(session);
  }

  private roll(s: Session, msg: Extract<ClientMessage, { type: 'roll' }>): void {
    const match = typeof msg.formula === 'string' && msg.formula.trim().match(/^(\d{0,2})d(\d{1,4})\s*([+-]\s*\d{1,4})?$/i);
    if (!match || !['public', 'private', 'blind'].includes(msg.visibility)) {
      return this.send(s, { type: 'error', message: 'Use uma fórmula como d20 ou 2d6+3.' });
    }
    const count = Number(match[1] || 1);
    const sides = Number(match[2]);
    if (count < 1 || sides < 2) return this.send(s, { type: 'error', message: 'Quantidade de dados ou faces inválida.' });
    const modifier = Number(match[3]?.replace(/\s/g, '') ?? 0);
    const dice = Array.from({ length: count }, () => randomInt(1, sides + 1));
    const total = dice.reduce((sum, die) => sum + die, modifier);
    const formula = `${count}d${sides}${modifier > 0 ? '+' : ''}${modifier || ''}`;
    const result: ServerMessage = {
      type: 'chat', from: s.name, at: Date.now(),
      text: `${formula} [${dice.join(', ')}] = ${total}${msg.visibility === 'public' ? '' : ' (restrita)'}`,
    };
    for (const session of this.sessions) {
      if (session.userId && (msg.visibility === 'public' || session.role === 'gm'
        || (msg.visibility === 'private' && session === s))) this.send(session, result);
    }
    if (msg.visibility === 'blind' && s.role === 'player') {
      this.send(s, { type: 'chat', from: 'Mesa', at: Date.now(), text: 'Rolagem enviada ao mestre.' });
    }
  }

  private playerIds(users: string[]): Set<string> {
    const ids = users.includes('*') ? Object.keys(this.store.data.users) : users;
    return new Set(ids.filter(id => typeof id === 'string' && this.store.data.users[id]?.role === 'player'));
  }

  private requestCheck(s: Session, msg: Extract<ClientMessage, { type: 'check:request' }>): void {
    if (s.role !== 'gm') return this.deny(s);
    if (typeof msg.name !== 'string' || !msg.name.trim() || !Number.isInteger(msg.dc)
      || msg.dc < 1 || msg.dc > 99 || !Array.isArray(msg.users)) return;
    const targets = this.playerIds(msg.users);
    const active = [...this.sessions].filter(session => session.userId && targets.has(session.userId));
    if (!active.length || this.checks.size >= 50) {
      return this.send(s, { type: 'error', message: 'Selecione jogadores conectados e conclua testes pendentes.' });
    }
    const id = randomUUID();
    const name = msg.name.trim().slice(0, 100);
    this.checks.set(id, { name, dc: msg.dc, pending: new Set(active.map(session => session.userId!)) });
    for (const session of active) this.send(session, { type: 'check', id, name });
    this.send(s, { type: 'chat', from: 'Mesa', at: Date.now(), text: `${name} (CD ${msg.dc}) solicitado para ${active.map(p => p.name).join(', ')}.` });
  }

  private rollCheck(s: Session, msg: Extract<ClientMessage, { type: 'check:roll' }>): void {
    const check = this.checks.get(msg.id);
    if (!check?.pending.has(s.userId!) || !Number.isInteger(msg.bonus) || Math.abs(msg.bonus) > 99
      || !rollModes.includes(msg.mode)) return;
    const { dice, die } = this.d20(msg.mode);
    const total = die + msg.bonus;
    check.pending.delete(s.userId!);
    if (!check.pending.size) this.checks.delete(msg.id);
    this.send(s, { type: 'check:done', id: msg.id });
    this.broadcast({
      type: 'chat', from: s.name, at: Date.now(),
      text: `${check.name}: [${dice.join(', ')}] → ${die} (${msg.bonus >= 0 ? '+' : ''}${msg.bonus}) = ${total} — ${total >= check.dc ? 'passou' : 'falhou'}.`,
    });
  }

  private canControl(s: Session, token: Table['tokens'][number]): boolean {
    return s.role === 'gm' || (token.owner === s.userId && !token.hidden
      && token.scene === (this.table.assignments[s.userId!] ?? this.table.defaultScene));
  }

  private d20(mode: string): { dice: number[]; die: number } {
    const first = randomInt(1, 21);
    const dice = mode === 'normal' ? [first] : [first, randomInt(1, 21)];
    return { dice, die: mode === 'disadvantage' ? Math.min(...dice) : Math.max(...dice) };
  }

  private rollAbility(s: Session, msg: Extract<ClientMessage, { type: 'ability:roll' }>): void {
    const token = this.table.tokens.find(entry => entry.id === msg.id);
    if (!token?.sheet || !this.canControl(s, token)) return this.deny(s);
    if (!Number.isInteger(msg.ability) || msg.ability < 0 || msg.ability >= 6
      || !rollModes.includes(msg.mode)) return;
    const { dice, die } = this.d20(msg.mode);
    const names = ['Força', 'Destreza', 'Constituição', 'Inteligência', 'Sabedoria', 'Carisma'];
    const proficiency = msg.proficiency === true ? proficiencyBonus(token.sheet.level) : 0;
    const modifier = abilityModifier(token.sheet.scores[msg.ability]) + proficiency;
    const result = { type: 'chat' as const, from: token.name, at: Date.now(),
      text: `${names[msg.ability]}: [${dice.join(', ')}] → ${die} (${modifier >= 0 ? '+' : ''}${modifier}) = ${die + modifier}.` };
    if (token.hidden) this.send(s, result);
    else this.broadcast(result);
  }

  private damageDice(formula: string): { count: number; sides: number } | undefined {
    const match = formula.trim().match(damageFormula);
    if (!match) return;
    const count = Number(match[1] || 1);
    const sides = Number(match[2]);
    if (count > 0 && sides >= 2) return { count, sides };
  }

  private rollAttack(s: Session, msg: Extract<ClientMessage, { type: 'attack:roll' }>): void {
    const token = this.table.tokens.find(entry => entry.id === msg.id);
    if (!token?.sheet?.weapon || !this.canControl(s, token)) return this.deny(s);
    if (!rollModes.includes(msg.mode)) return;
    const target = this.table.tokens.find(entry => entry.id === msg.target && entry.scene === token.scene);
    if (msg.target && (!target || (target.hidden && s.role !== 'gm'))) return this.deny(s);
    const { weapon, scores, level } = token.sheet;
    const damage = this.damageDice(weapon.dice);
    if (!damage) return;
    const { dice, die } = this.d20(msg.mode);
    const modifier = abilityModifier(scores[weapon.ability]);
    const total = die + modifier + (weapon.proficient ? proficiencyBonus(level) : 0);
    const critical = die === 20;
    const hit = critical ? 'acerto crítico' : die === 1 ? 'erro' : target?.sheet
      ? (total >= target.sheet.armor ? 'acerto' : 'erro') : 'aguardando decisão do mestre';
    const damageRoll = Array.from({ length: damage.count * (critical ? 2 : 1) }, () => randomInt(1, damage.sides + 1));
    const damageTotal = Math.max(0, damageRoll.reduce((sum, value) => sum + value, modifier));
    const result: ServerMessage = { type: 'chat', from: token.name, at: Date.now(),
      text: `${weapon.name}${target ? ' → ' + target.name : ''}: ataque [${dice.join(', ')}] = ${total} (${hit}). Dano [${damageRoll.join(', ')}] = ${damageTotal}.` };
    if (token.hidden || target?.hidden) this.send(s, result);
    else this.broadcast(result);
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
