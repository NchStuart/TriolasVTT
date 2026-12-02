import { WebSocketServer, WebSocket } from 'ws';
import { randomBytes, randomInt, randomUUID } from 'crypto';
import {
  ChatMessage, ClientMessage, OwnershipLevel, PROTOCOL_VERSION, Role, ServerMessage,
  Table, TableAction, Token, UserInfo, VttDocument, WorldSnapshot,
} from '../shared/protocol';
import { redactFor } from '../shared/permissions';
import { playerId, WorldStore } from './world';
import { getMonster, monsterForDisplay, monsterIndex, monsterSheet, monsterXp } from './monsters';
import { canPrepare, powers, reference, ruleName, skillDetails, skills, usePower, speciesDarkvision } from './rules';
import { abilityNames, alignments, armorCatalog, armorClass, backgrounds, catalogWeapon, classTraining, creationError, fightingStyles, initialHp, originFeats, secondWindUses, startingSpeed } from '../shared/creation';
import { additionalStyleAtStart, arcaneSubclass, availableCasts, classSubclasses, epicFeats, grantedSubclassSpell, initiativeBonus, isArcanum, isMatchingCast, levelRequirements, progressionExpertise, sheetXp, spellLimits, spellSlots, startingAdvancement, xpLevel, xpThresholds } from '../shared/progression';
import type { ClassEntry, LevelChoices, LevelStep } from '../shared/progression';
import { carriedGrams, carriedStacks, coinStack, creatureSizes, groundInteractionFeet, inventoryActions, isCoin, itemWeights, loadLimits, loadSpeed, starterItems, startingSizes } from '../shared/inventory';
import type { GroundItem, InventoryRequest, ItemSpec, ItemStack } from '../shared/inventory';

interface Session { ws: WebSocket; userId: string | null; role: Role | null; name: string; images: Set<string>; choosingCharacter?: boolean }

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const rollModes = ['normal', 'advantage', 'disadvantage'];
const magicCounters = ['slotRecovery', 'magicalCunning', 'arcanum6', 'arcanum7', 'arcanum8', 'arcanum9'];
const damageFormula = /^(\d{0,2})d(\d{1,4})$/i;
const abilityModifier = (score: number) => Math.floor((score - 10) / 2);
const nameKey = (value: string) => value.normalize('NFKD').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ').toLowerCase();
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
  private recoveryCodes = new Map<string, { code: string; expiresAt: number }>();
  constructor(private store: WorldStore) {
    store.onSaveError = error => {
      console.error('Falha ao salvar campanha:', error);
      for (const session of this.sessions) if (session.role === 'gm') {
        this.send(session, { type: 'error', message: 'Não foi possível salvar a campanha. Confira o espaço no disco e as permissões.' });
      }
    };
  }

  private get checks() { return this.store.data.checks ??= {}; }

  start(port: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const wss = new WebSocketServer({ port, host: '0.0.0.0', maxPayload: 8_000_000 });
      wss.on('error', err => { if (!this.wss) reject(err); else console.error('[server]', err); });
      wss.on('listening', () => { this.wss = wss; resolve(); });
      wss.on('connection', ws => this.onConnection(ws));
    });
  }

  stop(): void {
    this.store.flush();
    for (const s of this.sessions) s.ws.close(1001, 'Servidor encerrado');
    this.wss?.close();
    this.wss = null;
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
    if (msg.type === 'character:select') return this.selectCharacter(s, msg.id);
    if (msg.type === 'character:request') return this.requestCharacter(s);
    if (msg.type === 'character:decide') return this.decideCharacter(s, msg.userId, msg.approved);
    if (s.choosingCharacter) return this.send(s, { type: 'error', message: 'Escolha um personagem para continuar.' });
    switch (msg.type) {
      case 'inventory:mode':
        if (s.role !== 'gm') return this.deny(s);
        if (typeof msg.enforced !== 'boolean') return;
        this.table.enforceWeight = msg.enforced;
        if (typeof msg.starterPack === 'boolean') this.table.starterPackEnabled = msg.starterPack;
        this.syncProgression();
        break;
      case 'inventory:edit': case 'inventory:place': case 'inventory:remove': this.editInventory(s, msg); break;
      case 'inventory:request': this.requestInventory(s, msg); break;
      case 'inventory:decide': this.decideInventory(s, msg.id, msg.approved); break;
      case 'attributes:roll': this.rollAttributes(s, msg.id); break;
      case 'attributes:reset': this.rollAttributes(s, msg.id, true); break;
      case 'xp:adjust': this.adjustXp(s, msg); break;
      case 'xp:defeat': this.awardDefeat(s, msg); break;
      case 'level:approve': this.approveLevel(s, msg.id); break;
      case 'level:commit': this.commitLevel(s, msg.id, msg.level, msg.choices); break;
      case 'feature:declare': this.declareFeature(s, msg.id, msg.feature, msg.target); break;
      case 'recovery:issue': this.issueRecoveryCode(s, msg.userId); break;
      case 'table': this.updateTable(s, msg.action); break;
      case 'roll': this.roll(s, msg); break;
      case 'check:request': this.requestCheck(s, msg); break;
      case 'check:roll': this.rollCheck(s, msg); break;
      case 'ability:roll': this.rollAbility(s, msg); break;
      case 'attack:roll': this.rollAttack(s, msg); break;
      case 'power:use': this.rollPower(s, msg); break;
      case 'magic:rest': this.restMagic(s, msg); break;
      case 'magic:cunning': this.magicalCunning(s, msg.id); break;
      case 'skill:roll': this.rollSkill(s, msg); break;
      case 'monster:roll': this.rollMonster(s, msg); break;
      case 'chat:clear':
        if (s.role !== 'gm') return this.deny(s);
        this.store.data.chat = [];
        this.store.save();
        this.broadcast({ type: 'chat:clear' });
        break;
      case 'chat': {
        const text = String(msg.text ?? '').trim().slice(0, 2000);
        if (text) this.postChat({ type: 'chat', from: s.name, text, at: Date.now() });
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

  private issueRecoveryCode(s: Session, userId: string): void {
    if (s.role !== 'gm') return this.deny(s);
    const user = this.store.data.users[userId];
    if (user?.role !== 'player' || [...this.sessions].some(session => session.userId === userId)) {
      return this.send(s, { type: 'error', message: 'Selecione um jogador desconectado para recuperar o acesso.' });
    }
    const code = randomBytes(8).toString('hex').toUpperCase().match(/.{4}/g)!.join('-');
    const expiresAt = Date.now() + 10 * 60_000;
    this.recoveryCodes.set(userId, { code, expiresAt });
    this.send(s, { type: 'recovery:code', name: user.name, code, expiresAt });
  }

  private onHello(s: Session, msg: Extract<ClientMessage, { type: 'hello' }>): void {
    const fail = (message: string) => { this.send(s, { type: 'error', message }); s.ws.close(4003, 'Entrada recusada'); };
    if (msg.protocol !== PROTOCOL_VERSION) return fail('Versão do app diferente da do mestre. Atualizem todos para a mesma versão.');
    let name = String(msg.name ?? '').trim().slice(0, 40);
    if (!name) return fail('Informe um nome.');

    const wantsGm = msg.gmToken !== undefined;
    if (wantsGm && msg.gmToken !== this.gmToken) return fail('Token de mestre inválido.');
    const role: Role = wantsGm ? 'gm' : 'player';
    const key = String(msg.userKey ?? '').slice(0, 64);
    if (!wantsGm && !key) return fail('Identificador ausente.');
    const deviceId = playerId(key);
    const stored = this.store.data.users;
    const players = Object.values(stored).filter(user => user.role === 'player');
    const linked = players.find(user => (user.deviceId ?? user.id) === deviceId);
    const requestedCode = String(msg.recoveryCode ?? '').replace(/[\s-]/g, '').toUpperCase();
    let recoveredId: string | undefined;
    if (!wantsGm && requestedCode) {
      const recovering = players.find(user => nameKey(user.name) === nameKey(name));
      const grant = recovering && this.recoveryCodes.get(recovering.id);
      if (!recovering || !grant || grant.expiresAt <= Date.now() || grant.code.replace(/-/g, '') !== requestedCode) {
        return fail('Código de recuperação inválido ou expirado para esse jogador.');
      }
      if (linked && linked.id !== recovering.id) return fail('Este dispositivo já tem outro jogador vinculado nesta campanha.');
      recoveredId = recovering.id;
      name = recovering.name;
    }
    const userId = wantsGm ? 'gm' : recoveredId ?? linked?.id ?? (stored[deviceId] ? 'player-' + randomUUID() : deviceId);

    for (const o of this.sessions) if (o !== s && o.userId === userId) return fail('Este usuário já está conectado.');
    const keyForName = nameKey(name);
    if (Object.values(this.store.data.users).some(user => user.id !== userId && nameKey(user.name) === keyForName)) {
      return fail('Já existe um participante com esse nome. Para recuperar o acesso, peça um código ao mestre.');
    }

    const previous = stored[userId];
    stored[userId] = { id: userId, name, role, deviceId: wantsGm ? undefined : deviceId };
    if (!wantsGm && previous?.deviceId !== deviceId) {
      try { this.store.flush(); }
      catch (error) {
        if (previous) stored[userId] = previous;
        else delete stored[userId];
        this.store.save();
        this.store.onSaveError?.(error);
        return fail('Não foi possível salvar seu acesso na campanha.');
      }
    }
    if (recoveredId) this.recoveryCodes.delete(recoveredId);
    s.userId = userId; s.role = role; s.name = name;
    if (role === 'player') {
      s.choosingCharacter = true;
      this.ensureCharacter(userId, name);
    }
    this.store.save();
    const chatHistory = (this.store.data.chat ?? []).filter(entry => !entry.recipients || entry.recipients.includes(userId))
      .map(entry => entry.message);
    this.send(s, { type: 'welcome', userId, role, world: this.snapshotFor(s), chatHistory });
    this.send(s, { type: 'powers', powers, skills: [...skills.keys()], skillDetails,
      skillLabels: Object.fromEntries([...skills.values()].map(skill => [skill.name, skill.legacy])),
      skillAliases: Object.fromEntries([...skills.values()].map(skill => [ruleName(skill.legacy), skill.name])), reference });
    if (role === 'gm') {
      this.send(s, { type: 'monsters', monsters: monsterIndex });
      this.sendCharacterRequests();
    } else this.sendCharacterList(s);
    for (const session of this.sessions) if (session.userId) this.sendTable(session);
    for (const [id, check] of Object.entries(this.checks)) {
      if (check.pending.includes(userId)) this.sendCheck(s, id, check);
    }
    this.broadcastUsers();
  }

  private get table(): Table {
    return this.store.data.table ??= {
      level: 1, defaultScene: '', scenes: [], assignments: {}, tokens: [],
    };
  }

  private ensureCharacter(userId: string, name: string): void {
    const table = this.table;
    const scene = table.assignments[userId] || table.defaultScene;
    const existing = table.tokens.filter(token => token.owner === userId);
    for (const token of existing) if (!token.scene) token.scene = scene;
    if (existing.length || this.archivedCharacters.some(token => token.owner === userId)) return;
    const count = table.tokens.filter(token => token.scene === scene && token.owner).length;
    table.tokens.push({ id: randomUUID(), name, owner: userId, scene, hidden: false, needsSheet: true,
      x: .38 + (count % 4) * .08, y: .43 + (Math.floor(count / 4) % 4) * .065 });
  }

  private get archivedCharacters(): Token[] { return this.store.data.archivedCharacters ??= []; }
  private get characters(): Token[] { return [...this.table.tokens, ...this.archivedCharacters].filter(token => token.owner && token.sheet); }

  private syncProgression(): void {
    this.store.save();
    for (const session of this.sessions) if (session.userId) this.sendTable(session);
  }

  private get groundItems(): GroundItem[] { return this.table.groundItems ??= []; }
  private get inventoryRequests(): InventoryRequest[] { return this.table.inventoryRequests ??= []; }

  private effectiveSpeed(token: Token): number {
    const item = this.groundItems.find(entry => entry.id === token.handling?.item && entry.scene === token.scene);
    return token.sheet ? loadSpeed(token.sheet, !!this.table.enforceWeight, item ? item.grams * item.quantity : 0,
      getMonster(token.monsterId)?.name === 'Mule' ? 1 : 0) : 0;
  }

  private editInventory(s: Session, msg: Extract<ClientMessage, { type: 'inventory:edit' | 'inventory:place' | 'inventory:remove' }>): void {
    if (s.role !== 'gm') return this.deny(s);
    if (msg.type === 'inventory:remove') {
      this.removeGround(msg.id);
      this.syncProgression();
      return;
    }
    if (!isObj(msg.item) || typeof msg.item.name !== 'string' || !msg.item.name.trim()
      || !Number.isInteger(msg.item.grams) || msg.item.grams < 0 || msg.item.grams > 1_000_000_000
      || !Number.isInteger(msg.quantity) || !msg.quantity || Math.abs(msg.quantity) > 1_000_000) return;
    const coin = isCoin(msg.item.coin) ? msg.item.coin : undefined;
    const name = msg.item.name.trim().slice(0, 80);
    const spec: ItemSpec = coin ? coinStack(coin, 1) : { name, grams: Object.hasOwn(itemWeights, name) ? itemWeights[name] : msg.item.grams };
    if (msg.type === 'inventory:place') {
      if (!this.table.scenes.some(scene => scene.id === msg.scene) || ![msg.x, msg.y].every(value => Number.isFinite(value) && value >= 0 && value <= 1) || msg.quantity < 0) return;
      this.groundItems.push({ ...spec, id: randomUUID(), scene: msg.scene, x: msg.x, y: msg.y, quantity: msg.quantity });
    } else {
      const token = this.characters.find(entry => entry.id === msg.id);
      if (!token?.sheet) return;
      const found = carriedStacks(token.sheet).find(entry => entry.coin === spec.coin && entry.name === spec.name && entry.grams === spec.grams);
      if (msg.quantity < 0 && (!found || found.quantity < -msg.quantity)) {
        return this.send(s, { type: 'error', message: 'O personagem não tem essa quantidade do item com esse peso.' });
      }
      if (msg.quantity < 0 && found?.quantity === -msg.quantity) {
        const sheet = token.sheet;
        if (sheet.weapon?.name === spec.name) delete sheet.weapon;
        const armor = sheet.equippedArmor ?? sheet.creation?.armor;
        const shield = spec.name === 'Escudo' && sheet.details?.shield;
        if (armor === spec.name || shield) {
          if (shield) this.detailsFor(sheet).shield = false;
          sheet.equippedArmor = armor === spec.name ? 'Sem armadura' : armor ?? 'Sem armadura';
          this.refreshLevelStats(sheet, this.classOf(sheet));
        }
      }
      this.changeInventory(token.sheet, spec, msg.quantity);
    }
    this.syncProgression();
  }

  private changeInventory(sheet: NonNullable<Token['sheet']>, item: ItemSpec, quantity: number): void {
    if (item.coin) {
      const counts = this.detailsFor(sheet).counters;
      counts[item.coin] = (counts[item.coin] ?? 0) + quantity;
      return;
    }
    const inventory = sheet.inventory ??= [];
    const index = inventory.findIndex(entry => entry.name === item.name && entry.grams === item.grams);
    if (index < 0) inventory.push({ name: item.name, grams: item.grams, id: randomUUID(), quantity });
    else {
      inventory[index].quantity += quantity;
      if (!inventory[index].quantity) inventory.splice(index, 1);
    }
  }

  private removeGround(id: string): void {
    this.table.groundItems = this.groundItems.filter(entry => entry.id !== id);
    for (const token of this.table.tokens) if (token.handling?.item === id) delete token.handling;
  }

  private nearInventory(token: Token, other: { scene: string; x: number; y: number }, feet = 5): boolean {
    if (!token.scene || token.scene !== other.scene) return false;
    const scene = this.table.scenes.find(entry => entry.id === token.scene);
    const width = scene?.calibration?.widthFeet ?? scene?.feet ?? 100;
    const height = scene?.calibration?.heightFeet ?? scene?.feet ?? 100;
    return Math.hypot((token.x - other.x) * width, (token.y - other.y) * height) <= feet + 1e-6;
  }

  private inventoryPlan(request: InventoryRequest) {
    const token = this.table.tokens.find(entry => entry.id === request.token && entry.owner);
    if (!token?.sheet) return { error: 'O personagem precisa estar ativo e ter uma ficha.' } as const;
    const { action, quantity } = request;
    const ground = this.groundItems.find(entry => entry.id === request.item);
    const recipient = this.table.tokens.find(entry => entry.id === request.recipient && entry.owner && entry.id !== token.id);
    const source = action === 'take' || action === 'push' || action === 'drag' || action === 'lift'
      ? ground : carriedStacks(token.sheet).find(entry => entry.id === request.item);
    if (action === 'release') return { token, apply: () => { delete token.handling; } };
    if (!source || source.quantity < quantity) return { error: 'O item ou a quantidade já não está disponível.' } as const;
    const sheet = token.sheet;
    const equippedArmor = sheet.equippedArmor ?? sheet.creation?.armor ?? 'Sem armadura';
    const equipped = source.name === sheet.weapon?.name || source.name === equippedArmor || source.name === 'Escudo' && sheet.details?.shield;
    if ((action === 'give' || action === 'drop') && equipped && quantity >= source.quantity) {
      return { error: 'Desequipe o item antes de entregar ou largar a última unidade.' } as const;
    }
    if (action === 'equip') {
      const entry = this.classOf(sheet);
      const weapon = catalogWeapon(source.name, sheet.scores[1] > sheet.scores[0] ? 1 : 0, entry?.english ?? '');
      if (source.name !== 'Escudo' && !weapon && !Object.hasOwn(armorCatalog, source.name)) return { error: 'Este item não é uma arma, armadura ou escudo do catálogo.' } as const;
      return { token, apply: () => {
        const details = this.detailsFor(sheet);
        if (weapon) sheet.weapon = sheet.weapon?.name === source.name ? undefined : weapon;
        else if (source.name === 'Escudo') details.shield = !details.shield;
        else sheet.equippedArmor = equippedArmor === source.name ? 'Sem armadura' : source.name;
        if (!weapon) {
          sheet.equippedArmor ??= equippedArmor;
          this.refreshLevelStats(sheet, entry);
        }
      } };
    }
    if (ground && (!this.nearInventory(token, ground, groundInteractionFeet) || !this.inSight(token, { ...ground, owner: '', hidden: false })
      || this.table.tokens.some(entry => entry.handling?.item === ground.id && entry !== token))) {
      return { error: `O item precisa estar a até ${groundInteractionFeet} pés e livre para interação.` } as const;
    }
    if (action === 'give' && (!recipient?.sheet || !this.nearInventory(token, recipient))) {
      return { error: 'O destinatário precisa estar a até 5 pés e ter uma ficha.' } as const;
    }
    if (action === 'drop' && !token.scene) return { error: 'É preciso estar em um mapa para largar o item.' } as const;
    const manipulate = action === 'push' || action === 'drag' || action === 'lift';
    if (manipulate && this.table.enforceWeight && source.grams * source.quantity > loadLimits(token.sheet).manipulate) {
      return { error: 'O objeto ultrapassa o limite para empurrar, arrastar ou levantar.' } as const;
    }
    const destination = action === 'take' ? token.sheet : action === 'give' ? recipient?.sheet : undefined;
    if (destination && this.table.enforceWeight && carriedGrams(destination) + source.grams * quantity > loadLimits(destination).carry) {
      return { error: 'A carga resultante ultrapassa a capacidade do personagem. Reduza a quantidade ou mova o objeto separadamente.' } as const;
    }
    return { token, apply: () => {
      if (manipulate && ground) {
        token.handling = { item: ground.id, action };
        ground.x = token.x; ground.y = token.y;
      } else if (action === 'take' && ground) {
        this.changeInventory(token.sheet!, source, quantity);
        ground.quantity -= quantity;
        if (!ground.quantity) this.removeGround(ground.id);
      } else if (action === 'give' && recipient?.sheet) {
        this.changeInventory(token.sheet!, source, -quantity);
        this.changeInventory(recipient.sheet, source, quantity);
      } else if (action === 'drop') {
        this.changeInventory(token.sheet!, source, -quantity);
        this.groundItems.push({ name: source.name, grams: source.grams, coin: source.coin, id: randomUUID(), scene: token.scene, x: token.x, y: token.y, quantity });
      }
    } };
  }

  private requestInventory(s: Session, msg: Extract<ClientMessage, { type: 'inventory:request' }>): void {
    const token = this.table.tokens.find(entry => entry.id === msg.token);
    if (!token?.owner || !this.canControl(s, token)) return this.deny(s);
    if (!Object.hasOwn(inventoryActions, msg.action) || !Number.isInteger(msg.quantity) || msg.quantity < 1 || msg.quantity > 1_000_000) return;
    const request: InventoryRequest = { id: randomUUID(), token: msg.token, action: msg.action, item: msg.item, recipient: msg.recipient, quantity: msg.quantity };
    const plan = this.inventoryPlan(request);
    if ('error' in plan) return this.send(s, { type: 'error', message: plan.error! });
    if (s.role === 'gm' || request.action === 'release') plan.apply();
    else {
      if (this.inventoryRequests.some(entry => entry.token === token.id)) return this.send(s, { type: 'error', message: 'Já há um pedido aguardando o mestre.' });
      this.inventoryRequests.push(request);
    }
    this.syncProgression();
  }

  private decideInventory(s: Session, id: string, approved: boolean): void {
    if (s.role !== 'gm') return this.deny(s);
    const index = this.inventoryRequests.findIndex(entry => entry.id === id);
    if (index < 0 || typeof approved !== 'boolean') return;
    const request = this.inventoryRequests[index];
    const plan = this.inventoryPlan(request);
    if (approved && 'error' in plan) return this.send(s, { type: 'error', message: plan.error! });
    if (approved && 'apply' in plan) plan.apply!();
    this.inventoryRequests.splice(index, 1);
    const token = this.table.tokens.find(entry => entry.id === request.token);
    if (token) this.postChat({ type: 'chat', from: 'Mesa', at: Date.now(), text: `${inventoryActions[request.action]} · ${token.name}: pedido ${approved ? 'aprovado' : 'recusado'}.` }, ['gm', token.owner]);
    this.syncProgression();
  }

  private rollAttributes(s: Session, id: string, reset = false): void {
    const token = this.table.tokens.find(entry => entry.id === id);
    if (!token?.owner || token.sheet || !this.canControl(s, token) || (reset ? s.role !== 'gm' : s.role !== 'player')) return this.deny(s);
    if (reset) {
      if (!token.attributeRolls?.length) return;
      delete token.attributeRolls;
    } else {
      if (token.attributeRolls?.length) return;
      token.attributeRolls = Array.from({ length: 6 }, () => {
        const dice = Array.from({ length: 4 }, () => randomInt(1, 7));
        return { dice, total: dice.reduce((sum, die) => sum + die, 0) - Math.min(...dice) };
      });
    }
    const description = token.attributeRolls?.map(roll => `[${roll.dice.join(', ')}] → ${roll.total}`).join(' · ');
    this.postChat({ type: 'chat', from: 'Mesa', at: Date.now(), text: description
      ? `${token.name} rolou atributos: ${description}.` : `O mestre liberou uma nova rolagem de atributos para ${token.name}.` }, ['gm', token.owner]);
    this.syncProgression();
  }

  private adjustXp(s: Session, msg: Extract<ClientMessage, { type: 'xp:adjust' }>): void {
    if (s.role !== 'gm') return this.deny(s);
    const token = this.characters.find(entry => entry.id === msg.id);
    if (!token?.sheet || !Number.isSafeInteger(msg.amount) || !msg.amount || Math.abs(msg.amount) > 9_999_999) return;
    const sheet = token.sheet;
    const next = Math.max(0, Math.min(9_999_999, sheetXp(sheet) + msg.amount));
    const level = xpLevel(next);
    if (level < sheet.level && msg.confirmLoss !== true) {
      return this.send(s, { type: 'error', message: `${token.name} cairia do nível ${sheet.level} para ${level}. Confirme a remoção para continuar.` });
    }
    this.setXp(token, next);
    if (level < sheet.level) this.lowerLevel(token, level);
    const reason = typeof msg.reason === 'string' ? msg.reason.trim().slice(0, 150) : '';
    this.postChat({ type: 'chat', from: 'Mesa', at: Date.now(),
      text: `${token.name}: ${next} XP${reason ? ' · ' + reason : ''}.` }, ['gm', token.owner]);
    this.syncProgression();
  }

  private setXp(token: Token, xp: number): void {
    const sheet = token.sheet!;
    const progress = sheet.progression ??= { xp };
    progress.xp = xp;
    if (progress.approved !== undefined) progress.approved = Math.min(progress.approved, xpLevel(xp));
    this.detailsFor(sheet).counters.xp = xp;
  }

  private awardDefeat(s: Session, msg: Extract<ClientMessage, { type: 'xp:defeat' }>): void {
    if (s.role !== 'gm') return this.deny(s);
    const token = this.table.tokens.find(entry => entry.id === msg.id);
    const monster = getMonster(token?.monsterId);
    if (!token?.sheet || !monster || token.defeated || !Array.isArray(msg.recipients)) return;
    const recipients = this.characters.filter(entry => msg.recipients.includes(entry.id));
    const xp = monsterXp(monster.cr, msg.lair === true);
    if (!recipients.length && xp > 0) return this.send(s, { type: 'error', message: 'Selecione quem participou da derrota.' });
    token.defeated = true;
    token.sheet.hp = 0;
    this.clearTurnActor(token);
    const share = recipients.length ? Math.floor(xp / recipients.length) : 0;
    const remainder = recipients.length ? xp % recipients.length : 0;
    for (const [index, character] of recipients.entries()) {
      this.setXp(character, Math.min(9_999_999, sheetXp(character.sheet!) + share + Number(index < remainder)));
    }
    this.postChat({ type: 'chat', from: 'Mesa', at: Date.now(), text: `${token.name} derrotado. ${xp} XP distribuídos${remainder ? ' com o resto dividido entre os primeiros da lista' : ''}.` },
      ['gm', ...new Set(recipients.map(entry => entry.owner))]);
    this.syncProgression();
  }

  private classOf(sheet: NonNullable<Token['sheet']>): ClassEntry | undefined {
    return reference.classes.find(entry => ruleName(entry.name) === ruleName(sheet.className));
  }

  private declareFeature(s: Session, id: string, name: string, targetId?: string): void {
    const token = this.table.tokens.find(entry => entry.id === id);
    if (!token?.sheet || !this.canControl(s, token)) return this.deny(s);
    const subclass = token.sheet.details?.notes.subclass;
    const feature = this.classOf(token.sheet)?.abilities.find(entry => entry.name === name
      && (entry.level ?? 0) <= token.sheet!.level && (!entry.subclass || entry.subclass === subclass));
    if (!feature) return;
    const target = this.table.tokens.find(entry => entry.id === targetId && entry.scene === token.scene
      && (s.role === 'gm' || this.visibleToPlayer(s, entry)));
    if (targetId && !target) return this.deny(s);
    this.sendTokenRoll(token, { type: 'chat', from: token.name, at: Date.now(), text: `Declarou ${feature.name}${target ? ' em ' + target.name : ''}.` }, target);
  }

  private detailsFor(sheet: NonNullable<Token['sheet']>) {
    return sheet.details ??= this.sheetDetails(undefined, sheet.className, sheet.level);
  }

  private approveLevel(s: Session, id: string): void {
    if (s.role !== 'gm') return this.deny(s);
    const token = this.characters.find(entry => entry.id === id);
    if (!token?.sheet) return;
    const sheet = token.sheet;
    const xp = sheetXp(sheet);
    const approved = xpLevel(xp);
    if (!this.classOf(sheet) || approved <= sheet.level) return;
    (sheet.progression ??= { xp }).approved = approved;
    this.advanceFixedLevels(token);
    this.syncProgression();
  }

  private advanceFixedLevels(token: Token): void {
    const sheet = token.sheet!;
    const entry = this.classOf(sheet);
    if (!entry) return;
    while (sheet.level < (sheet.progression?.approved ?? 0)) {
      const level = sheet.level + 1;
      if (Object.values(levelRequirements(sheet, entry, level, sheet.details?.notes.subclass ?? '')).some(Boolean)) break;
      this.applyLevel(token, entry, level, {});
    }
  }

  private commitLevel(s: Session, id: string, level: number, choices: LevelChoices): void {
    const token = this.characters.find(entry => entry.id === id);
    if (!token?.sheet || s.role !== 'gm' && token.owner !== s.userId) return this.deny(s);
    const sheet = token.sheet;
    const entry = this.classOf(sheet);
    if (!entry || level !== sheet.level + 1 || level > (sheet.progression?.approved ?? 0)
      || !choices || typeof choices !== 'object' || Array.isArray(choices)) return;
    const existing = sheet.details?.notes.subclass ?? '';
    const initial = levelRequirements(sheet, entry, level, existing);
    const subclass = initial.subclass ? choices.subclass ?? '' : existing;
    const fail = (message: string) => this.send(s, { type: 'error', message });
    if (initial.subclass && !classSubclasses(entry).includes(subclass)) return fail('Selecione uma subclasse válida.');
    const req = levelRequirements(sheet, entry, level, subclass);
    const trained = sheet.skills?.split(/[,;\n]/).map(value => value.trim()) ?? [];
    const expertise = req.expertise ? choices.expertise : [];
    const currentExpertise = progressionExpertise(sheet);
    if (!Array.isArray(expertise) || expertise.length !== req.expertise || new Set(expertise).size !== req.expertise
      || expertise.some(skill => !trained.includes(skill) || currentExpertise.includes(skill))) return fail('Escolha as Especializações novas entre as perícias proficientes.');
    const style = req.style ? choices.style : undefined;
    if (req.style && (!style || !fightingStyles.includes(style) || sheet.talents?.split(', ').includes(style))) return fail('Escolha um estilo de luta diferente dos já registrados.');
    const feat = req.asi || req.epic ? choices.feat : undefined;
    const featList = req.epic ? epicFeats : originFeats;
    if (feat && (!featList.includes(feat) || feat !== 'Skilled' && sheet.talents?.split(', ').includes(feat))) return fail('Escolha um talento disponível.');
    const increases = (req.asi && !feat || req.epic) ? choices.increases : undefined;
    if ((req.asi && !feat || req.epic) && (!Array.isArray(increases) || increases.length !== 6
      || increases.some((value, index) => !Number.isInteger(value) || value < 0 || value > 2 || sheet.scores[index] + value > (req.epic ? 30 : 20))
      || increases.reduce((sum, value) => sum + value, 0) !== (req.epic ? 1 : 2)
      || req.epic && !feat)) return fail('Distribua os aumentos válidos para este nível.');
    const magic = req.spells || req.cantrips ? choices.magic : [];
    if (!Array.isArray(magic) || new Set(magic).size !== magic.length) return fail('Selecione as novas magias.');
    const known = new Set(sheet.magic ?? []);
    const selected = magic.map(id => powers.find(power => power.id === id && !known.has(id) && !isArcanum(entry, power.circle ?? 0)
      && !grantedSubclassSpell(power.name, subclass, level) && canPrepare(power, sheet.className, level, subclass)));
    if (selected.some(power => !power) || selected.filter(power => power?.circle === 0).length !== req.cantrips
      || selected.filter(power => (power?.circle ?? 0) > 0).length !== req.spells) return fail(`Selecione ${req.cantrips} truque(s) e ${req.spells} magia(s) elegíveis.`);
    let spellbook: string[] | undefined, prepared: string[] | undefined;
    if (req.book) {
      const prior = new Set(sheet.spellbook ?? (sheet.magic ?? []).filter(id => powers.some(power => power.id === id && power.circle! > 0)));
      if (!Array.isArray(choices.spellbook) || choices.spellbook.length !== req.book || new Set(choices.spellbook).size !== req.book
        || choices.spellbook.some(id => prior.has(id) || !powers.some(power => power.id === id && power.circle! > 0 && canPrepare(power, sheet.className, level)))) {
        return fail('Escolha duas novas magias de Mago para inscrever no grimório.');
      }
      spellbook = [...prior, ...choices.spellbook];
      if (!Array.isArray(choices.prepared) || new Set(choices.prepared).size !== choices.prepared.length
        || choices.prepared.length !== Math.min(req.prepared, spellbook.length) || choices.prepared.some(id => !spellbook!.includes(id))) {
        return fail('Escolha as magias preparadas entre as opções do grimório.');
      }
      prepared = choices.prepared;
    }
    const arcanum = req.arcanum ? powers.find(power => power.id === choices.arcanum && power.circle === req.arcanum && canPrepare(power, sheet.className, level)) : undefined;
    if (req.arcanum && !arcanum) return fail('Escolha a magia de Arcano Místico do círculo desbloqueado.');
    this.applyLevel(token, entry, level, { subclass, increases, expertise, style, feat, magic: [...magic, ...(arcanum ? [arcanum.id] : [])], spellbook, prepared, hpMode: choices.hpMode === 'rolled' ? 'rolled' : 'fixed' });
    this.advanceFixedLevels(token);
    this.syncProgression();
  }

  private applyLevel(token: Token, entry: ClassEntry, level: number, choices: LevelChoices): void {
    const sheet = token.sheet!;
    const details = this.detailsFor(sheet);
    const before = { subclass: details.notes.subclass ?? '', talents: sheet.talents ?? '', magic: [...(sheet.magic ?? [])],
      expertise: [...progressionExpertise(sheet)], spellbook: sheet.spellbook ? [...sheet.spellbook] : undefined };
    const conBefore = abilityModifier(sheet.scores[2]);
    if (choices.increases) sheet.scores = sheet.scores.map((value, index) => value + choices.increases![index]);
    const constitution = abilityModifier(sheet.scores[2]);
    const hitDie = entry.hitDie ?? 8;
    const die = choices.hpMode === 'rolled' ? randomInt(1, hitDie + 1) : hitDie / 2 + 1;
    const hpGain = Math.max(1, die + constitution) + sheet.level * (constitution - conBefore)
      + Number(['anao', 'dwarf'].includes(ruleName(sheet.species))) + (before.talents.split(', ').includes('Tough') ? 2 : 0)
      + (choices.feat === 'Tough' ? 2 * level : 0)
      + (before.subclass === 'Draconic Sorcery' ? 1 : choices.subclass === 'Draconic Sorcery' ? level : 0);
    if (choices.subclass) details.notes.subclass = choices.subclass;
    if (choices.feat || choices.style) sheet.talents = [before.talents, choices.feat, choices.style].filter(Boolean).join(', ');
    const granted = powers.filter(power => power.spell && grantedSubclassSpell(power.name, details.notes.subclass, level)).map(power => power.id);
    if (choices.spellbook) sheet.spellbook = choices.spellbook;
    const retainedMagic = choices.prepared ? before.magic.filter(id => powers.some(power => power.id === id && power.circle === 0)) : before.magic;
    sheet.magic = [...new Set([...retainedMagic, ...(choices.magic ?? []), ...(choices.prepared ?? []), ...granted])];
    const expertise = [...before.expertise, ...(choices.expertise ?? [])];
    const steps = sheet.progression!.steps ??= [];
    steps.push({ ...choices, expertise, level, hpGain, die, before });
    sheet.level = level;
    sheet.maxHp += hpGain;
    if (sheet.hp > 0) sheet.hp = Math.min(sheet.maxHp, sheet.hp + hpGain);
    this.refreshLevelStats(sheet, entry);
    this.postChat({ type: 'chat', from: 'Mesa', at: Date.now(), text: `${token.name} subiu para o nível ${level} (+${hpGain} PV máximos).` }, ['gm', token.owner]);
  }

  private lowerLevel(token: Token, level: number): void {
    const sheet = token.sheet!;
    const entry = this.classOf(sheet);
    const details = this.detailsFor(sheet);
    const steps = sheet.progression?.steps ?? [];
    while (sheet.level > level) {
      const step: LevelStep | undefined = steps.at(-1)?.level === sheet.level ? steps.pop() : undefined;
      if (step?.increases) sheet.scores = sheet.scores.map((score, index) => score - step.increases![index]);
      if (step?.before) {
        sheet.talents = step.before.talents;
        sheet.magic = step.before.magic;
        sheet.spellbook = step.before.spellbook;
        details.notes.subclass = step.before.subclass;
      }
      const tough = sheet.talents?.split(', ').includes('Tough');
      const dwarf = ['anao', 'dwarf'].includes(ruleName(sheet.species));
      const fallback = Math.max(1, (entry?.hitDie ?? 8) / 2 + 1 + abilityModifier(sheet.scores[2])) + Number(dwarf) + (tough ? 2 : 0);
      const hpLoss = step?.hpGain ?? (entry && sheet.creation?.advances
        ? this.undoStartingLevel(sheet, entry, dwarf) : fallback);
      sheet.maxHp = Math.max(1, sheet.maxHp - hpLoss);
      sheet.level--;
    }
    sheet.hp = Math.min(sheet.hp, sheet.maxHp);
    if (sheet.level < 3) details.notes.subclass = '';
    sheet.magic = sheet.magic?.filter(id => powers.some(power => power.id === id && canPrepare(power, sheet.className, level, details.notes.subclass)));
    sheet.spellbook = sheet.spellbook?.filter(id => powers.some(power => power.id === id && canPrepare(power, sheet.className, level)));
    this.refreshLevelStats(sheet, entry);
  }

  private undoStartingLevel(sheet: NonNullable<Token['sheet']>, entry: ClassEntry, dwarf: boolean): number {
    const choice = sheet.creation!;
    const level = sheet.level;
    const before = startingAdvancement(choice, sheet.background, entry.english, level);
    const after = startingAdvancement(choice, sheet.background, entry.english, level - 1);
    const hp = (at: number, constitution: number, tough: boolean) =>
      initialHp(entry.hitDie ?? 8, at, constitution, dwarf, tough)
        + (at >= 3 && choice.subclass === 'Draconic Sorcery' ? at : 0);
    const existing = (sheet.talents ?? '').split(', ').filter(Boolean);
    const startingFeats = [...after.feats];
    const remove = (feat: string) => {
      const index = existing.lastIndexOf(feat);
      if (index >= 0) existing.splice(index, 1);
    };
    for (const feat of before.feats) {
      const remaining = startingFeats.indexOf(feat);
      if (remaining < 0) remove(feat);
      else startingFeats.splice(remaining, 1);
    }
    if (level === 7 && choice.additionalStyle) { remove(choice.additionalStyle); delete choice.additionalStyle; }
    if (level === 2 && ['Paladin', 'Ranger'].includes(entry.english)) { remove(choice.fightingStyle); choice.fightingStyle = ''; }
    const oldCon = sheet.scores[2];
    sheet.scores = sheet.scores.map((value, index) => value - before.scores[index] + after.scores[index]);
    sheet.talents = existing.join(', ');
    delete choice.advances?.[level];
    return hp(level, oldCon, before.feats.includes('Tough')) - hp(level - 1, sheet.scores[2], after.feats.includes('Tough'));
  }

  private refreshLevelStats(sheet: NonNullable<Token['sheet']>, entry: ClassEntry | undefined): void {
    const details = this.detailsFor(sheet);
    details.slots = spellSlots(entry, sheet.level, details.notes.subclass ?? '').map((total, index) =>
      ({ total, spent: Math.min(total, details.slots[index]?.spent ?? 0) }));
    details.counters.hitDiceSpent = Math.min(sheet.level, details.counters.hitDiceSpent ?? 0);
    if (entry && (sheet.creation || sheet.equippedArmor)) {
      const species = reference.species.find(entry => [entry.name, entry.english].some(name => ruleName(name) === ruleName(sheet.species)))?.english.toLowerCase() ?? ruleName(sheet.species);
      const armor = sheet.equippedArmor ?? sheet.creation?.armor ?? 'Sem armadura';
      if (sheet.creation) sheet.speed = startingSpeed(species, entry.english, sheet.level, armor, details.shield);
      sheet.armor = armorClass(sheet.scores, armor, details.shield, entry.english, sheet.talents?.split(', ').includes('Defense') ?? false, details.notes.subclass);
    }
  }
  private get characterRequests(): string[] { return this.store.data.characterRequests ??= []; }

  private sendCharacterList(s: Session, notice?: string): void {
    const characters = [...this.table.tokens, ...this.archivedCharacters]
      .filter(token => token.owner === s.userId)
      .map(token => ({ id: token.id, name: token.name, needsSheet: !token.sheet }));
    this.send(s, { type: 'character:list', characters, pending: this.characterRequests.includes(s.userId!), notice });
  }

  private sendCharacterRequests(): void {
    const requests = this.characterRequests.map(id => ({ id, name: this.store.data.users[id]?.name ?? id }));
    for (const gm of this.sessions) if (gm.role === 'gm') this.send(gm, { type: 'character:requests', requests });
  }

  private requestCharacter(s: Session): void {
    if (s.role !== 'player' || !s.choosingCharacter) return this.deny(s);
    if (!this.characterRequests.includes(s.userId!)) this.characterRequests.push(s.userId!);
    this.store.save();
    this.sendCharacterList(s);
    this.sendCharacterRequests();
  }

  private decideCharacter(s: Session, userId: string, approved: boolean): void {
    if (s.role !== 'gm') return this.deny(s);
    const user = this.store.data.users[userId];
    const index = this.characterRequests.indexOf(userId);
    if (index < 0 || user?.role !== 'player' || typeof approved !== 'boolean') return;
    this.characterRequests.splice(index, 1);
    const character: Token | undefined = approved ? {
      id: randomUUID(), name: 'Novo personagem', owner: userId, scene: '', hidden: false, needsSheet: true, x: .5, y: .5,
    } : undefined;
    if (character) this.archivedCharacters.push(character);
    this.store.save();
    this.sendCharacterRequests();
    const player = [...this.sessions].find(session => session.userId === userId && session.choosingCharacter);
    if (player && character) this.selectCharacter(player, character.id);
    else if (player) this.sendCharacterList(player, 'O mestre recusou a criação de outro personagem.');
    else if (character) this.sendTable(s);
  }

  private selectCharacter(s: Session, id: string): void {
    if (s.role !== 'player' || !s.choosingCharacter) return this.deny(s);
    const active = this.table.tokens.filter(token => token.owner === s.userId);
    const archived = this.archivedCharacters.find(token => token.id === id && token.owner === s.userId);
    const selected = active.find(token => token.id === id) ?? archived;
    if (!selected) {
      this.ensureCharacter(s.userId!, s.name);
      this.sendCharacterList(s, 'Essa ficha não está mais disponível. Escolha outra.');
      return;
    }
    for (const token of active) if (token !== selected) {
      this.clearTurnActor(token);
      delete token.handling;
      this.archivedCharacters.push(token);
    }
    this.table.tokens = this.table.tokens.filter(token => token.owner !== s.userId || token === selected);
    if (archived) {
      this.archivedCharacters.splice(this.archivedCharacters.indexOf(archived), 1);
      this.table.tokens.push(archived);
    }
    if (!this.table.scenes.some(scene => scene.id === selected.scene)) {
      selected.scene = this.table.assignments[s.userId!] || this.table.defaultScene;
    }
    this.table.assignments[s.userId!] = selected.scene;
    s.choosingCharacter = false;
    this.store.save();
    this.send(s, { type: 'character:selected' });
    for (const session of this.sessions) if (session.userId) this.sendTable(session);
    for (const [checkId, check] of Object.entries(this.checks)) if (check.pending.includes(s.userId!)) this.sendCheck(s, checkId, check);
  }

  private sendTable(s: Session): void {
    if (s.choosingCharacter) return;
    const table = this.table;
    const withImages = (scenes: Table['scenes']) => scenes.map(entry => {
      if (s.images.has(entry.id)) return { ...entry, image: '' };
      s.images.add(entry.id);
      return entry;
    });
    if (s.role === 'gm') {
      const perception = Object.fromEntries(table.tokens.map(token => {
        const visible = table.tokens.filter(other => other.id !== token.id && this.inSight(token, other));
        const nearby = !token.owner && token.attackRange
          ? visible.filter(other => other.owner && this.inRange(token, other, token.attackRange!)) : [];
        return [token.id, { visible: visible.map(other => other.id), nearby: nearby.map(other => other.id) }];
      }));
      return this.send(s, { type: 'table', table: { ...table, scenes: withImages(table.scenes), perception,
        archivedCharacters: this.archivedCharacters,
        tokens: table.tokens.map(token => ({ ...token, effectiveSpeed: this.effectiveSpeed(token), ...this.visionRanges(token),
          effectiveDarkvisionFeet: this.darkvisionFeet(token), monster: monsterForDisplay(getMonster(token.monsterId)) })) } });
    }
    const scene = table.assignments[s.userId!] || table.defaultScene;
    this.send(s, { type: 'table', table: {
      level: table.level, defaultScene: scene, assignments: {},
      enforceWeight: table.enforceWeight,
      starterPackEnabled: table.starterPackEnabled,
      inventoryRequests: this.inventoryRequests.filter(request => table.tokens.some(token => token.id === request.token && token.owner === s.userId)),
      groundItems: this.groundItems.filter(item => item.scene === scene && table.tokens.some(token => token.owner === s.userId
        && this.inSight(token, { ...item, name: item.name, owner: '', hidden: false }))),
      scenes: withImages(table.scenes.filter(entry => entry.id === scene)).map(entry => {
        const actor = table.tokens.find(token => token.id === entry.turn?.actor);
        return { ...entry, initiative: undefined, turn: entry.turn && {
          inProgress: entry.turn.inProgress, version: entry.turn.version, actor: actor && this.visibleToPlayer(s, actor) ? actor.id : null,
        } };
      }),
      tokens: table.tokens.filter(token => token.scene === scene && this.visibleToPlayer(s, token))
        .map(token => ({ ...token, sheet: token.owner === s.userId ? token.sheet : undefined,
          lastSpellSlotTurn: token.owner === s.userId ? token.lastSpellSlotTurn : undefined,
          handling: token.owner === s.userId ? token.handling : undefined,
          effectiveSpeed: token.owner === s.userId ? this.effectiveSpeed(token) : undefined,
          attributeRolls: token.owner === s.userId ? token.attributeRolls : undefined,
          vision: token.owner === s.userId ? token.vision : undefined,
          darkvisionFeet: undefined,
          effectiveDarkvisionFeet: token.owner === s.userId ? this.darkvisionFeet(token) : undefined,
          ...(token.owner === s.userId ? this.visionRanges(token) : {}), attackRange: undefined, monsterId: undefined })),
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
        for (const [userId, user] of Object.entries(this.store.data.users)) {
          if (user.role === 'player') this.ensureCharacter(userId, user.name);
        }
        break;
      }
      case 'scene:delete': {
        if (!sceneExists(action.id)) return;
        const remaining = table.scenes.filter(scene => scene.id !== action.id);
        const destination = table.defaultScene !== action.id ? table.defaultScene : remaining[0]?.id ?? '';
        if (!destination && (table.tokens.some(token => token.scene === action.id && token.owner) || this.groundItems.some(item => item.scene === action.id))) {
          return this.send(s, { type: 'error', message: 'Adicione outro mapa antes de excluir este. Há personagens ou itens nele.' });
        }
        table.scenes = remaining;
        table.defaultScene = destination;
        for (const [user, scene] of Object.entries(table.assignments)) {
          if (scene === action.id) delete table.assignments[user];
        }
        table.tokens = table.tokens.filter(token => token.scene !== action.id || token.owner);
        for (const token of [...table.tokens, ...this.archivedCharacters]) {
          if (token.scene === action.id) Object.assign(token, { scene: destination, x: .5, y: .5, movementSpent: 0, handling: undefined });
        }
        for (const item of this.groundItems) if (item.scene === action.id) Object.assign(item, { scene: destination, x: .5, y: .5 });
        for (const session of this.sessions) session.images.delete(action.id);
        break;
      }
      case 'scene:vision': {
        const scene = table.scenes.find(entry => entry.id === action.id);
        if (!scene || !Number.isInteger(action.feet) || action.feet < 5 || action.feet > 20_000) return;
        scene.feet = action.feet;
        scene.dark = action.dark === true;
        break;
      }
      case 'scene:calibrate': {
        const scene = table.scenes.find(entry => entry.id === action.id);
        if (!scene || !action.start || !action.end || !point(action.start.x, action.start.y)
          || !point(action.end.x, action.end.y) || !Number.isFinite(action.feet) || action.feet <= 0
          || !Number.isFinite(action.aspect) || action.aspect <= 0) return;
        if (scene.turn?.inProgress) return this.send(s, { type: 'error', message: 'Finalize a sequência de turnos para calibrar o mapa.' });
        const widthFeet = action.feet / Math.hypot(action.end.x - action.start.x, (action.end.y - action.start.y) / action.aspect);
        const heightFeet = widthFeet / action.aspect;
        if (!Number.isFinite(widthFeet) || !Number.isFinite(heightFeet)
          || Math.min(widthFeet, heightFeet) < 0.1 || Math.max(widthFeet, heightFeet) > 20_000) {
          return this.send(s, { type: 'error', message: 'Escala fora do intervalo. Use dois pontos distintos e confira a distância informada.' });
        }
        scene.calibration = { widthFeet, heightFeet };
        break;
      }
      case 'scene:resetScale': {
        const scene = table.scenes.find(entry => entry.id === action.id);
        if (!scene?.calibration) return;
        if (scene.turn?.inProgress) return this.send(s, { type: 'error', message: 'Finalize a sequência de turnos para mudar a escala.' });
        delete scene.calibration;
        break;
      }
      case 'turn:start':
      case 'turn:advance': {
        const scene = table.scenes.find(entry => entry.id === action.scene);
        const token = table.tokens.find(entry => entry.id === action.id && entry.scene === action.scene);
        if (!scene || !token || token.defeated) return;
        if (action.kind === 'turn:start' && scene.turn) return;
        if (action.kind === 'turn:advance' && (!scene.turn || action.version !== (scene.turn.version ?? ''))) return;
        if (!token.sheet || token.needsSheet) {
          return this.send(s, { type: 'error', message: 'Preencha a ficha do participante antes de iniciar o turno.' });
        }
        token.movementSpent = 0;
        scene.turn = { actor: token.id, inProgress: true, version: randomUUID() };
        break;
      }
      case 'turn:initiative':
      case 'turn:rollInitiative': {
        const scene = table.scenes.find(entry => entry.id === action.scene);
        const participant = table.tokens.find(token => token.id === action.id && token.scene === action.scene);
        if (!scene || !participant?.sheet || participant.needsSheet || participant.defeated) return;
        const initiative = scene.initiative ??= {};
        if (action.kind === 'turn:initiative') {
          if (action.score !== null && (!Number.isInteger(action.score) || Math.abs(action.score) > 999)) return;
          if (action.score === null) delete initiative[participant.id];
          else initiative[participant.id] = action.score;
        } else {
          if (!rollModes.includes(action.mode)) return;
          const subclass = participant.sheet.details?.notes.subclass;
          const advantage = participant.sheet.level >= 3 && ['Champion', 'Assassin'].includes(subclass ?? '');
          const mode = advantage ? action.mode === 'disadvantage' ? 'normal' : 'advantage' : action.mode;
          const { dice, die } = this.d20(mode);
          const modifier = getMonster(participant.monsterId)?.initiative
            ?? initiativeBonus(participant.sheet, proficiencyBonus(participant.sheet.level));
          const group = action.group === true && participant.monsterId
            ? table.tokens.filter(token => token.scene === action.scene && token.monsterId === participant.monsterId && !token.defeated)
            : [participant];
          for (const token of group) initiative[token.id] = die + modifier;
          const result: ServerMessage = { type: 'chat', from: participant.name, at: Date.now(),
            text: `Iniciativa: [${dice.join(', ')}] → ${die} (${modifier >= 0 ? '+' : ''}${modifier}) = ${die + modifier}.${group.length > 1 ? ' O resultado vale para o grupo de criaturas idênticas.' : ''}` };
          if (group.some(token => token.hidden)) this.postChat(result, ['gm']);
          else this.sendTokenRoll(participant, result);
        }
        break;
      }
      case 'turn:exit': {
        const scene = table.scenes.find(entry => entry.id === action.scene);
        if (!scene?.turn) return;
        delete scene.turn;
        delete scene.initiative;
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
            delete token.handling;
            if (token.scene !== action.scene) this.clearTurnActor(token);
            const spent = token.scene === action.scene ? token.movementSpent : 0;
            Object.assign(token, { scene: action.scene, x: action.x, y: action.y, movementSpent: spent });
          }
        }
        break;
      }
      case 'spawn': {
        if (!sceneExists(action.scene) || !point(action.x, action.y)
          || typeof action.name !== 'string' || !action.name.trim()
          || (action.owner !== '' && this.store.data.users[action.owner]?.role !== 'player')) return;
        const monster = getMonster(action.creature);
        if (action.creature && (!monster || action.owner)) return this.deny(s);
        table.tokens.push({
          id: randomUUID(), scene: action.scene, name: action.name.trim().slice(0, 80),
          owner: action.owner, hidden: action.hidden === true, x: action.x, y: action.y,
          monsterId: monster?.id, sheet: monster ? monsterSheet(monster) : undefined,
        });
        break;
      }
      case 'move':
      case 'sheet':
      case 'visibility':
      case 'perception':
      case 'remove': {
        const token = table.tokens.find(entry => entry.id === action.id)
          ?? (s.role === 'gm' && action.kind === 'sheet' ? this.archivedCharacters.find(entry => entry.id === action.id) : undefined);
        if (!token) return;
        if (!this.canControl(s, token)) return this.deny(s);
        if (action.kind === 'remove') {
          this.clearTurnActor(token);
          table.tokens = table.tokens.filter(entry => entry !== token);
          table.inventoryRequests = this.inventoryRequests.filter(request => request.token !== token.id && request.recipient !== token.id);
        }
        else if (action.kind === 'visibility') token.hidden = action.hidden === true;
        else if (action.kind === 'perception') {
          const valid = (value: number) => Number.isInteger(value) && value >= 0 && value <= 100;
          if ((action.vision !== null && !valid(action.vision)) || !valid(action.attackRange)) return;
          const darkvision = action.darkvisionFeet;
          if (darkvision !== undefined && darkvision !== null
            && (!Number.isInteger(darkvision) || darkvision < 0 || darkvision > 20_000)) return;
          token.vision = action.vision ?? undefined;
          token.attackRange = token.owner ? 0 : action.attackRange;
          if (darkvision !== undefined) token.darkvisionFeet = darkvision ?? undefined;
        }
        else if (action.kind === 'sheet') {
          if (s.role === 'player' && token.sheet) {
            return this.send(s, { type: 'error', message: 'A ficha já foi criada. Alterações precisam ser feitas pelo mestre.' });
          }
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
          const characterName = typeof sheet.characterName === 'string' ? sheet.characterName.trim().slice(0, 80) : '';
          if ((token.needsSheet || s.role === 'player') && (!characterName || !className.trim() || !species.trim() || !background.trim())) {
            return this.send(s, { type: 'error', message: 'Preencha nome, classe, espécie e antecedente para criar a ficha.' });
          }
          const line = (value: unknown) => typeof value === 'string' ? value.trim().slice(0, 300) : '';
          const effectiveLevel = s.role === 'gm' ? level : token.sheet?.level ?? table.level;
          const details = this.sheetDetails(sheet.details ?? token.sheet?.details, className, effectiveLevel);
          const characterClass = reference.classes.find(entry => ruleName(entry.name) === ruleName(className));
          const characterSpecies = reference.species.find(entry => [entry.name, entry.english].some(name => ruleName(name) === ruleName(species)))?.english.toLowerCase()
            ?? (['elfo drow', 'elfo da floresta'].includes(ruleName(species)) ? ruleName(species) : '');
          const choice = s.role === 'player' ? sheet.creation : undefined;
          let finalScores = scores, finalHp = hp, finalMaxHp = maxHp, finalArmor = armor;
          let proficientSkills = line(sheet.skills), languages = line(sheet.languages), talents = line(sheet.talents);
          if (s.role === 'player') {
            const english = characterClass?.english ?? '';
            const subclassOptions = effectiveLevel >= 3 ? [...new Set(characterClass?.abilities.flatMap(entry => entry.subclass ? [entry.subclass] : []))] : [];
            const error = creationError(choice!, background, english, effectiveLevel, [...skills.keys()], characterSpecies, subclassOptions, token.attributeRolls);
            if (error || !choice) return this.send(s, { type: 'error', message: error || 'Complete as escolhas de criação.' });
            if (sheet.alignment && !alignments.includes(sheet.alignment)) return this.send(s, { type: 'error', message: 'Escolha um alinhamento da lista ou deixe em branco.' });
            const origin = backgrounds[background], training = classTraining[english];
            const advancement = startingAdvancement(choice, background, english, effectiveLevel);
            if (advancement.steps.some(step => !step.valid)) return this.send(s, { type: 'error', message: 'Complete as escolhas dos níveis anteriores.' });
            const extraStyle = additionalStyleAtStart(english, effectiveLevel, choice.subclass);
            if (extraStyle && (!choice.additionalStyle || choice.additionalStyle === choice.fightingStyle || !fightingStyles.includes(choice.additionalStyle))) {
              return this.send(s, { type: 'error', message: 'Escolha um segundo estilo de luta para o Campeão.' });
            }
            if (!extraStyle) delete choice.additionalStyle;
            finalScores = advancement.scores;
            finalHp = finalMaxHp = initialHp(characterClass?.hitDie ?? 8, effectiveLevel, finalScores[2], characterSpecies === 'dwarf', advancement.feats.includes('Tough'))
              + (choice.subclass === 'Draconic Sorcery' ? effectiveLevel : 0);
            finalArmor = armorClass(finalScores, choice.armor, details.shield, english, [choice.fightingStyle, choice.additionalStyle].includes('Defense'), choice.subclass);
            proficientSkills = [...origin.skills, ...choice.classSkills, choice.speciesSkill].filter(Boolean).join(', ');
            languages = ['Comum', ...choice.languages, ...(english === 'Rogue' ? ['Gíria dos Ladrões'] : english === 'Druid' ? ['Druídico'] : [])].join(', ');
            talents = [...advancement.feats, choice.fightingStyle, choice.additionalStyle].filter(Boolean).join(', ');
            details.notes.subclass = choice.subclass;
            details.notes.saveProficiencies = training.saves.map(index => abilityNames[index]).join(', ');
            details.notes.armorTraining = [['L', 'Leves'], ['M', 'Médias'], ['H', 'Pesadas'], ['+', 'Escudos']]
              .filter(([key]) => training.armor.includes(key)).map(([, label]) => label).join(', ') || 'Nenhum';
            details.notes.weapons = training.weapons.replace(/^SM$/, 'Simples e marciais').replace(/^S\b/, 'Simples');
            details.notes.tools = [choice.tool, ...(english === 'Rogue' ? ['Ferramentas de Ladrão'] : english === 'Druid' ? ['Kit de Herbalismo'] : [])].join(', ');
            for (const key of ['xp', 'tempHp', 'hitDiceSpent', 'deathSuccess', 'deathFailure', 'secondWindSpent']) details.counters[key] = 0;
            details.slots.forEach(slot => { slot.spent = 0; });
            details.inspiration = english !== '' && characterSpecies === 'human';
          }
          const magic = powers.filter(power => canPrepare(power, className, effectiveLevel, details.notes.subclass)
            && (grantedSubclassSpell(power.name, details.notes.subclass, effectiveLevel)
              || Array.isArray(sheet.magic) && sheet.magic.includes(power.id))).map(power => power.id);
          const previousSheet = token.sheet;
          const allowedSizes = startingSizes(species);
          const size = choice ? choice.size ?? allowedSizes.at(-1)
            : typeof sheet.size === 'string' && Object.hasOwn(creatureSizes, sheet.size) ? sheet.size as NonNullable<Token['sheet']>['size'] : previousSheet?.size;
          if (choice && !allowedSizes.some(entry => entry === size)) return this.send(s, { type: 'error', message: 'Escolha um tamanho disponível para a espécie.' });
          if (choice?.startingPack && table.starterPackEnabled === false) return this.send(s, { type: 'error', message: 'O mestre desativou o kit inicial da campanha.' });
          if (choice?.startingPack && choice.startingGold) return this.send(s, { type: 'error', message: 'Escolha um único benefício de equipamento inicial.' });
          const startingWeapon = choice && weapon ? catalogWeapon(weapon.name, weapon.ability, characterClass?.english ?? '') : undefined;
          if (choice && weapon && !startingWeapon) return this.send(s, { type: 'error', message: 'Escolha uma arma do catálogo.' });
          const inventory = choice
            ? starterItems(choice.armor, startingWeapon?.name ?? '', details.shield, choice.startingPack === true).map(item => ({ ...item, id: randomUUID() }))
            : previousSheet?.inventory;
          if (choice) {
            for (const coin of ['cp', 'sp', 'ep', 'gp', 'pp']) details.counters[coin] = coin === 'gp' && choice.startingGold === true ? 50 : 0;
            if (table.enforceWeight && carriedGrams({ inventory, details }) > loadLimits({ scores: finalScores, size, species }).carry) {
              return this.send(s, { type: 'error', message: 'O equipamento inicial está acima da capacidade de carga.' });
            }
          }
          let spellbook = previousSheet?.spellbook;
          if (choice) {
            const [cantrips, prepared] = spellLimits(characterClass, effectiveLevel, details.notes.subclass);
            const selected = powers.filter(power => magic.includes(power.id) && !grantedSubclassSpell(power.name, details.notes.subclass, effectiveLevel));
            const arcana = selected.filter(power => isArcanum(characterClass, power.circle ?? 0));
            if (characterClass?.english === 'Warlock' && [6, 7, 8, 9].some(circle =>
              arcana.filter(power => power.circle === circle).length !== Number(effectiveLevel >= 11 + (circle - 6) * 2))) {
              return this.send(s, { type: 'error', message: 'Escolha uma magia de Arcano Místico para cada círculo desbloqueado.' });
            }
            if (selected.filter(power => power.circle === 0).length !== cantrips || selected.filter(power => power.circle! > 0).length - arcana.length !== prepared) {
              return this.send(s, { type: 'error', message: `Escolha ${cantrips} truque(s) e ${prepared} magia(s) preparadas.` });
            }
            if (characterClass?.english === 'Wizard') {
              spellbook = Array.isArray(sheet.spellbook) ? [...new Set(sheet.spellbook)] : [];
              if (spellbook.length !== 6 + 2 * (effectiveLevel - 1) || spellbook.some(id => !powers.some(power =>
                power.id === id && power.circle! > 0 && canPrepare(power, className, effectiveLevel)))
                || selected.some(power => power.circle! > 0 && !spellbook!.includes(power.id))) {
                return this.send(s, { type: 'error', message: 'Complete o grimório e prepare magias inscritas nele.' });
              }
            }
          }
          token.sheet = { level: effectiveLevel,
            characterName: characterName || token.name, alignment: line(sheet.alignment), languages,
            skills: proficientSkills, talents, creation: choice ?? token.sheet?.creation, magic, spellbook, details, hp: finalHp, maxHp: finalMaxHp, armor: finalArmor,
            progression: token.owner ? previousSheet?.progression ?? { xp: Math.max(details.counters.xp, xpThresholds[effectiveLevel - 1]) } : undefined,
            speed: s.role === 'gm' ? speed : startingSpeed(characterSpecies, characterClass?.english ?? '', effectiveLevel, choice?.armor ?? '', details.shield),
            scores: finalScores, className: className.slice(0, 80), size, inventory, equippedArmor: choice?.armor ?? previousSheet?.equippedArmor,
            species: species.slice(0, 80), background: background.slice(0, 80), notes: notes.slice(0, 5000),
            weapon: weapon && (s.role === 'player' ? startingWeapon
              : { name: weapon.name.trim().slice(0, 80), ability: weapon.ability,
                dice: weapon.dice.trim(), proficient: weapon.proficient === true }) };
          token.name = token.sheet.characterName || token.name;
          token.needsSheet = false;
          if (token.sheet.progression) {
            const progress = token.sheet.progression;
            if (previousSheet && previousSheet.level !== effectiveLevel) {
              progress.xp = Math.max(progress.xp, xpThresholds[effectiveLevel - 1]);
              delete progress.steps;
              delete progress.approved;
            }
            details.counters.xp = progress.xp;
            for (const key of magicCounters) details.counters[key] = previousSheet?.details?.counters[key] ?? 0;
            if (arcaneSubclass(details.notes.subclass)) details.slots = spellSlots(characterClass, effectiveLevel, details.notes.subclass)
              .map((total, index) => ({ total, spent: Math.min(total, details.slots[index]?.spent ?? 0) }));
          }
          this.send(s, { type: 'sheet:saved', id: token.id });
        }
        else {
          if (s.role === 'player' && token.needsSheet) {
            return this.send(s, { type: 'error', message: 'Complete a ficha antes de mover seu personagem.' });
          }
          if (token.defeated || !token.scene || !point(action.x, action.y)) return;
          const scene = table.scenes.find(entry => entry.id === token.scene);
          const turn = scene?.turn;
          if (turn && (!turn.inProgress || turn.actor !== token.id)) {
            return this.send(s, { type: 'error', message: 'Só o participante do turno atual pode se deslocar.' });
          }
          if (turn || s.role === 'player' || table.enforceWeight && (token.owner || token.handling)) {
            const speed = this.effectiveSpeed(token);
            const spent = turn ? token.movementSpent ?? 0 : 0;
            const width = scene?.calibration?.widthFeet ?? scene?.feet ?? 100;
            const height = scene?.calibration?.heightFeet ?? scene?.feet ?? 100;
            const distance = Math.hypot((action.x - token.x) * width, (action.y - token.y) * height);
            if (distance > speed - spent + 1e-6) {
              return this.send(s, { type: 'error', message: `Deslocamento disponível: ${Math.max(0, speed - spent).toFixed(1)} pés. Escolha um ponto mais próximo.` });
            }
            if (turn) token.movementSpent = spent + distance;
          }
          Object.assign(token, { x: action.x, y: action.y });
          const handled = this.groundItems.find(item => item.id === token.handling?.item && item.scene === token.scene);
          if (handled) Object.assign(handled, { x: action.x, y: action.y });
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
    this.postChat(result, msg.visibility === 'public' ? undefined
      : msg.visibility === 'private' ? ['gm', s.userId!] : ['gm']);
    if (msg.visibility === 'blind' && s.role === 'player') {
      this.postChat({ type: 'chat', from: 'Mesa', at: Date.now(), text: 'Rolagem enviada ao mestre.' }, [s.userId!]);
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
    if (!active.length || Object.keys(this.checks).length >= 50) {
      return this.send(s, { type: 'error', message: 'Selecione jogadores conectados e conclua testes pendentes.' });
    }
    const id = randomUUID();
    const name = msg.name.trim().slice(0, 100);
    if (msg.skill !== undefined && !skills.has(msg.skill) || msg.save !== undefined && (!Number.isInteger(msg.save) || msg.save < 0 || msg.save > 5)
      || msg.skill !== undefined && msg.save !== undefined) return;
    this.checks[id] = { name, dc: msg.dc, pending: active.map(session => session.userId!), skill: msg.skill, save: msg.save };
    for (const session of active) this.sendCheck(session, id, this.checks[id]);
    this.postChat({ type: 'chat', from: 'Mesa', at: Date.now(), text: `${name} (CD ${msg.dc}) solicitado para ${active.map(p => p.name).join(', ')}.` }, ['gm']);
  }

  private checkBonus(s: Session, check: NonNullable<WorldStore['data']['checks']>[string]): number | undefined {
    const sheet = !s.choosingCharacter ? this.table.tokens.find(token => token.owner === s.userId)?.sheet : undefined;
    if (!sheet) return undefined;
    const skill = check.skill ? skills.get(check.skill) : undefined;
    if (skill) return this.skillBonus(sheet, skill);
    if (check.save === undefined) return undefined;
    const proficient = sheet.details?.notes.saveProficiencies?.split(/[,;\n]/).map(ruleName).includes(ruleName(abilityNames[check.save]));
    return abilityModifier(sheet.scores[check.save]) + (proficient ? proficiencyBonus(sheet.level) : 0);
  }

  private sendCheck(s: Session, id: string, check: NonNullable<WorldStore['data']['checks']>[string]): void {
    if (!s.choosingCharacter) this.send(s, { type: 'check', id, name: check.name, bonus: this.checkBonus(s, check) });
  }

  private rollCheck(s: Session, msg: Extract<ClientMessage, { type: 'check:roll' }>): void {
    const check = typeof msg.id === 'string' && Object.hasOwn(this.checks, msg.id) ? this.checks[msg.id] : undefined;
    if (!check?.pending?.includes(s.userId!) || !Number.isInteger(msg.bonus) || Math.abs(msg.bonus) > 99
      || !rollModes.includes(msg.mode)) return;
    const { dice, die } = this.d20(msg.mode);
    const bonus = this.checkBonus(s, check) ?? msg.bonus;
    const total = die + bonus;
    check.pending = check.pending.filter(id => id !== s.userId);
    if (!check.pending.length) delete this.checks[msg.id];
    this.send(s, { type: 'check:done', id: msg.id });
    this.postChat({
      type: 'chat', from: s.name, at: Date.now(),
      text: `${check.name}: [${dice.join(', ')}] → ${die} (${bonus >= 0 ? '+' : ''}${bonus}) = ${total} — ${total >= check.dc ? 'passou' : 'falhou'}.`,
    });
  }

  private canControl(s: Session, token: Table['tokens'][number]): boolean {
    return s.role === 'gm' || (token.owner === s.userId
      && token.scene === (this.table.assignments[s.userId!] || this.table.defaultScene));
  }

  private clearTurnActor(token: Table['tokens'][number]): void {
    const scene = this.table.scenes.find(entry => entry.id === token.scene);
    if (scene?.initiative) delete scene.initiative[token.id];
    if (scene?.turn?.actor === token.id) scene.turn = { actor: null, inProgress: false, version: randomUUID() };
  }

  private inRange(observer: Table['tokens'][number], target: Table['tokens'][number], range: number): boolean {
    return range > 0 && observer.scene === target.scene
      && Math.hypot(observer.x - target.x, observer.y - target.y) <= range / 100;
  }

  private inSight(observer: Table['tokens'][number], target: Table['tokens'][number]): boolean {
    if (target.hidden || observer.scene !== target.scene) return false;
    const { visibleRange, visibleRangeY } = this.visionRanges(observer);
    return visibleRange > 0 && visibleRangeY > 0
      && Math.hypot((observer.x - target.x) * 100 / visibleRange, (observer.y - target.y) * 100 / visibleRangeY) <= 1 + 1e-9;
  }

  private visionRanges(token: Table['tokens'][number]): { visibleRange: number; visibleRangeY: number } {
    const scene = this.table.scenes.find(entry => entry.id === token.scene);
    if (!scene?.dark) return { visibleRange: token.vision ?? 150, visibleRangeY: token.vision ?? 150 };
    const range = 100 * this.darkvisionFeet(token);
    return {
      visibleRange: range / (scene.calibration?.widthFeet ?? scene.feet ?? 100),
      visibleRangeY: range / (scene.calibration?.heightFeet ?? scene.feet ?? 100),
    };
  }

  private darkvisionFeet(token: Table['tokens'][number]): number {
    if (token.darkvisionFeet !== undefined) return token.darkvisionFeet;
    const monster = getMonster(token.monsterId);
    return monster ? Number(monster.senses.match(/Darkvision (\d+)/i)?.[1] ?? 0)
      : speciesDarkvision(token.sheet?.species ?? '') + (token.sheet && token.sheet.level >= 3 && token.sheet.details?.notes.subclass === 'Gloom Stalker' ? 60 : 0);
  }

  private visibleToPlayer(s: Session, token: Table['tokens'][number]): boolean {
    return token.owner === s.userId || (!token.hidden
      && this.table.tokens.some(observer => observer.owner === s.userId && this.inSight(observer, token)));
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
    this.sendTokenRoll(token, result);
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
    if (msg.target && (!target || (s.role !== 'gm' && !this.inSight(token, target)))) return this.deny(s);
    const { weapon, scores, level } = token.sheet;
    const damage = this.damageDice(weapon.dice);
    if (!damage) return;
    const { dice, die } = this.d20(msg.mode);
    const modifier = abilityModifier(scores[weapon.ability]);
    const total = die + modifier + (weapon.proficient ? proficiencyBonus(level) : 0);
    const critical = die >= (token.sheet.details?.notes.subclass === 'Champion' && token.sheet.level >= 3
      ? token.sheet.level >= 15 ? 18 : 19 : 20);
    const hit = critical ? 'acerto crítico' : die === 1 ? 'erro' : target?.sheet
      ? (total >= target.sheet.armor ? 'acerto' : 'erro') : 'aguardando decisão do mestre';
    const damageRoll = Array.from({ length: damage.count * (critical ? 2 : 1) }, () => randomInt(1, damage.sides + 1));
    const damageTotal = Math.max(0, damageRoll.reduce((sum, value) => sum + value, modifier));
    const result: ServerMessage = { type: 'chat', from: token.name, at: Date.now(),
      text: `${weapon.name}${target ? ' → ' + target.name : ''}: ataque [${dice.join(', ')}] = ${total} (${hit}). Dano [${damageRoll.join(', ')}] = ${damageTotal}.` };
    this.sendTokenRoll(token, result, target);
  }

  private sendTokenRoll(token: Table['tokens'][number], result: ChatMessage, target?: Table['tokens'][number]): void {
    const recipients = ['gm'];
    for (const s of this.sessions) {
      if (s.role === 'player' && s.userId && (this.table.assignments[s.userId] ?? this.table.defaultScene) === token.scene
        && this.visibleToPlayer(s, token) && (!target || this.visibleToPlayer(s, target))) recipients.push(s.userId);
    }
    this.postChat(result, recipients);
  }

  private rollPower(s: Session, msg: Extract<ClientMessage, { type: 'power:use' }>): void {
    const token = this.table.tokens.find(entry => entry.id === msg.id);
    if (!token?.sheet || !this.canControl(s, token)) return this.deny(s);
    const sheet = token.sheet;
    const entry = this.classOf(sheet);
    const spell = powers.find(power => power.id === msg.power && power.spell);
    const cast = spell && availableCasts(sheet, entry, spell).find(option => isMatchingCast(option, msg.cast));
    if (spell && !cast) return this.send(s, { type: 'error', message: 'A forma escolhida para conjurar não está disponível. Confira a preparação e os espaços restantes.' });
    const turn = this.table.scenes.find(scene => scene.id === token.scene)?.turn;
    const turnVersion = turn?.inProgress ? turn.version : undefined;
    if (cast?.mode === 'slot' && turnVersion && token.lastSpellSlotTurn === turnVersion) {
      return this.send(s, { type: 'error', message: 'Você já gastou um espaço para conjurar neste turno.' });
    }
    const result = usePower(sheet, msg.power, cast && 'circle' in cast ? cast.circle : undefined, cast?.mode === 'ritual');
    if (!result) return this.deny(s);
    const details = this.detailsFor(sheet);
    let spent = false;
    let label = '';
    if (cast && 'circle' in cast) {
      label = cast.mode === 'arcanum' ? `Arcano Místico de ${cast.circle}º círculo`
        : `${entry?.english === 'Warlock' ? 'Magia de Pacto' : 'Espaço'} de ${cast.circle}º círculo`;
      if (cast.mode === 'slot') {
        const old = details.slots[cast.circle - 1];
        details.slots[cast.circle - 1] = { total: spellSlots(entry, sheet.level, details.notes.subclass ?? '')[cast.circle - 1], spent: (old?.spent ?? 0) + 1 };
        token.lastSpellSlotTurn = turnVersion;
      } else details.counters['arcanum' + cast.circle] = 1;
      spent = true;
    } else if (cast?.mode === 'ritual') label = 'Ritual · +10 minutos · sem gastar espaço';
    else if (cast?.mode === 'cantrip') label = 'Truque · sem gastar espaço';
    if (msg.power === 'second-wind') {
      const used = details.counters.secondWindSpent ?? 0;
      if (used >= secondWindUses(sheet.level)) return this.send(s, { type: 'error', message: 'Você já gastou todos os usos de Second Wind.' });
      details.counters.secondWindSpent = used + 1;
      spent = true;
    }
    this.sendTokenRoll(token, { type: 'chat', from: token.name, at: Date.now(), text: label ? `${result} [${label}]` : result });
    if (spent) {
      for (const session of this.sessions) if (session.userId) this.sendTable(session);
    }
  }

  private restMagic(s: Session, msg: Extract<ClientMessage, { type: 'magic:rest' }>): void {
    if (s.role !== 'gm') return this.deny(s);
    const token = this.characters.find(entry => entry.id === msg.id);
    if (!token?.sheet || !['short', 'long'].includes(msg.rest)) return;
    const sheet = token.sheet;
    const entry = this.classOf(sheet);
    const details = this.detailsFor(sheet);
    const counters = details.counters;
    const recovery = msg.recovery ?? [];
    if (!Array.isArray(recovery) || recovery.length > 9) return;
    if (recovery.length) {
      const eligible = entry?.english === 'Wizard' || details.notes.subclass === 'Circle of the Land' && sheet.level >= 6;
      const valid = msg.rest === 'short' && eligible && !counters.slotRecovery
        && recovery.every(circle => Number.isInteger(circle) && circle >= 1 && circle <= 5)
        && recovery.reduce((sum, circle) => sum + circle, 0) <= Math.ceil(sheet.level / 2)
        && recovery.every(circle => recovery.filter(value => value === circle).length <= (details.slots[circle - 1]?.spent ?? 0));
      if (!valid) return this.send(s, { type: 'error', message: 'Recuperação inválida. Escolha somente espaços gastos até o 5º círculo, respeitando metade do nível, arredondada para cima.' });
      for (const circle of recovery) details.slots[circle - 1].spent--;
      counters.slotRecovery = 1;
    }
    if (msg.rest === 'long' || entry?.english === 'Warlock') details.slots.forEach(slot => { slot.spent = 0; });
    if (msg.rest === 'long') for (const key of magicCounters) counters[key] = 0;
    this.postChat({ type: 'chat', from: 'Mesa', at: Date.now(), text: `${token.name} concluiu um Descanso ${msg.rest === 'long' ? 'Longo' : 'Curto'} para recuperação de magia.` }, ['gm', token.owner]);
    this.syncProgression();
  }

  private magicalCunning(s: Session, id: string): void {
    if (s.role !== 'gm') return this.deny(s);
    const token = this.characters.find(character => character.id === id);
    const sheet = token?.sheet;
    if (!sheet || ruleName(sheet.className) !== 'bruxo' || sheet.level < 2) return;
    const entry = this.classOf(sheet);
    const details = this.detailsFor(sheet);
    const index = (entry?.rows[sheet.level - 1]?.pactCircle ?? 0) - 1;
    const slot = details.slots[index];
    if (details.counters.magicalCunning || !slot?.spent) return this.send(s, { type: 'error', message: 'Astúcia Mágica indisponível ou sem espaços de pacto gastos.' });
    const recovered = Math.min(slot.spent, sheet.level >= 20 ? slot.total : Math.ceil(slot.total / 2));
    slot.spent -= recovered;
    details.counters.magicalCunning = 1;
    this.postChat({ type: 'chat', from: 'Mesa', at: Date.now(), text: `${token.name} concluiu o rito de 1 minuto de Astúcia Mágica e recuperou ${recovered} espaço(s) de pacto.` }, ['gm', token.owner]);
    this.syncProgression();
  }

  private rollSkill(s: Session, msg: Extract<ClientMessage, { type: 'skill:roll' }>): void {
    const token = this.table.tokens.find(entry => entry.id === msg.id);
    const skill = skills.get(msg.skill) ?? [...skills.values()].find(entry => entry.legacy === msg.skill);
    if (!token?.sheet || !this.canControl(s, token) || !skill) return this.deny(s);
    const sheet = token.sheet;
    const modifier = this.skillBonus(sheet, skill);
    const die = randomInt(1, 21);
    this.sendTokenRoll(token, { type: 'chat', from: token.name, at: Date.now(),
      text: `${skill.legacy}: d20 (${die}) ${modifier >= 0 ? '+' : '−'} ${Math.abs(modifier)} = ${die + modifier}.` });
  }

  private skillBonus(sheet: NonNullable<Token['sheet']>, skill: { name: string; legacy: string; ability: number }): number {
    const proficient = sheet.skills?.split(/[,;\n]/).map(ruleName)
      .some(name => name === ruleName(skill.name) || name === ruleName(skill.legacy));
    const rank = proficient ? (progressionExpertise(sheet).includes(skill.name) ? 2 : 1) : 0;
    return abilityModifier(sheet.scores[skill.ability]) + rank * proficiencyBonus(sheet.level)
      + (!rank && ruleName(sheet.className) === 'bardo' && sheet.level >= 2 ? Math.floor(proficiencyBonus(sheet.level) / 2) : 0);
  }

  private rollMonster(s: Session, msg: Extract<ClientMessage, { type: 'monster:roll' }>): void {
    if (s.role !== 'gm' || !Number.isInteger(msg.action)) return this.deny(s);
    const token = this.table.tokens.find(entry => entry.id === msg.id);
    const action = getMonster(token?.monsterId)?.actions[msg.action];
    if (!token || token.defeated || !action) return;
    const target = this.table.tokens.find(entry => entry.id === msg.target && entry.scene === token.scene);
    if (msg.target && !target) return;
    const body = action.description.replace(/−/g, '-');
    const attack = body.match(/Attack Roll: ([+-]\d+)/i);
    const hitDice = body.match(/Hit: \d+ \((\d+d\d+)(?:\s*([+-])\s*(\d+))?\)/i);
    const die = attack ? randomInt(1, 21) : 0;
    const total = die + Number(attack?.[1] ?? 0);
    const critical = die === 20;
    const hit = critical ? 'acerto crítico' : die === 1 ? 'erro' : target?.sheet
      ? (total >= target.sheet.armor ? 'acerto' : 'erro') : 'aguardando decisão do mestre';
    const spec = hitDice ? this.damageDice(hitDice[1]) : undefined;
    const modifier = Number(hitDice?.[3] ?? 0) * (hitDice?.[2] === '-' ? -1 : 1);
    const damage = spec ? Array.from({ length: spec.count * (critical ? 2 : 1) }, () => randomInt(1, spec.sides + 1))
      .reduce((sum, result) => sum + result, modifier) : undefined;
    const result = attack ? `Ataque d20 (${die}) = ${total} (${hit}).${damage === undefined ? '' : ` Dano principal: ${Math.max(0, damage)} se acertar.`}`
      : 'Ação declarada. Confira os alvos, efeitos e salvaguardas na ficha.';
    this.sendTokenRoll(token, { type: 'chat', from: token.name, at: Date.now(), text: `${action.name}: ${result}` }, target);
  }

  private sheetDetails(raw: unknown, className: string, level: number) {
    const details = isObj(raw) ? raw : {};
    const notes = isObj(details.notes) ? details.notes : {};
    const counters = isObj(details.counters) ? details.counters : {};
    const number = (value: unknown, max: number) => typeof value === 'number' && Number.isInteger(value)
      ? Math.max(0, Math.min(max, value)) : 0;
    const textFields = ['subclass', 'size', 'saveProficiencies', 'armorTraining', 'weapons', 'tools', 'traits',
      'appearance', 'story', 'equipment', 'attunement', 'spellAbility'];
    const numberFields = ['xp', 'tempHp', 'hitDiceSpent', 'deathSuccess', 'deathFailure', 'secondWindSpent', 'cp', 'sp', 'ep', 'gp', 'pp', ...magicCounters];
    const classEntry = reference.classes.find(entry => ruleName(entry.name) === ruleName(className));
    const totals = spellSlots(classEntry, level, typeof notes.subclass === 'string' ? notes.subclass : '');
    const rawSlots: unknown[] = Array.isArray(details.slots) ? details.slots : [];
    return {
      notes: Object.fromEntries(textFields.map(key => [key, typeof notes[key] === 'string' ? notes[key].slice(0, 2000) : ''])),
      counters: Object.fromEntries(numberFields.map(key => [key, number(counters[key],
        key.startsWith('death') ? 3 : key === 'hitDiceSpent' ? level : key === 'secondWindSpent' ? secondWindUses(level) : 9_999_999)])),
      inspiration: details.inspiration === true, shield: details.shield === true,
      slots: Array.from({ length: 9 }, (_, index) => {
        const total = totals[index];
        const slot = rawSlots[index];
        return { total, spent: isObj(slot) ? number(slot.spent, total) : 0 };
      }),
    };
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
    return Object.values(this.store.data.users).map(({ id, name, role }) => ({ id, name, role, online: online.has(id) }));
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

  private postChat(message: ChatMessage, recipients?: string[]): void {
    (this.store.data.chat ??= []).push({ message, recipients });
    this.store.save();
    for (const session of this.sessions) {
      if (session.userId && (!recipients || recipients.includes(session.userId))) this.send(session, message);
    }
  }

  private send(s: Session, msg: ServerMessage): void {
    if (s.ws.readyState === WebSocket.OPEN) s.ws.send(JSON.stringify(msg));
  }

  private deny(s: Session): void { this.send(s, { type: 'error', message: 'Apenas o mestre pode fazer isso.' }); }
}
