import type { CampaignInfo, ChatMessage, ClientMessage, Monster, Power, Role, RuleFeature, RulesReference, Scene, ServerMessage, Sheet, SheetDetails, Table, TableAction, Token, UserInfo } from '../shared/protocol';
import { alignments, armorCatalog, armorClass, backgrounds, classTraining, commonLanguages, creationIssues, expertiseCount,
  catalogWeapon, fightingStyles, increaseChoices, initialHp, originFeats, pointBudget, pointCosts, pointsSpent, secondWindUses, speciesSkills, standardScores, startingSpeed, styleAvailable, toolChoices, weaponNames } from '../shared/creation.js';
import type { CreationChoices } from '../shared/creation.js';
import { additionalStyleAtStart, arcaneSubclass, availableCasts, canonicalSubclass, classSubclasses, grantedSubclassSpell, isArcanum, levelRequirements, progressionExpertise, sheetXp, spellAvailable, spellLimits, spellSlots, startingAdvancement, subclassLabel, subclassSpellNames, xpLevel, xpThresholds } from '../shared/progression.js';
import type { LevelChoices } from '../shared/progression.js';
import { carriedGrams, carriedStacks, creatureSizes, denominations, groundInteractionFeet, inventoryActions, isCoin, itemWeights, loadLimits, starterItems, startingSizes } from '../shared/inventory.js';
import type { GroundItem, InventoryAction, ItemSpec } from '../shared/inventory.js';

// Mantenha em sincronia com src/shared/protocol.ts (o renderer só importa tipos).
const PROTOCOL_VERSION = 9;

interface VttApi {
  addresses(): Promise<{ iface: string; address: string; kind: string }[]>;
  playerDeviceKey(legacyKey: string | null): Promise<string>;
  worlds(): Promise<CampaignInfo[]>;
  deleteWorld(id: string): Promise<void>;
  startHost(opts: { port: number; worldName: string; worldId: string }): Promise<{ port: number; gmToken: string; worldId: string }>;
  stopHost(): Promise<void>;
  version(): Promise<string>;
  onUpdate(cb: (s: UpdateStatus) => void): void;
}
interface UpdateStatus { state: 'checking' | 'available' | 'downloading' | 'downloaded' | 'none' | 'dev' | 'error'; version?: string; percent?: number }
interface RoomInfo { role: Role; worldName: string; users: UserInfo[]; chatHistory: ChatMessage[] }
declare global { interface Window { vtt: VttApi } }

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const nameInput = $<HTMLInputElement>('name');
let sock: WebSocket | null = null;
let hosting = false;
let leaving = false;
let homeBusy = false;
let campaigns: CampaignInfo[] = [];
let updateLock = true; // botões travados enquanto verifica/baixa atualização
let table: Table | undefined;
let users: UserInfo[] = [];
let userId = '';
let activeMap = '';
let selectedToken = '';
let sheetToken = '';
let powers: Power[] = [];
let skills: string[] = [];
let monsters: Pick<Monster, 'id' | 'name' | 'cr' | 'armor' | 'hp'>[] = [];
let skillDetails: Record<string, string> = {};
let skillAliases: Record<string, string> = {};
let skillLabels: Record<string, string> = {};
const canonicalSkill = (name: string) => skillAliases[normalizeRule(name)] ?? skills.find(skill => normalizeRule(skill) === normalizeRule(name)) ?? name.trim();
const skillLabel = (name: string) => skillLabels[canonicalSkill(name)] ?? name.trim();
let reference: RulesReference | undefined;
const promptedSheets = new Set<string>();
let placement: 'spawn' | 'transfer' | 'calibrate' | 'inventory' | undefined;
let groundPlacement: { item: ItemSpec; quantity: number } | undefined;
let calibrationStart: { x: number; y: number } | undefined;
const feetFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const sceneImages = new Map<string, string>();

function setBusy(busy: boolean): void {
  homeBusy = busy;
  ($('host') as HTMLButtonElement).disabled = homeBusy || updateLock;
  ($('join') as HTMLButtonElement).disabled = homeBusy || updateLock;
  updateCampaignControls();
}

async function connect(host: string, port: number, name: string, gmToken?: string): Promise<RoomInfo> {
  const userKey = gmToken ? '' : await window.vtt.playerDeviceKey(localStorage.getItem('vtt.userKey'));
  const recoveryCode = gmToken ? undefined : $<HTMLInputElement>('recovery-code').value.trim() || undefined;
  return new Promise((resolve, reject) => {
    let ws: WebSocket;
    try { ws = new WebSocket(`ws://${host}:${port}`); }
    catch { reject(new Error('Endereço ou porta inválidos. Confira os dados do mestre.')); return; }
    let welcomed = false;
    const timer = setTimeout(() => { ws.close(); reject(new Error('Tempo esgotado. Confira o IP, a porta e se o Radmin está conectado.')); }, 8000);
    const hello: ClientMessage = { type: 'hello', protocol: PROTOCOL_VERSION, name, userKey, gmToken, recoveryCode };
    ws.onopen = () => ws.send(JSON.stringify(hello));
    ws.onmessage = ev => {
      const msg = JSON.parse(ev.data) as ServerMessage;
      if (!welcomed) {
        if (msg.type === 'welcome') { welcomed = true; clearTimeout(timer); sock = ws; userId = msg.userId; resolve({ role: msg.role, worldName: msg.world.name, users: msg.world.users, chatHistory: msg.chatHistory ?? [] }); }
        else if (msg.type === 'error') { clearTimeout(timer); reject(new Error(msg.message)); }
        return;
      }
      onMessage(msg);
    };
    ws.onclose = () => { clearTimeout(timer); if (!welcomed) reject(new Error('Não foi possível conectar.')); else if (sock === ws && !leaving) void onDisconnected(); };
  });
}

// ---------- sala ----------
function renderUsers(users: UserInfo[]): void {
  const ul = $('users'); ul.textContent = '';
  for (const u of users) {
    const li = document.createElement('li');
    li.className = u.online ? 'online' : '';
    li.textContent = u.name + (u.role === 'gm' ? ' (Mestre)' : '');
    ul.appendChild(li);
  }
  if (!hosting) return;
  const players = users.filter(user => user.role === 'player');
  const recoveryPlayer = $<HTMLSelectElement>('recovery-player');
  const previousRecovery = recoveryPlayer.value;
  const offline = players.filter(player => !player.online);
  recoveryPlayer.replaceChildren(...offline.map(player => new Option(player.name, player.id)));
  if (offline.some(player => player.id === previousRecovery)) recoveryPlayer.value = previousRecovery;
  ($<HTMLButtonElement>('issue-recovery')).disabled = !offline.length;
  const transfer = $<HTMLSelectElement>('transfer-users');
  const selected = new Set(Array.from(transfer.selectedOptions, option => option.value));
  transfer.replaceChildren(new Option('Todos', '*'), ...players.map(user => new Option(user.name, user.id)));
  for (const option of Array.from(transfer.options)) option.selected = selected.has(option.value);
  const owner = $<HTMLSelectElement>('token-owner');
  const previousOwner = owner.value;
  owner.replaceChildren(new Option('Mestre', ''), ...players.map(user => new Option(user.name, user.id)));
  owner.value = players.some(player => player.id === previousOwner) ? previousOwner : '';
}

function log(text: string, cls = ''): void {
  const p = document.createElement('p');
  p.className = cls; p.textContent = text;
  const el = $('log'); el.appendChild(p); el.scrollTop = el.scrollHeight;
}

function onMessage(msg: ServerMessage): void {
  switch (msg.type) {
    case 'character:list': {
      const dialog = $<HTMLDialogElement>('character-dialog');
      $('character-list').replaceChildren(...msg.characters.map(character => {
        const row = document.createElement('p');
        const button = document.createElement('button');
        button.textContent = character.needsSheet ? `${character.name} · Criar ficha` : character.name;
        button.onclick = () => send({ type: 'character:select', id: character.id });
        row.append(button);
        return row;
      }));
      $('character-notice').textContent = msg.notice ?? (msg.pending ? 'Pedido enviado. Aguardando aprovação do mestre.' : '');
      $<HTMLButtonElement>('request-character').disabled = msg.pending;
      if (!dialog.open) dialog.showModal();
      break;
    }
    case 'character:selected': $<HTMLDialogElement>('character-dialog').close(); break;
    case 'sheet:saved':
      if (msg.id === sheetToken && sheetSaveTimer !== undefined) sheetDialog.close();
      break;
    case 'character:requests':
      $('character-requests').hidden = !msg.requests.length;
      updateGmCount('players', msg.requests.length);
      $('character-request-list').replaceChildren(...msg.requests.map(request => {
        const row = document.createElement('p');
        row.textContent = request.name + ' ';
        for (const approved of [true, false]) {
          const button = document.createElement('button');
          button.textContent = approved ? 'Aprovar' : 'Recusar';
          button.onclick = () => send({ type: 'character:decide', userId: request.id, approved });
          row.append(button, ' ');
        }
        return row;
      }));
      break;
    case 'recovery:code':
      if (!hosting) break;
      $('recovery-description').textContent = `Código para ${msg.name}, válido até ${new Date(msg.expiresAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
      $<HTMLInputElement>('issued-code').value = msg.code;
      $('recovery-result').hidden = false;
      break;
    case 'users': users = msg.users; renderUsers(users); renderTable(); break;
    case 'table':
      table = msg.table;
      if (hosting) {
        const sceneIds = new Set(table.scenes.map(scene => scene.id));
        for (const id of sceneImages.keys()) if (!sceneIds.has(id)) sceneImages.delete(id);
      }
      for (const scene of table.scenes) if (scene.image) sceneImages.set(scene.id, scene.image);
      renderTable();
      break;
    case 'powers':
      powers = msg.powers;
      skills = msg.skills ?? [];
      skillDetails = msg.skillDetails ?? {};
      skillAliases = msg.skillAliases ?? {};
      skillLabels = msg.skillLabels ?? {};
      reference = msg.reference;
      const options = (names: string[]) => names.map(name => new Option(name, name));
      $('srd-classes').replaceChildren(...options(reference?.classes.map(entry => entry.name) ?? []));
      $('srd-species').replaceChildren(...options([...(reference?.species.map(entry => entry.name) ?? []), 'Elfo Drow', 'Elfo da Floresta']));
      $('srd-backgrounds').replaceChildren(...options(Object.keys(backgrounds).sort((a, b) => a.localeCompare(b, 'pt-BR'))));
      $('alignments').replaceChildren(...options(alignments));
      $('check-stat').replaceChildren(new Option('Modificador manual', ''), ...skills.map(skill => new Option(skillLabel(skill), 'skill:' + skill)),
        ...abilities.map((ability, index) => new Option('Salvaguarda de ' + ability, 'save:' + index)));
      renderCatalog();
      renderTable();
      break;
    case 'monsters': monsters = msg.monsters; renderMonsterOptions(); break;
    case 'check': showCheck(msg.id, msg.name, msg.bonus); break;
    case 'check:done': document.getElementById('check-' + msg.id)?.remove(); break;
    case 'chat': log(`${msg.from}: ${msg.text}`); break;
    case 'chat:clear': $('log').replaceChildren(); break;
    case 'error':
      log(msg.message, 'sys');
      if (awaitingAttributeRoll) {
        awaitingAttributeRoll = false;
        renderAttributeChoices();
        showSheetIssues([{ message: msg.message }]);
      }
      if ($<HTMLDialogElement>('level-dialog').open) $('level-error').textContent = msg.message;
      if (sheetSaveTimer !== undefined) {
        finishSheetSave();
        showSheetIssues([{ message: msg.message }]);
      }
      break;
    // doc:upsert / doc:delete: serão tratados quando existirem fichas, cenas, etc.
  }
}

async function onDisconnected(): Promise<void> {
  sock = null;
  if (hosting) {
    try { await window.vtt.stopHost(); hosting = false; }
    catch (error) { log(errorMessage(error), 'sys'); return; }
  }
  showHome('Conexão encerrada.');
}

async function showRoom(info: RoomInfo): Promise<void> {
  $('home').hidden = true; $('room').hidden = false;
  $('room-title').textContent = info.worldName;
  $('rules-catalog').hidden = info.role !== 'gm';
  $('role-badge').textContent = info.role === 'gm' ? 'Mestre' : 'Jogador';
  const history = document.createDocumentFragment();
  for (const message of info.chatHistory) {
    const row = document.createElement('p');
    row.textContent = `${message.from}: ${message.text}`;
    history.append(row);
  }
  const chat = $('log');
  chat.replaceChildren(history);
  chat.scrollTop = chat.scrollHeight;
  users = info.users;
  $('gm-tools').hidden = info.role !== 'gm';
  $('gm-menu').hidden = info.role !== 'gm';
  $('room').classList.toggle('gm-room', info.role === 'gm');
  if (info.role === 'gm') $('gm-roster').append($('room-roster'));
  else $('player-sheet-panel').after($('room-roster'));
  setGmPanel(info.role === 'gm' ? 'maps' : '');
  renderUsers(info.users);
  const share = $('share'); share.hidden = !hosting;
  if (hosting) {
    const addrs = await window.vtt.addresses();
    const port = $<HTMLInputElement>('host-port').value;
    share.textContent = 'Passe para os jogadores: ';
    addrs.forEach((a, i) => {
      if (i) share.append(' · ');
      const code = document.createElement('code'); code.textContent = `${a.address}:${port}`;
      share.append(code, ` (${a.kind})`);
    });
  }
}

function showHome(error = ''): void {
  selectedGroundItem = '';
  setSidebarReading(false);
  setGmPanel('');
  $('gm-menu').hidden = true;
  $('room').classList.remove('gm-room');
  updateGmCount('players', 0);
  updateGmCount('inventory', 0);
  const panel = $('player-sheet-panel');
  panel.hidden = true;
  panel.replaceChildren();
  delete panel.dataset.sheet;
  delete panel.dataset.section;
  $<HTMLDialogElement>('level-dialog').close();
  levelFormKey = '';
  lastLevelPrompt = '';
  $<HTMLDialogElement>('character-dialog').close();
  $('character-requests').hidden = true;
  $('character-request-list').replaceChildren();
  $('recovery-result').hidden = true;
  $<HTMLInputElement>('issued-code').value = '';
  $<HTMLDialogElement>('sheet-dialog').close();
  table = undefined;
  powers = [];
  skills = [];
  monsters = [];
  renderMonsterOptions();
  skillDetails = {};
  skillAliases = {};
  skillLabels = {};
  reference = undefined;
  $<HTMLDetailsElement>('rules-catalog').open = false;
  $('catalog-results').replaceChildren();
  promptedSheets.clear();
  delete $('power-bar').dataset.actor;
  activeMap = '';
  selectedToken = '';
  placement = undefined;
  sceneImages.clear();
  $('checks').replaceChildren();
  $<HTMLTextAreaElement>('notes').value = '';
  delete $('notes').dataset.saved;
  $('room').hidden = true; $('home').hidden = false;
  $('home-error').textContent = error;
  setBusy(false);
  void loadWorlds(localStorage.getItem('vtt.lastWorld') ?? undefined);
}

const worldSelect = $<HTMLSelectElement>('worlds');
worldSelect.onchange = updateCampaignControls;

function updateCampaignControls(): void {
  const selected = campaigns.find(world => world.id === worldSelect.value);
  $('world-field').hidden = worldSelect.value !== '';
  const remove = $<HTMLButtonElement>('delete-world');
  remove.disabled = homeBusy || updateLock || !selected?.saved;
  remove.textContent = selected?.preset ? 'Excluir progresso' : 'Excluir campanha';
}

async function loadWorlds(preferred?: string): Promise<void> {
  try {
    const previous = preferred ?? worldSelect.value;
    campaigns = await window.vtt.worlds();
    worldSelect.replaceChildren(...campaigns.map(world => new Option(world.name, world.id)), new Option('+ Nova campanha', ''));
    if (Array.from(worldSelect.options).some(option => option.value === previous)) worldSelect.value = previous;
    updateCampaignControls();
  } catch (error) {
    console.error('Falha ao listar campanhas:', error);
    if (!$('home-error').textContent) $('home-error').textContent = 'Não foi possível carregar a lista de campanhas.';
  }
}

function errorMessage(error: unknown): string {
  return (error as Error).message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '');
}

$('delete-world').onclick = async () => {
  const world = campaigns.find(entry => entry.saved && entry.id === worldSelect.value);
  if (!world) return;
  const prompt = world.preset ? `Excluir o progresso de “${world.name}”? A aventura fica disponível para começar do zero.`
    : `Excluir a campanha “${world.name}” e todo o progresso dela?`;
  if (!window.confirm(prompt + '\n\nO arquivo salvo será movido para a Lixeira do Windows.')) return;
  $('home-error').textContent = '';
  setBusy(true);
  try {
    await window.vtt.deleteWorld(world.id);
    if (localStorage.getItem('vtt.lastWorld') === world.id) localStorage.removeItem('vtt.lastWorld');
    await loadWorlds();
  } catch (error) { $('home-error').textContent = errorMessage(error); }
  finally { setBusy(false); }
};

// ---------- ações ----------
function requireName(): string | null {
  const n = nameInput.value.trim();
  if (!n) { $('home-error').textContent = 'Informe seu nome.'; return null; }
  localStorage.setItem('vtt.name', n);
  return n;
}

async function run(btn: HTMLButtonElement, fn: () => Promise<void>): Promise<void> {
  $('home-error').textContent = '';
  setBusy(true);
  try { await fn(); } catch (e) {
    if (hosting) {
      try { await window.vtt.stopHost(); hosting = false; }
      catch (error) { showHome(errorMessage(error)); return; }
    }
    showHome(errorMessage(e));
  }
}

$('host').onclick = () => {
  const name = requireName(); if (!name) return;
  void run($('host') as HTMLButtonElement, async () => {
    const port = Number($<HTMLInputElement>('host-port').value);
    const info = await window.vtt.startHost({ port, worldName: $<HTMLInputElement>('world').value, worldId: worldSelect.value });
    hosting = true;
    const room = await connect('127.0.0.1', info.port, name, info.gmToken);
    localStorage.setItem('vtt.lastWorld', info.worldId);
    await showRoom(room);
  });
};

$('join').onclick = () => {
  const name = requireName(); if (!name) return;
  void run($('join') as HTMLButtonElement, async () => {
    const ip = $<HTMLInputElement>('ip').value.trim();
    if (!ip) throw new Error('Informe o IP do mestre.');
    hosting = false;
    await showRoom(await connect(ip, Number($<HTMLInputElement>('join-port').value), name));
    $<HTMLInputElement>('recovery-code').value = '';
  });
};

$('leave').onclick = async () => {
  if (leaving) return;
  leaving = true;
  try {
    if (hosting) await window.vtt.stopHost();
    hosting = false;
    sock?.close(); sock = null;
    showHome();
  } catch (error) { log(errorMessage(error), 'sys'); }
  finally { leaving = false; }
};
$('leave-character').onclick = () => $('leave').click();
$('character-dialog').addEventListener('cancel', event => event.preventDefault());
$('request-character').onclick = () => send({ type: 'character:request' });

$<HTMLInputElement>('msg').onkeydown = ev => {
  if (ev.key !== 'Enter') return;
  const input = ev.currentTarget as HTMLInputElement;
  const text = input.value.trim();
  if (text && sock) sock.send(JSON.stringify({ type: 'chat', text } satisfies ClientMessage));
  input.value = '';
};

nameInput.value = localStorage.getItem('vtt.name') ?? '';

// ---------- atualização automática ----------
function unlock(): void { updateLock = false; $('update').hidden = true; setBusy(false); }

window.vtt.onUpdate(s => {
  const el = $('update');
  switch (s.state) {
    case 'checking': el.hidden = false; el.textContent = 'Verificando atualizações...'; break;
    case 'available': el.hidden = false; el.textContent = `Baixando a versão ${s.version}...`; break;
    case 'downloading': el.hidden = false; el.textContent = `Baixando atualização: ${Math.round(s.percent ?? 0)}%`; break;
    case 'downloaded': el.hidden = false; el.textContent = `Versão ${s.version} pronta. Reiniciando...`; break;
    default: unlock(); // none, dev, error
  }
});

$('issue-recovery').addEventListener('click', () => {
  const userId = $<HTMLSelectElement>('recovery-player').value;
  if (userId) send({ type: 'recovery:issue', userId });
});

function send(message: ClientMessage): void {
  if (sock?.readyState === WebSocket.OPEN) sock.send(JSON.stringify(message));
}

function act(action: TableAction): void { send({ type: 'table', action }); }

const xpCharacter = $<HTMLSelectElement>('xp-character');
const xpMonster = $<HTMLSelectElement>('xp-monster');
const xpRecipients = $<HTMLSelectElement>('xp-recipients');
const xpLair = $<HTMLInputElement>('xp-lair');
const levelDialog = $<HTMLDialogElement>('level-dialog');
const levelForm = $<HTMLFormElement>('level-form');
let levelFormKey = '';
let lastLevelPrompt = '';
const characterTokens = () => [...(table?.tokens ?? []), ...(table?.archivedCharacters ?? [])].filter(token => token.owner && token.sheet);
const xpCreature = () => table?.tokens.find(token => token.id === xpMonster.value);
const xpTarget = () => characterTokens().find(token => token.id === xpCharacter.value);
const ownedCharacter = () => table?.tokens.find(token => token.owner === userId && token.sheet);
function updateOptions(select: HTMLSelectElement, options: { id: string; name: string }[], placeholder?: string): void {
  const key = JSON.stringify(options);
  if (select.dataset.options === key) return;
  select.dataset.options = key;
  const selected = new Set(Array.from(select.selectedOptions, option => option.value));
  select.replaceChildren(...(placeholder ? [new Option(placeholder, '')] : []), ...options.map(entry => new Option(entry.name, entry.id)));
  for (const option of Array.from(select.options)) if (selected.has(option.value)) option.selected = true;
}

const gmButtons = Array.from($('gm-menu').querySelectorAll<HTMLButtonElement>('button[data-gm-panel]'));
const gmPanels = Array.from($('gm-tools').querySelectorAll<HTMLElement>('.gm-panel'));
let gmPanel = '';
function setSidebarReading(expanded: boolean): void {
  $('room').classList.toggle('sidebar-reading', expanded);
  const button = $('sidebar-reading');
  button.setAttribute('aria-pressed', String(expanded));
  button.textContent = expanded ? 'Reduzir painel' : 'Alargar painel';
}
$('sidebar-reading').onclick = () => setSidebarReading(!$('room').classList.contains('sidebar-reading'));
function setGmPanel(panel: string): void {
  const button = gmButtons.find(entry => entry.dataset.gmPanel === panel);
  gmPanel = button && hosting ? panel : '';
  $('room').classList.toggle('gm-panel-open', !!gmPanel);
  $('room-sidebar').hidden = hosting && !gmPanel;
  $('gm-panel-title').textContent = gmPanel ? button?.firstChild?.textContent?.trim() ?? '' : '';
  for (const entry of gmButtons) entry.setAttribute('aria-expanded', String(entry.dataset.gmPanel === gmPanel));
  for (const entry of gmPanels) entry.hidden = entry.id !== 'gm-panel-' + gmPanel;
}
function updateGmCount(panel: string, count: number): void {
  const badge = gmButtons.find(button => button.dataset.gmPanel === panel)?.querySelector<HTMLElement>('.gm-count');
  if (!badge) return;
  badge.hidden = !count;
  badge.textContent = String(count);
}
for (const button of gmButtons) button.onclick = () => setGmPanel(button.dataset.gmPanel === gmPanel ? '' : button.dataset.gmPanel ?? '');
$('gm-panel-close').onclick = () => {
  const previous = gmButtons.find(button => button.dataset.gmPanel === gmPanel);
  setGmPanel('');
  previous?.focus();
};
$('gm-map-controls').append($('scene-vision'), $('map-calibration'), $('delete-map'));
$('gm-turn-tools').append($('turn-master'), $('turn-exit'));
$('gm-rules').append($('rules-catalog'));

const gmCharacters = () => [...(table?.tokens ?? []), ...(table?.archivedCharacters ?? [])].filter(token => token.owner);
$('gm-player-sheet').onsubmit = event => {
  event.preventDefault();
  const token = gmCharacters().find(entry => entry.id === $<HTMLSelectElement>('gm-player-character').value);
  if (!token || !hosting) return;
  if (table?.tokens.some(entry => entry.id === token.id) && token.scene) {
    activeMap = token.scene;
    selectedToken = token.id;
    placement = undefined;
    renderTable();
  }
  openSheet(token);
};
for (const rest of ['short', 'long'] as const) $('magic-' + rest + '-rest').onclick = () => {
  const token = gmCharacters().find(entry => entry.id === $<HTMLSelectElement>('gm-player-character').value);
  if (!token?.sheet) return log('Selecione um personagem com ficha.', 'sys');
  const recovery = $<HTMLInputElement>('magic-recovery');
  const circles = rest === 'short' && recovery.value.trim() ? recovery.value.split(',').map(value => Number(value.trim())) : [];
  if (circles.some(circle => !Number.isInteger(circle) || circle < 1 || circle > 5)) return log('Informe os círculos separados por vírgulas, por exemplo 1, 1.', 'sys');
  if (window.confirm(`Registrar descanso ${rest === 'long' ? 'longo' : 'curto'} para ${token.name}?`)) {
    send({ type: 'magic:rest', id: token.id, rest, recovery: circles });
  }
};
$('magic-cunning').onclick = () => {
  const token = gmCharacters().find(entry => entry.id === $<HTMLSelectElement>('gm-player-character').value);
  if (!token?.sheet || ruleKey(token.sheet.className) !== 'bruxo' || token.sheet.level < 2) return log('Selecione um Bruxo de nível 2 ou superior.', 'sys');
  if (window.confirm('Confirmar que o Bruxo concluiu o rito de 1 minuto de Astúcia Mágica?')) send({ type: 'magic:cunning', id: token.id });
};

function updateXpPreview(): void {
  const target = xpTarget();
  const sheet = target?.sheet;
  const eligible = sheet ? xpLevel(sheetXp(sheet)) : 1;
  $('xp-character-status').textContent = sheet ? `Nível ${sheet.level} · ${sheetXp(sheet)} XP${eligible > sheet.level ? ' · apto ao nível ' + eligible : ''}` : '';
  $<HTMLButtonElement>('level-approve').disabled = !sheet || eligible <= sheet.level || (sheet.progression?.approved ?? 0) >= eligible;
  const monster = xpCreature();
  const profile = monster?.monster;
  $('xp-lair-field').hidden = profile?.lairXp === undefined;
  const amount = (xpLair.checked ? profile?.lairXp : undefined) ?? profile?.xp ?? 0;
  const count = xpRecipients.selectedOptions.length;
  const share = count ? Math.floor(amount / count) : 0;
  $('xp-defeat-preview').textContent = monster ? `${amount} XP · ${count ? share + ' por personagem' + (amount % count ? ', +1 para os primeiros ' + amount % count : '') : 'selecione os participantes'}` : '';
}

function renderProgression(): void {
  if (hosting) {
    const list = characterTokens();
    updateOptions(xpCharacter, list, 'Selecione um personagem');
    updateOptions(xpRecipients, list);
    updateOptions(xpMonster, table?.tokens.filter(token => token.monsterId && !token.defeated) ?? [], 'Selecione um monstro');
    updateXpPreview();
    $('level-status').hidden = true;
    return;
  }
  const character = ownedCharacter();
  const sheet = character?.sheet;
  $('level-status').hidden = !sheet;
  if (!sheet || !character) { levelDialog.close(); return; }
  const total = sheetXp(sheet);
  const approved = (sheet.progression?.approved ?? 0) > sheet.level;
  const eligible = xpLevel(total) > sheet.level;
  const next = xpThresholds[sheet.level];
  $('level-text').textContent = `Nível ${sheet.level} · ${total} XP${approved ? ' · escolha os benefícios do próximo nível'
    : eligible ? ' · aguardando liberação do mestre' : next ? ' · próximo nível em ' + next + ' XP' : ' · nível máximo'}`;
  $('level-open').hidden = !approved;
  if (!approved) {
    lastLevelPrompt = '';
    if (levelDialog.open) levelDialog.close();
    return;
  }
  const key = `${character.id}:${sheet.level + 1}`;
  if (lastLevelPrompt !== key || levelDialog.open && levelFormKey !== key) openLevelChoices(character);
}

function openLevelChoices(token: Token): void {
  const sheet = token.sheet;
  if (!sheet || (sheet.progression?.approved ?? 0) <= sheet.level) return;
  const entry = reference?.classes.find(item => ruleKey(item.name) === ruleKey(sheet.className));
  if (!entry) return;
  const level = sheet.level + 1;
  const existing = canonicalSubclass(sheet.details?.notes.subclass ?? '');
  const initial = levelRequirements(sheet, entry, level, existing);
  const body = $('level-choices');
  levelFormKey = lastLevelPrompt = `${token.id}:${level}`;
  $('level-title').textContent = `${token.name} · nível ${level}`;
  $('level-error').textContent = '';
  body.replaceChildren();
  const auto = document.createElement('p');
  auto.textContent = `Ganhos da classe: ${entry.rows[level - 1]?.features ?? ''}.`;
  body.append(auto);
  const select = (title: string, names: string[], parent: HTMLElement, prompt = true, labelFor = (name: string) => name) => {
    const label = document.createElement('label');
    label.className = 'field';
    label.textContent = title;
    const field = document.createElement('select');
    if (prompt) { field.add(new Option('Selecione', '')); field.required = true; }
    for (const name of names) field.add(new Option(labelFor(name), name));
    label.append(field);
    parent.append(label);
    return field;
  };
  const hp = select('Ganho de PV', ['Valor fixo', `Rolar d${entry.hitDie ?? 8}`], body, false);
  const subclass = initial.subclass ? select('Subclasse', classSubclasses(entry), body, true, subclassLabel) : undefined;
  const changing = document.createElement('div');
  body.append(changing);
  let readChoices: () => LevelChoices = () => ({});
  function renderChoices(): void {
    const picked = subclass?.value ?? existing;
    const req = levelRequirements(sheet!, entry!, level, picked);
    changing.replaceChildren();
    const fixed = document.createElement('p');
    const features = entry!.abilities.filter(feature => feature.level === level && (!feature.subclass || feature.subclass === picked));
    fixed.textContent = features.map(feature => feature.name).join(' · ');
    if (features.length) changing.append(fixed);
    const trained = sheet!.skills?.split(/[,;\n]/).map(value => value.trim()).filter(value => value && !progressionExpertise(sheet!).includes(value)) ?? [];
    const expert = Array.from({ length: req.expertise }, (_, index) => select(`Especialização ${index + 1}`, trained, changing, true, skillLabel));
    const style = req.style ? select('Estilo de luta', fightingStyles.filter(value => !sheet!.talents?.split(', ').includes(value)), changing) : undefined;
    const featOptions = req.epic ? ['Boon of Combat Prowess', 'Boon of Skill', 'Boon of Speed'] : ['Aumentar atributos', ...originFeats.filter(value => value === 'Skilled' || !sheet!.talents?.split(', ').includes(value))];
    const feat = req.asi || req.epic ? select('Talento ou aumento de atributo', featOptions, changing, false) : undefined;
    const attributes = document.createElement('div');
    if (feat) changing.append(attributes);
    const increases = [0, 0, 0, 0, 0, 0];
    const updateAttributes = () => {
      increases.fill(0);
      attributes.replaceChildren();
      if (feat?.value !== 'Aumentar atributos' && !req.epic) return;
      abilities.forEach((ability, index) => {
        const cap = Math.min(req.epic ? 1 : 2, (req.epic ? 30 : 20) - sheet!.scores[index]);
        if (cap < 1) return;
        const field = select(`${ability} (${sheet!.scores[index]})`, Array.from({ length: cap + 1 }, (_, value) => String(value)), attributes, false);
        field.onchange = () => { increases[index] = Number(field.value); };
      });
    };
    if (feat) { feat.onchange = updateAttributes; updateAttributes(); }
    const granted = subclassSpellNames(picked, level).filter(name => !grantedSubclassSpell(name, existing, sheet!.level));
    if (granted.length) {
      const line = document.createElement('p');
      line.textContent = 'Magias concedidas: ' + granted.join(', ');
      changing.append(line);
    }
    const spells = powers.filter(power => !sheet!.magic?.includes(power.id) && !grantedSubclassSpell(power.name, picked, level)
      && canChooseSpell(power, sheet!.className, level, picked));
    const magicFields = ([0, 1] as const).flatMap(kind => Array.from({ length: kind ? req.spells : req.cantrips }, (_, index) => {
      const group = spells.filter(power => kind ? power.circle! > 0 && !isArcanum(entry!, power.circle ?? 0) : power.circle === 0);
      const field = select(`${kind ? 'Magia' : 'Truque'} ${index + 1}`, [], changing);
      for (const power of group) field.add(new Option(`${power.name} · ${power.circle || 'truque'}`, power.id));
      return field;
    }));
    const previousBook = sheet!.spellbook ?? (sheet!.magic ?? []).filter(id => powers.some(power => power.id === id && power.circle! > 0));
    const book = Array.from({ length: req.book }, (_, index) => {
      const field = select(`Nova magia do grimório ${index + 1}`, [], changing);
      for (const power of spells.filter(power => power.circle! > 0 && !previousBook.includes(power.id))) field.add(new Option(power.name, power.id));
      return field;
    });
    const preparation = document.createElement('fieldset');
    if (req.book) changing.append(preparation);
    const rebuildPreparation = () => {
      const checked = new Set(Array.from(preparation.querySelectorAll<HTMLInputElement>('input:checked'), input => input.value));
      const available = new Set([...previousBook, ...book.map(field => field.value).filter(Boolean)]);
      const group = document.createElement('legend');
      group.textContent = `Prepare ${Math.min(req.prepared, available.size)} magia(s) do grimório`;
      preparation.replaceChildren(group);
      for (const power of powers.filter(power => available.has(power.id))) {
        const label = document.createElement('label');
        label.className = 'field';
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.value = power.id;
        box.checked = checked.size ? checked.has(power.id) : !!sheet!.magic?.includes(power.id);
        label.append(box, ' ' + power.name);
        preparation.append(label);
      }
    };
    if (req.book) { book.forEach(field => { field.onchange = rebuildPreparation; }); rebuildPreparation(); }
    const arcanum = req.arcanum ? select(`Arcano Místico · ${req.arcanum}º círculo`, [], changing) : undefined;
    if (arcanum) for (const power of spells.filter(power => power.circle === req.arcanum)) arcanum.add(new Option(power.name, power.id));
    readChoices = () => ({ subclass: picked, hpMode: hp.selectedIndex ? 'rolled' : 'fixed', expertise: expert.map(field => field.value),
      style: style?.value, increases, feat: feat?.value === 'Aumentar atributos' ? undefined : feat?.value, magic: magicFields.map(field => field.value),
      spellbook: req.book ? book.map(field => field.value) : undefined,
      prepared: req.book ? Array.from(preparation.querySelectorAll<HTMLInputElement>('input:checked'), input => input.value) : undefined,
      arcanum: arcanum?.value });
  }
  if (subclass) subclass.onchange = renderChoices;
  renderChoices();
  levelForm.onsubmit = event => {
    event.preventDefault();
    send({ type: 'level:commit', id: token.id, level, choices: readChoices() });
  };
  if (!levelDialog.open) levelDialog.showModal();
}

xpCharacter.onchange = updateXpPreview;
xpMonster.onchange = () => { xpLair.checked = false; updateXpPreview(); };
xpRecipients.onchange = updateXpPreview;
xpLair.onchange = updateXpPreview;
$('xp-adjust').onsubmit = event => {
  event.preventDefault();
  const target = xpTarget();
  if (!target?.sheet) return;
  const amount = $<HTMLInputElement>('xp-amount').valueAsNumber;
  const level = xpLevel(Math.max(0, sheetXp(target.sheet) + amount));
  const loss = level < target.sheet.level;
  if (loss && !window.confirm(`${target.name} vai do nível ${target.sheet.level} para ${level}. O jogo reduzirá os PV máximos, espaços de magia e benefícios dos níveis perdidos. Confirma?`)) return;
  send({ type: 'xp:adjust', id: target.id, amount, reason: $<HTMLInputElement>('xp-reason').value, confirmLoss: loss });
};
$('xp-defeat').onsubmit = event => {
  event.preventDefault();
  const monster = xpCreature();
  if (!monster || !window.confirm(`Marcar ${monster.name} como derrotado? ${$('xp-defeat-preview').textContent}`)) return;
  send({ type: 'xp:defeat', id: monster.id, recipients: Array.from(xpRecipients.selectedOptions, option => option.value), lair: !$('xp-lair-field').hidden && xpLair.checked });
};
$('level-approve').onclick = () => { const target = xpTarget(); if (target) send({ type: 'level:approve', id: target.id }); };
$('level-open').onclick = () => { const target = ownedCharacter(); if (target) openLevelChoices(target); };
$('level-close').onclick = () => levelDialog.close();

function renderTable(): void {
  if (!table) return;
  renderPlayerSheet();
  renderInventoryMaster();
  syncSheetAttributeRolls();
  renderProgression();
  $('starting-level').textContent = `Nível inicial: ${table.level}`;
  $<HTMLInputElement>('level').value = String(table.level);
  const notes = $<HTMLTextAreaElement>('notes');
  if (notes.dataset.saved !== (table.notes ?? '')) {
    notes.value = table.notes ?? '';
    notes.dataset.saved = notes.value;
  }
  if (!hosting || !activeMap || (activeMap !== 'overview' && !table.scenes.some(scene => scene.id === activeMap))) {
    activeMap = table.defaultScene;
    placement = undefined;
  }
  const scene = table.scenes.find(entry => entry.id === activeMap);
  if (hosting) {
    $('gm-map-context').textContent = scene ? `Mapa aberto · ${scene.name}` : 'Abra um mapa para ajustar escala e iluminação.';
    updateOptions($<HTMLSelectElement>('gm-player-character'), gmCharacters().map(token => ({
      id: token.id, name: token.name + (token.sheet ? '' : ' · sem ficha'),
    })), 'Selecione');
  }
  $('delete-map').hidden = !hosting || !scene;
  $('move-preview').hidden = true;
  $('map-calibration').hidden = !hosting || !scene;
  const sceneSettings = $('scene-vision');
  sceneSettings.hidden = !hosting || !scene;
  if (hosting && scene) {
    const settings = `${scene.id}:${scene.feet ?? 100}:${!!scene.dark}`;
    if (sceneSettings.dataset.settings !== settings) {
      $<HTMLInputElement>('scene-feet').value = String(scene.feet ?? 100);
      $<HTMLInputElement>('scene-dark').checked = !!scene.dark;
      sceneSettings.dataset.settings = settings;
    }
    $<HTMLInputElement>('scene-feet').readOnly = !!scene.calibration;
    const scale = scene.calibration;
    $('map-scale').textContent = scale
      ? `Escala calibrada: ${feetFormat.format(scale.widthFeet)} × ${feetFormat.format(scale.heightFeet)} pés.`
      : 'Escala anterior em uso. Calibre para medir pela proporção da imagem.';
    $('cancel-calibration').hidden = placement !== 'calibrate';
    $('reset-calibration').hidden = !scale || placement === 'calibrate';
    $<HTMLInputElement>('map-baseline').readOnly = placement === 'calibrate';
    $<HTMLButtonElement>('begin-calibration').disabled = placement === 'calibrate' || !!scene.turn?.inProgress;
    $<HTMLButtonElement>('reset-calibration').disabled = !!scene.turn?.inProgress;
  }
  const tabs = $('map-tabs');
  tabs.replaceChildren();
  if (hosting) {
    for (const entry of [{ id: 'overview', name: 'Visão geral' }, ...table.scenes]) {
      const button = document.createElement('button');
      button.textContent = entry.name;
      button.setAttribute('aria-current', String(activeMap === entry.id));
      button.onclick = () => {
        activeMap = entry.id;
        placement = undefined;
        selectedToken = '';
        renderTable();
      };
      tabs.append(button);
    }
  }
  const overview = $('overview');
  overview.hidden = activeMap !== 'overview';
  overview.replaceChildren();
  if (!overview.hidden) {
    const archived = [...(table.archivedCharacters ?? []), ...table.tokens.filter(token => token.owner && !token.scene)];
    for (const token of archived) {
      const row = document.createElement('p');
      const button = document.createElement('button');
      button.textContent = `Ficha: ${token.name}`;
      button.onclick = () => openSheet(token);
      row.append(users.find(user => user.id === token.owner)?.name ?? '', ' ', button);
      overview.append(row);
    }
  }
  if (!overview.hidden) for (const entry of table.scenes) {
    const who = users.filter(user => user.role === 'player' && (table!.assignments[user.id] ?? table!.defaultScene) === entry.id);
    const row = document.createElement('p');
    row.textContent = `${entry.name} — ${who.map(user => user.name).join(', ') || 'Sem jogadores'}`;
    for (const token of table.tokens.filter(token => token.owner && token.scene === entry.id)) {
      const button = document.createElement('button');
      button.textContent = `Ficha: ${token.name}`;
      button.onclick = () => {
        placement = undefined;
        activeMap = entry.id;
        selectedToken = token.id;
        renderTable();
        openSheet(token);
      };
      row.append(' ', button);
    }
    overview.append(row);
  }
  $('map').hidden = !scene;
  $('map').classList.toggle('dark-map', !!scene?.dark && !hosting);
  $('map-status').textContent = placement === 'calibrate'
    ? calibrationStart ? 'Clique no segundo ponto de referência.' : 'Clique no primeiro ponto de referência.'
    : placement ? 'Clique no mapa para escolher a posição.'
    : scene?.name ?? (activeMap === 'overview' ? 'Jogadores por mapa' : 'Aguardando um mapa do mestre.');
  const marker = $('calibration-point');
  marker.hidden = placement !== 'calibrate' || !calibrationStart;
  if (!marker.hidden && calibrationStart) {
    marker.style.left = `${calibrationStart.x * 100}%`;
    marker.style.top = `${calibrationStart.y * 100}%`;
  }
  const img = $<HTMLImageElement>('map-image');
  const image = scene && sceneImages.get(scene.id);
  img.hidden = !image;
  if (image && img.getAttribute('src') !== image) img.src = image;
  if (!image) img.removeAttribute('src');
  $('starter-map').hidden = !scene || !!image;
  if (scene && !image) {
    const areas = scene.id === 'bosque' ? ['Rocha', 'Acampamento', 'Trilha'] : ['Bosque', 'Portão', 'Praça e poço'];
    Array.from($('starter-map').children).forEach((area, index) => { area.textContent = areas[index]; });
  }
  const tokens = table.tokens.filter(token => token.scene === (scene?.id ?? ''));
  renderDarkness(!!scene?.dark && !hosting, tokens);
  if (!tokens.some(token => token.id === selectedToken)) selectedToken = '';
  if (!hosting && !selectedToken) selectedToken = tokens.find(token => token.owner === userId)?.id ?? '';
  const turn = scene?.turn;
  const actor = tokens.find(token => token.id === turn?.actor);
  const turnView = JSON.stringify([scene?.id, turn?.actor, turn?.version]);
  if ($('turn-controls').dataset.view !== turnView) {
    $('turn-controls').dataset.view = turnView;
    if (actor && (hosting || actor.owner === userId)) selectedToken = actor.id;
  }
  const selected = tokens.find(token => token.id === selectedToken);
  $('clear-chat').hidden = !hosting;
  $('turn-controls').hidden = !scene || (!hosting && !turn);
  $('turn-status').textContent = turn?.inProgress
    ? actor ? `Turno de ${actor.name}` : 'Turno em andamento.'
    : turn ? 'Aguardando o próximo turno.' : 'Exploração livre';
  $('gm-turn-context').textContent = scene ? `${scene.name} · ${$('turn-status').textContent}` : 'Abra um mapa para controlar os turnos.';
  $('turn-master').hidden = !hosting || !scene;
  if (hosting && scene) renderTurnOrder(scene, tokens.filter(token => token.sheet && !token.needsSheet && !token.defeated));
  $('turn-exit').hidden = !hosting || !turn;
  renderPowers(selected);
  $('token-actions').hidden = !hosting || !selectedToken;
  $('gm-token-context').textContent = selected ? 'Token selecionado · ' + selected.name : 'Selecione um token no mapa para editá-lo.';
  $('open-sheet').hidden = !selectedToken;
  if (sheetToken && sheetToken !== selectedToken
    && !table.archivedCharacters?.some(token => token.id === sheetToken)
    && !(hosting && table.tokens.some(token => token.id === sheetToken && !token.scene))) {
    $<HTMLDialogElement>('sheet-dialog').close();
  }
  const radius = selected?.visibleRange ?? selected?.vision ?? 150;
  const radiusY = selected?.visibleRangeY ?? radius;
  const range = $('vision-range');
  range.hidden = !selected || !radius || !radiusY || (radius >= 142 && radiusY >= 142);
  if (selected) {
    range.style.left = `${selected.x * 100}%`;
    range.style.top = `${selected.y * 100}%`;
    range.style.width = `${radius * 2}%`;
    range.style.height = `${radiusY * 2}%`;
    if (!placement && scene) {
      if (!hosting && selected.needsSheet) $('map-status').textContent = `${scene?.name} · Complete a ficha de ${selected.name} para andar.`;
      else if (turn && actor?.id !== selected.id) $('map-status').textContent = `${scene?.name} · ${selected.name} aguarda seu turno.`;
      else $('map-status').textContent = `${scene?.name} · Clique no mapa para mover ${selected.name}.`;
    }
    if (!placement && scene && selected.sheet && (actor?.id === selected.id || (!turn && !hosting))) {
      const speed = selected.effectiveSpeed ?? selected.sheet.speed;
      const remaining = Math.max(0, speed - (turn ? selected.movementSpent ?? 0 : 0));
      $('map-status').append(` Deslocamento: ${Number(remaining.toFixed(1))} de ${speed} pés${turn ? ' neste turno' : ' por clique'}.`);
    }
    if (hosting) {
      const form = $('token-perception');
      const settings = `${selected.id}:${selected.vision}:${selected.darkvisionFeet}:${selected.attackRange ?? 0}`;
      if (form.dataset.settings !== settings) {
        $<HTMLInputElement>('token-vision').value = selected.vision === undefined ? '' : String(selected.vision);
        $<HTMLInputElement>('attack-range').value = String(selected.attackRange ?? 0);
        $<HTMLSelectElement>('darkvision-mode').value = selected.darkvisionFeet === undefined ? 'auto'
          : selected.darkvisionFeet === 0 ? 'off' : 'manual';
        $<HTMLInputElement>('darkvision-distance').value = selected.darkvisionFeet ? String(selected.darkvisionFeet) : '';
        updateDarkvisionControls();
        form.dataset.settings = settings;
      }
      const distance = selected.effectiveDarkvisionFeet ?? 0;
      $('darkvision-status').textContent = distance ? `Alcance atual na escuridão: ${distance} pés.`
        : 'Sem visão no escuro.';
      $('attack-range-field').hidden = !!selected.owner;
      const perspective = table.perception?.[selected.id];
      const names = (ids: string[] | undefined) => tokens.filter(token => ids?.includes(token.id)).map(token => token.name).join(', ');
      $('token-sight').textContent = 'Em visão: ' + (names(perspective?.visible) || 'ninguém');
      const nearby = names(perspective?.nearby);
      $('token-threat').textContent = nearby ? 'Em alcance de ameaça: ' + nearby
        : selected.owner ? '' : selected.attackRange ? 'Ninguém em alcance de ameaça.' : 'Ameaça desativada.';
    }
  }
  $('tokens').replaceChildren(...tokens.map(token => {
    const button = document.createElement('button');
    button.className = token.hidden ? 'token hidden-token' : 'token';
    button.classList.toggle('current-turn', token.id === actor?.id);
    button.classList.toggle('defeated-token', !!token.defeated);
    button.style.left = `${token.x * 100}%`;
    button.style.top = `${token.y * 100}%`;
    button.textContent = token.name;
    button.title = token.name + (token.defeated ? ' · Derrotado' : '');
    button.setAttribute('aria-pressed', String(selectedToken === token.id));
    button.onclick = event => {
      if (placement || (!hosting && token.owner !== userId)) return;
      event.stopPropagation();
      selectedToken = hosting && selectedToken === token.id ? '' : token.id;
      renderTable();
    };
    return button;
  }));
  for (const item of table.groundItems ?? []) if (scene?.id === item.scene) {
    const marker = document.createElement('button');
    marker.type = 'button';
    marker.className = 'ground-item';
    marker.style.left = `${item.x * 100}%`;
    marker.style.top = `${item.y * 100}%`;
    marker.textContent = item.quantity > 1 ? `${item.name} × ${item.quantity}` : item.name;
    marker.title = 'Selecionar ' + item.name;
    marker.onclick = event => {
      if (placement) return;
      event.stopPropagation();
      if (hosting) {
        setGmPanel('inventory');
        $<HTMLSelectElement>('inventory-ground').value = item.id;
      } else if (ownedCharacter()) {
        selectedGroundItem = item.id;
        const panel = $('player-sheet-panel');
        panel.dataset.section = 'Inventário';
        delete panel.dataset.sheet;
        renderPlayerSheet();
      }
    };
    $('tokens').append(marker);
  }
  if (!hosting && selected?.needsSheet && !promptedSheets.has(selected.id) && !sheetDialog.open) {
    promptedSheets.add(selected.id);
    openSheet(selected);
  }
}

let selectedGroundItem = '';
function renderPlayerSheet(): void {
  const panel = $('player-sheet-panel');
  const token = hosting ? undefined : ownedCharacter();
  const sheet = token?.sheet;
  panel.hidden = !sheet;
  if (!sheet || !token) { panel.replaceChildren(); delete panel.dataset.sheet; return; }
  const ground = table?.groundItems?.filter(item => item.scene === token.scene) ?? [];
  const recipients = table?.tokens.filter(entry => entry.owner && entry.id !== token.id && entry.scene === token.scene) ?? [];
  const key = JSON.stringify([token.id, sheet, skills.length, Object.keys(skillLabels).length, powers.length, ground,
    recipients.map(entry => [entry.id, entry.name]), token.handling, token.effectiveSpeed, table?.enforceWeight, table?.inventoryRequests,
    table?.scenes.find(scene => scene.id === token.scene)?.turn?.version, token.lastSpellSlotTurn, ground.length ? [token.x, token.y] : undefined]);
  if (panel.dataset.sheet === key) return;
  panel.dataset.sheet = key;
  const activeSection = panel.dataset.section ?? 'Atributos';
  const scroll = panel.querySelector('.player-sheet-contents')?.scrollTop ?? 0;
  const openSpell = panel.querySelector<HTMLElement>('.player-spell-list details[open]')?.dataset.spell;
  const title = document.createElement('h3');
  title.textContent = token.name;
  const level = document.createElement('p');
  level.textContent = [sheet.className, 'Nível ' + sheet.level, subclassLabel(sheet.details?.notes.subclass ?? '')].filter(Boolean).join(' · ');
  const stats = document.createElement('p');
  stats.className = 'player-sheet-stats';
  for (const [label, value] of [['PV', `${sheet.hp}/${sheet.maxHp}`], ['CA', sheet.armor], ['Pés', token.effectiveSpeed ?? sheet.speed]]) {
    const chip = document.createElement('span');
    const number = document.createElement('strong');
    number.textContent = String(value);
    chip.append(number, String(label));
    stats.append(chip);
  }
  const open = document.createElement('button');
  open.type = 'button';
  open.textContent = 'Abrir ficha completa';
  open.onclick = () => openSheet(token);
  const tabs = document.createElement('nav');
  tabs.className = 'player-sheet-tabs';
  tabs.setAttribute('aria-label', 'Seções da ficha');
  const contents = document.createElement('div');
  contents.className = 'player-sheet-contents';
  panel.replaceChildren(title, level, stats, tabs, contents, open);
  const sections = new Map<string, { button: HTMLButtonElement; section: HTMLElement }>();
  const showSection = (name: string) => {
    panel.dataset.section = name;
    for (const [key, tab] of sections) {
      tab.section.hidden = key !== name;
      tab.button.setAttribute('aria-pressed', String(key === name));
    }
  };
  const addSection = (name: string, shortName = name): HTMLElement => {
    const section = document.createElement('section');
    section.setAttribute('aria-label', name);
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = shortName;
    button.onclick = () => showSection(name);
    sections.set(name, { section, button });
    tabs.append(button);
    contents.append(section);
    return section;
  };
  const addLine = (parent: HTMLElement, value: string) => {
    const line = document.createElement('p');
    line.textContent = value;
    parent.append(line);
    return line;
  };
  const attributes = addSection('Atributos');
  const modifiers = sheet.scores.map(score => Math.floor((score - 10) / 2));
  const signed = (value: number) => value >= 0 ? '+' + value : String(value);
  abilities.forEach((ability, index) => addLine(attributes, `${ability} ${sheet.scores[index]} (${signed(modifiers[index])})`));
  const proficiencies = (sheet.skills ?? '').split(/[,;\n]/).map(canonicalSkill);
  const expertise = progressionExpertise(sheet);
  const bonus = 2 + Math.floor((sheet.level - 1) / 4);
  const skillSection = addSection('Perícias');
  const skillSearch = document.createElement('input');
  skillSearch.type = 'search';
  skillSearch.placeholder = 'Buscar perícia…';
  skillSearch.setAttribute('aria-label', 'Buscar perícia');
  skillSection.append(skillSearch);
  const skillRows = document.createElement('div');
  skillRows.className = 'player-skill-list';
  skillSection.append(skillRows);
  for (const skill of skills) {
    const index = abilities.findIndex(ability => skillDetails[skill]?.startsWith(ability + ' por padrão.'));
    if (index < 0) continue;
    const trained = proficiencies.includes(skill);
    const extra = trained ? bonus * (expertise.includes(skill) ? 2 : 1) : ruleKey(sheet.className) === 'bardo' && sheet.level >= 2 ? Math.floor(bonus / 2) : 0;
    const roll = document.createElement('button');
    roll.type = 'button';
    roll.textContent = `${skillLabel(skill)} ${signed(modifiers[index] + extra)}`;
    roll.title = 'Rolar ' + skillLabel(skill);
    roll.onclick = () => send({ type: 'skill:roll', id: token.id, skill });
    skillRows.append(roll);
  }
  skillSearch.oninput = () => skillRows.querySelectorAll<HTMLButtonElement>('button').forEach(button => {
    button.hidden = !normalizeRule(button.textContent ?? '').includes(normalizeRule(skillSearch.value));
  });
  const spells = powers.filter(power => power.spell && (sheet.magic?.includes(power.id) || power.ritual && sheet.spellbook?.includes(power.id)));
  if (spells.length) {
    const magic = addSection('Truques e magias', 'Magias');
    const help = document.createElement('details');
    const label = document.createElement('summary');
    label.textContent = 'Como funcionam os espaços?';
    help.append(label);
    addLine(help, 'Magias preparadas são as opções disponíveis. Espaços são usos compartilhados. Você pode escolher um espaço do mesmo círculo ou de um superior. A descrição da magia explica o que melhora em círculos superiores.');
    addLine(help, 'Truques e rituais não gastam espaços. Um ritual leva 10 minutos adicionais. O mestre registra descansos para restaurar seus espaços.');
    addLine(help, 'Durante o combate, você só pode gastar um espaço para conjurar no mesmo turno.');
    if (ruleKey(sheet.className) === 'bruxo') addLine(help, 'Magia de Pacto recupera em descanso curto ou longo. Cada Arcano Místico tem um uso por descanso longo.');
    magic.append(help);
    const search = document.createElement('input');
    search.type = 'search'; search.placeholder = 'Buscar magia…'; search.setAttribute('aria-label', 'Buscar magia');
    magic.append(search);
    const list = document.createElement('div');
    list.className = 'player-spell-list';
    for (const spell of [...spells].sort((a, b) => (a.circle ?? 0) - (b.circle ?? 0) || a.name.localeCompare(b.name))) {
      const row = document.createElement('details');
      row.setAttribute('name', 'player-spells');
      row.dataset.spell = spell.id;
      row.open = openSpell === spell.id;
      row.dataset.search = normalizeRule(spell.name);
      const title = document.createElement('summary');
      title.textContent = `${spell.name} · ${spell.circle ? spell.circle + 'º círculo' : 'Truque'}`;
      row.append(title);
      appendReadingText(row, spell.requirements, 'rule-requirements');
      appendReadingText(row, spell.description);
      row.append(spellCastControl(token, spell));
      list.append(row);
    }
    search.oninput = () => list.querySelectorAll<HTMLElement>('details').forEach(row => {
      row.hidden = !row.dataset.search?.includes(normalizeRule(search.value));
    });
    magic.append(list);
  }
  const resources = addSection('Recursos');
  addLine(resources, `Dados de Vida: ${sheet.level - (sheet.details?.counters.hitDiceSpent ?? 0)}/${sheet.level}`);
  sheet.details?.slots.forEach((slot, index) => {
    if (slot.total) {
      const row = addLine(resources, `${index + 1}º círculo · ${slot.total - slot.spent} de ${slot.total} disponíveis`);
      row.className = 'player-slot';
    }
  });
  if (ruleKey(sheet.className) === 'bruxo') for (const circle of [6, 7, 8, 9].filter(circle => sheet.level >= 11 + (circle - 6) * 2)) {
    addLine(resources, `Arcano Místico · ${circle}º círculo · ${sheet.details?.counters['arcanum' + circle] ? 'usado' : 'disponível'}`);
  }
  if (ruleKey(sheet.className) === 'guerreiro') {
    const total = secondWindUses(sheet.level);
    addLine(resources, `Second Wind: ${total - (sheet.details?.counters.secondWindSpent ?? 0)}/${total}`);
  }
  const inventory = addSection('Inventário');
  const limits = loadLimits(sheet);
  addLine(inventory, `Carga ${kg(carriedGrams(sheet))} de ${kg(limits.carry)} · Manipular até ${kg(limits.manipulate)}`);
  addLine(inventory, table?.enforceWeight ? 'O mestre está aplicando os limites de carga.' : 'Peso informativo.');
  if (token.handling) {
    const object = ground.find(item => item.id === token.handling?.item);
    addLine(inventory, `${inventoryActions[token.handling.action]}: ${object?.name ?? 'objeto'} · ${token.effectiveSpeed ?? sheet.speed} pés disponíveis por turno.`);
  }
  for (const stack of sheet.inventory ?? []) addLine(inventory, `${stack.quantity} × ${stack.name} · ${kg(stack.quantity * stack.grams)}`);
  if (sheet.weapon) addLine(inventory, sheet.weapon.name);
  if (sheet.details?.notes.equipment) addLine(inventory, sheet.details.notes.equipment);
  addLine(inventory, Object.entries(backNumbers).map(([key, label]) => `${sheet.details?.counters[key] ?? 0} ${label}`).join(' · '));
  renderInventoryActions(inventory, token, ground, recipients);
  showSection(sections.has(activeSection) ? activeSection : 'Atributos');
  contents.scrollTop = scroll;
}

function spellCastControl(token: Token, spell: Power): HTMLElement {
  const form = document.createElement('form');
  form.className = 'spell-cast-form';
  const sheet = token.sheet!;
  const entry = reference?.classes.find(entry => ruleKey(entry.name) === ruleKey(sheet.className));
  const turn = table?.scenes.find(scene => scene.id === token.scene)?.turn;
  const spentThisTurn = !!turn?.inProgress && !!turn.version && token.lastSpellSlotTurn === turn.version;
  const options = availableCasts(sheet, entry, spell).filter(cast => cast.mode !== 'slot' || !spentThisTurn);
  const select = document.createElement('select');
  select.setAttribute('aria-label', 'Forma de conjurar');
  for (const [index, cast] of options.entries()) {
    const title = cast.mode === 'ritual' ? 'Ritual · sem gastar espaço' : cast.mode === 'cantrip' ? 'Truque · sem gastar espaço'
      : cast.mode === 'arcanum' ? `Arcano Místico de ${cast.circle}º círculo`
        : `${cast.circle}º círculo · ${(spellSlots(entry, sheet.level, sheet.details?.notes.subclass ?? '')[cast.circle - 1] ?? 0) - (sheet.details?.slots[cast.circle - 1]?.spent ?? 0)} disponíveis`;
    select.add(new Option(title, String(index)));
  }
  const submit = document.createElement('button');
  submit.textContent = options.length ? 'Conjurar' : spentThisTurn ? 'Espaço já usado neste turno' : 'Sem uso disponível';
  submit.disabled = !options.length;
  if (options.length) form.append(select);
  form.append(submit);
  form.onsubmit = event => {
    event.preventDefault();
    const cast = options[Number(select.value)];
    if (cast) send({ type: 'power:use', id: token.id, power: spell.id, cast });
  };
  return form;
}

const kg = (grams: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 }).format(grams / 1000) + ' kg';
const template = $<HTMLSelectElement>('item-template');
template.replaceChildren(new Option('Item personalizado', ''), ...Object.keys(itemWeights).sort().map(name => new Option(name)),
  ...Object.entries(denominations).map(([key, label]) => new Option('Moeda · ' + label, 'coin:' + key)));
template.onchange = () => {
  const coin = template.value.startsWith('coin:') ? template.value.slice(5) : '';
  $<HTMLInputElement>('item-name').value = isCoin(coin) ? denominations[coin] : template.value;
  $<HTMLInputElement>('item-weight').value = isCoin(coin) ? '0.01' : template.value ? String(itemWeights[template.value] / 1000) : '';
};
function configureWeight(): void {
  send({ type: 'inventory:mode', enforced: $<HTMLInputElement>('enforce-weight').checked,
    starterPack: $<HTMLInputElement>('starter-pack-enabled').checked });
}
$('enforce-weight').onchange = configureWeight;
$('starter-pack-enabled').onchange = configureWeight;
$('gm-inventory').onsubmit = event => {
  event.preventDefault();
  const action = ((event as SubmitEvent).submitter as HTMLButtonElement | null)?.value ?? 'give';
  const coin = template.value.startsWith('coin:') ? template.value.slice(5) : '';
  const item: ItemSpec = { name: $<HTMLInputElement>('item-name').value.trim(), grams: Math.round($<HTMLInputElement>('item-weight').valueAsNumber * 1000), coin: isCoin(coin) ? coin : undefined };
  const quantity = $<HTMLInputElement>('item-quantity').valueAsNumber;
  if (action === 'place') {
    if (!table?.scenes.some(scene => scene.id === activeMap)) return log('Abra o mapa onde quer colocar o objeto.', 'sys');
    groundPlacement = { item, quantity };
    placement = 'inventory';
    $('map-status').textContent = 'Clique no mapa para posicionar ' + item.name + '.';
  } else {
    const id = $<HTMLSelectElement>('inventory-character').value;
    if (!id) return log('Selecione o personagem.', 'sys');
    send({ type: 'inventory:edit', id, item, quantity: action === 'remove' ? -quantity : quantity });
  }
};
$('inventory-ground-remove').onclick = () => {
  const id = $<HTMLSelectElement>('inventory-ground').value;
  if (id && window.confirm('Remover este objeto do mapa?')) send({ type: 'inventory:remove', id });
};
function renderInventoryMaster(): void {
  if (!hosting || !table) return;
  updateGmCount('inventory', table.inventoryRequests?.length ?? 0);
  $<HTMLInputElement>('enforce-weight').checked = !!table.enforceWeight;
  $<HTMLInputElement>('starter-pack-enabled').checked = table.starterPackEnabled !== false;
  updateOptions($<HTMLSelectElement>('inventory-character'), characterTokens().map(token => ({
    id: token.id, name: `${token.name} · ${kg(carriedGrams(token.sheet!))}/${kg(loadLimits(token.sheet!).carry)}`,
  })), 'Selecione');
  updateOptions($<HTMLSelectElement>('inventory-ground'), (table.groundItems ?? []).map(item => ({
    id: item.id, name: `${item.name} · ${table!.scenes.find(scene => scene.id === item.scene)?.name ?? ''}`,
  })), 'Selecione');
  $('inventory-requests').replaceChildren(...(table.inventoryRequests ?? []).map(request => {
    const actor = table!.tokens.find(token => token.id === request.token);
    const recipient = table!.tokens.find(token => token.id === request.recipient);
    const item = table!.groundItems?.find(item => item.id === request.item) ?? (actor?.sheet && carriedStacks(actor.sheet).find(item => item.id === request.item));
    const row = document.createElement('p');
    row.textContent = `${actor?.name ?? 'Personagem'} · ${inventoryActions[request.action]}${item ? ' ' + request.quantity + ' × ' + item.name : ''}${recipient ? ' para ' + recipient.name : ''} `;
    for (const approved of [true, false]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = approved ? 'Aprovar' : 'Recusar';
      button.onclick = () => send({ type: 'inventory:decide', id: request.id, approved });
      row.append(button, ' ');
    }
    return row;
  }));
}

function renderInventoryActions(parent: HTMLElement, token: Token, ground: GroundItem[], recipients: Token[]): void {
  if (!token.sheet) return;
  const form = document.createElement('form');
  const field = (title: string, control: HTMLInputElement | HTMLSelectElement) => {
    const label = document.createElement('label');
    label.className = 'field';
    label.textContent = title;
    label.append(control);
    form.append(label);
    return label;
  };
  const action = document.createElement('select');
  const carried = carriedStacks(token.sheet);
  const equipment = carried.filter(entry => !entry.coin && (entry.name === 'Escudo' || Object.hasOwn(armorCatalog, entry.name) || weaponNames.includes(entry.name)));
  const actions: InventoryAction[] = [...(ground.length ? ['take', 'push', 'drag', 'lift'] as const : []),
    ...(carried.length && token.scene ? ['drop'] as const : []),
    ...(carried.length && recipients.length ? ['give'] as const : []), ...(equipment.length ? ['equip'] as const : []),
    ...(token.handling ? ['release'] as const : [])];
  if (!actions.length) return;
  action.append(...actions.map(key => new Option(inventoryActions[key], key)));
  field('Ação', action);
  const items = document.createElement('select');
  const itemField = field('Item', items);
  const amount = document.createElement('input');
  amount.type = 'number'; amount.min = '1'; amount.value = '1'; amount.required = true;
  const quantityField = field('Quantidade', amount);
  const recipient = document.createElement('select');
  recipient.append(...recipients.map(entry => new Option(entry.name, entry.id)));
  const recipientField = field('Destinatário', recipient);
  const preview = document.createElement('p');
  preview.setAttribute('role', 'status');
  const submit = document.createElement('button');
  submit.type = 'submit';
  form.append(preview, submit);
  parent.append(form);
  const isGround = () => ['take', 'push', 'drag', 'lift'].includes(action.value);
  const isHeavy = () => ['push', 'drag', 'lift'].includes(action.value);
  const source = () => isGround() ? ground : action.value === 'equip' ? equipment : carried;
  const pending = table?.inventoryRequests?.some(entry => entry.token === token.id);
  const update = () => {
    const stack = source().find(entry => entry.id === items.value);
    const limit = loadLimits(token.sheet!);
    amount.max = String(stack?.quantity ?? 1);
    if (amount.valueAsNumber > Number(amount.max)) amount.value = amount.max;
    const weight = stack ? stack.grams * (isHeavy() ? stack.quantity : amount.valueAsNumber || 1) : 0;
    const blocked = !!table?.enforceWeight && (action.value === 'take' && carriedGrams(token.sheet!) + weight > limit.carry
      || isHeavy() && weight > limit.manipulate);
    const current = carriedGrams(token.sheet!);
    const result = action.value === 'take' ? current + weight : action.value === 'drop' || action.value === 'give' ? current - weight : current;
    const scene = table?.scenes.find(entry => entry.id === token.scene);
    const object = isGround() ? ground.find(entry => entry.id === items.value) : undefined;
    const distance = object ? Math.hypot((token.x - object.x) * (scene?.calibration?.widthFeet ?? scene?.feet ?? 100),
      (token.y - object.y) * (scene?.calibration?.heightFeet ?? scene?.feet ?? 100)) : undefined;
    preview.textContent = action.value === 'release' ? '' : pending ? 'Pedido aguardando o mestre.' :
      `Peso: ${kg(weight)}${!isHeavy() ? ' · carga depois da ação: ' + kg(result) + ' de ' + kg(limit.carry) : ''}`
      + (blocked ? ' · ultrapassa o limite' : isHeavy() && table?.enforceWeight && weight > limit.carry ? ' · deslocamento de até 5 pés' : '')
      + (distance !== undefined ? ` · a ${feetFormat.format(distance)} pés (alcance: ${groundInteractionFeet} pés)` : '');
    submit.textContent = action.value === 'release' ? 'Soltar' : 'Pedir ao mestre';
    submit.disabled = action.value !== 'release' && (!!pending || blocked || !stack || distance !== undefined && distance > groundInteractionFeet + 1e-6);
  };
  action.onchange = () => {
    items.replaceChildren(...source().map(entry => new Option(`${entry.name} × ${entry.quantity}`, entry.id)));
    itemField.hidden = action.value === 'release';
    quantityField.hidden = action.value === 'release' || action.value === 'equip' || isHeavy();
    recipientField.hidden = action.value !== 'give';
    update();
  };
  items.onchange = update;
  amount.oninput = update;
  action.onchange(new Event('change'));
  if (isGround() && ground.some(entry => entry.id === selectedGroundItem)) { items.value = selectedGroundItem; update(); }
  form.onsubmit = event => {
    event.preventDefault();
    send({ type: 'inventory:request', token: token.id, action: action.value as InventoryAction, item: items.value,
      quantity: action.value === 'equip' || isHeavy() || action.value === 'release' ? 1 : amount.valueAsNumber || 1,
      recipient: action.value === 'give' ? recipient.value : undefined });
  };
}

function renderDarkness(dark: boolean, tokens: Token[]): void {
  const canvas = $<HTMLCanvasElement>('dark-fog');
  canvas.hidden = !dark;
  if (!dark) return;
  const context = canvas.getContext('2d');
  if (!context) return;
  const { width, height } = canvas;
  const observers = tokens.filter(token => token.owner === userId && (token.visibleRange ?? 0) > 0);
  context.clearRect(0, 0, width, height);
  if (observers.some(token => token.visibleRange! >= 142 && (token.visibleRangeY ?? token.visibleRange!) >= 142)) return;
  context.fillStyle = '#0a0b10';
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = 'destination-out';
  for (const token of observers) {
    const radius = token.visibleRange! / 100;
    context.beginPath();
    const radiusY = (token.visibleRangeY ?? token.visibleRange!) / 100;
    context.ellipse(token.x * width, token.y * height, radius * width, radiusY * height, 0, 0, Math.PI * 2);
    context.fill();
  }
  context.globalCompositeOperation = 'source-over';
}

function renderTurnOrder(scene: Scene, participants: Token[]): void {
  const picker = $<HTMLSelectElement>('turn-next');
  const list = $('turn-initiative-list');
  const phase = JSON.stringify([scene.id, scene.turn?.actor, scene.turn?.version]);
  const previous = picker.dataset.phase === phase && picker.dataset.manual ? picker.value : '';
  if (picker.dataset.phase !== phase) delete picker.dataset.manual;
  picker.dataset.phase = phase;
  const score = (id: string) => scene.initiative?.[id];
  const ordered = [...participants].sort((a, b) => (score(b.id) ?? -1000) - (score(a.id) ?? -1000));
  const options = ordered.filter(token => ordered.length === 1 || token.id !== scene.turn?.actor);
  const scored = ordered.filter(token => score(token.id) !== undefined);
  const sequence = scored.length > 1 || (scored.length === 1 && scored[0].id !== scene.turn?.actor) ? scored : ordered;
  const active = sequence.findIndex(token => token.id === scene.turn?.actor);
  const next = sequence[(active + 1) % sequence.length]?.id;
  picker.replaceChildren(...options.map(token => new Option(
    score(token.id) === undefined ? token.name : `${token.name} · ${score(token.id)}`, token.id)));
  picker.value = options.some(token => token.id === previous) ? previous : next ?? '';
  $('turn-next-title').textContent = scene.turn ? 'Próximo participante' : 'Primeiro participante';
  const action = $<HTMLButtonElement>('turn-start');
  action.textContent = scene.turn ? 'Passar a vez' : 'Iniciar sequência';
  action.disabled = !options.length;
  picker.disabled = !options.length;
  const roster = JSON.stringify([scene.id, participants.map(token => [token.id, token.name])]);
  if (list.dataset.roster !== roster) {
    list.dataset.roster = roster;
    list.replaceChildren(...participants.map(token => {
      const row = document.createElement('div');
      row.className = 'initiative-row';
      const name = document.createElement('span');
      name.textContent = token.name;
      const input = document.createElement('input');
      input.type = 'number';
      input.min = '-999';
      input.max = '999';
      input.dataset.token = token.id;
      input.setAttribute('aria-label', 'Iniciativa de ' + token.name);
      input.onchange = () => {
        if (!input.reportValidity()) return;
        act({ kind: 'turn:initiative', scene: scene.id, id: token.id, score: input.value ? input.valueAsNumber : null });
      };
      const mode = document.createElement('select');
      mode.setAttribute('aria-label', 'Modo da iniciativa de ' + token.name);
      mode.append(new Option('Normal', 'normal'), new Option('Vantagem', 'advantage'), new Option('Desvantagem', 'disadvantage'));
      const roll = document.createElement('button');
      roll.textContent = 'Rolar d20';
      roll.onclick = () => act({ kind: 'turn:rollInitiative', scene: scene.id, id: token.id,
        mode: mode.value as Extract<TableAction, { kind: 'turn:rollInitiative' }>['mode'],
        group: $<HTMLInputElement>('turn-group').checked });
      row.append(name, input, mode, roll);
      return row;
    }));
  }
  list.querySelectorAll<HTMLInputElement>('input[data-token]').forEach(input => {
    if (document.activeElement !== input) input.value = String(score(input.dataset.token!) ?? '');
  });
}

$('scene-vision').onsubmit = event => {
  event.preventDefault();
  act({ kind: 'scene:vision', id: activeMap, feet: $<HTMLInputElement>('scene-feet').valueAsNumber,
    dark: $<HTMLInputElement>('scene-dark').checked });
};
$('map-calibration').onsubmit = event => {
  event.preventDefault();
  calibrationStart = undefined;
  placement = 'calibrate';
  renderTable();
};
$('cancel-calibration').onclick = () => {
  placement = undefined;
  calibrationStart = undefined;
  renderTable();
};
$('reset-calibration').onclick = () => act({ kind: 'scene:resetScale', id: activeMap });
$('turn-next').onchange = () => { $('turn-next').dataset.manual = 'true'; };
$('turn-start').onclick = event => {
  if (event.detail > 1) return;
  const id = $<HTMLSelectElement>('turn-next').value;
  const scene = table?.scenes.find(entry => entry.id === activeMap);
  if (!id || !scene) return;
  if (scene.turn) act({ kind: 'turn:advance', scene: scene.id, id, version: scene.turn.version ?? '' });
  else act({ kind: 'turn:start', scene: scene.id, id });
};
$('turn-exit').onclick = () => act({ kind: 'turn:exit', scene: activeMap });
$('clear-chat').onclick = () => {
  if (hosting && window.confirm('Limpar o chat para todos os participantes?')) send({ type: 'chat:clear' });
};

const normalizeRule = (name: string) => name.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
function ruleKey(name: string): string {
  const key = normalizeRule(name);
  if (key === 'guardiao' || key === 'ranger') return 'patrulheiro';
  if (key === 'pequenino') return 'halfling';
  if (key === 'tiferino') return 'tiefling';
  const entry = reference?.classes.find(item => normalizeRule(item.english) === key);
  return entry ? normalizeRule(entry.name) : key;
}
const spellLevel = (power: Power, className: string) => power.levels?.[ruleKey(className)] ?? Infinity;
const canChooseSpell = (power: Power, className: string, level: number, subclass: string) => !!power.spell
  && (grantedSubclassSpell(power.name, subclass, level) || spellAvailable(power.levels?.mago ?? Infinity, spellLevel(power, className), power.circle ?? 0, subclass, level));

function appendReadingText(parent: HTMLElement, text: string, className = ''): void {
  const blocks: string[] = [];
  for (const line of text.trim().split(/\n\s*\n/)) {
    if (!line) continue;
    let block = '';
    for (const sentence of line.split(/(?<=[.!?])\s+(?=[\p{Lu}“])/u)) {
      if (block.length >= 180) { blocks.push(block); block = ''; }
      block += (block ? ' ' : '') + sentence;
    }
    if (block) blocks.push(block);
  }
  for (const block of blocks) {
    const paragraph = document.createElement('p');
    paragraph.className = className || 'rule-paragraph';
    paragraph.textContent = block;
    parent.append(paragraph);
  }
}

function ruleCard(title: string, paragraphs: string[]): HTMLDetailsElement {
  const card = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = title;
  card.append(summary);
  for (const text of paragraphs) appendReadingText(card, text);
  return card;
}

function featureCard(feature: RuleFeature): HTMLDetailsElement {
  const card = ruleCard(`${feature.level ? `Nível ${feature.level} · ` : ''}${feature.name}${feature.subclass ? ` · ${subclassLabel(feature.subclass)}` : ''}`,
    [feature.summary ?? feature.description, feature.dice.length ? 'Dados citados: ' + feature.dice.join(', ') : '']);
  if (feature.summary) card.append(ruleCard('Descrição completa em PT-BR', [feature.description]));
  return card;
}

function spellCard(spell: Power, characterClass?: string): HTMLDetailsElement {
  const circle = spell.circle === 0 ? 'Truque' : `${spell.circle}º círculo`;
  const classes = Object.entries(spell.levels ?? {})
    .filter(([name]) => !characterClass || name === ruleKey(characterClass))
    .map(([name, level]) => {
    const className = reference?.classes.find(entry => ruleKey(entry.name) === name)?.name ?? name;
    return `${className} (nível ${level}+)`;
  });
  const rolls = [spell.attack ? 'ataque mágico' : '', spell.save ? 'salvaguarda' : '', ...(spell.dice ?? [])].filter(Boolean);
  const card = ruleCard(`${spell.name} · ${circle}`, [classes.join(' · '), spell.requirements, spell.summary ?? spell.description,
    rolls.length ? 'Rolagens citadas: ' + rolls.join(', ') : '']);
  if (spell.summary) card.append(ruleCard('Descrição completa em PT-BR', [spell.description]));
  return card;
}

function renderCatalog(): void {
  const results = $('catalog-results');
  if (!hosting || !$<HTMLDetailsElement>('rules-catalog').open) return;
  results.replaceChildren();
  if (!reference) return;
  const kind = $<HTMLSelectElement>('catalog-kind').value;
  const query = normalizeRule($<HTMLInputElement>('catalog-search').value);
  const matches = (...fields: string[]) => fields.some(value => normalizeRule(value).includes(query));
  if (kind === 'classes') for (const entry of reference.classes.filter(item => matches(item.name, item.english))) {
    const card = ruleCard(entry.name, []);
    card.addEventListener('toggle', () => {
      if (!card.open || card.childElementCount > 1) return;
      for (const row of entry.rows) {
        const slots = row.slots.map((count, index) => count ? `${index + 1}º: ${count}` : '').filter(Boolean);
        const resources = row.pactSlots ? `Pacto: ${row.pactSlots} espaço(s) de ${row.pactCircle}º círculo` : slots.join(' · ');
        const level = ruleCard(`Nível ${row.level} · ${row.features}`, [`Proficiência +${row.bonus}`, resources]);
        level.append(...entry.abilities.filter(feature => feature.level === row.level).map(featureCard));
        card.append(level);
      }
    });
    results.append(card);
  }
  if (kind === 'species') results.append(...reference.species.filter(item => matches(item.name, item.english))
    .map(featureCard));
  if (kind === 'spells') {
    const entries = powers.filter(power => power.spell && matches(power.name, power.localizedName ?? '', String(power.circle),
      ...(reference?.classes.filter(entry => power.classes.includes(ruleKey(entry.name))).flatMap(entry => [entry.name, entry.english]) ?? [])));
    results.append(...entries.map(spell => spellCard(spell)));
  }
  if (!results.childElementCount) results.textContent = 'Nenhuma entrada encontrada.';
}

$('rules-catalog').addEventListener('toggle', renderCatalog);
$('catalog-search').oninput = renderCatalog;
$('catalog-kind').onchange = renderCatalog;

function renderPowers(token?: Token): void {
  const bar = $('power-bar');
  const sheet = token?.sheet;
  const key = JSON.stringify([hosting, token?.id, sheet?.className, sheet?.species, sheet?.background, sheet?.level,
    sheet?.magic, sheet?.talents, sheet?.details, powers.length, skills.length,
    table?.scenes.find(scene => scene.id === token?.scene)?.turn?.version, token?.lastSpellSlotTurn]);
  if (bar.dataset.actor === key) return;
  bar.dataset.actor = key;
  bar.replaceChildren();
  bar.hidden = !token || !sheet;
  if (!token || !sheet) return;
  const species = ruleKey(sheet.species);
  const entries = powers.filter(power => power.spell
    ? sheet.magic?.includes(power.id) && canChooseSpell(power, sheet.className, sheet.level, sheet.details?.notes.subclass ?? '')
    : sheet.level >= power.minLevel && (power.classes.includes(ruleKey(sheet.className)) || power.species === species || (power.species === 'anao' && species === 'dwarf')));
  bar.hidden = !entries.length && !skills.length;
  const remaining = sheet.details?.slots.flatMap((slot, index) =>
    slot.total > 0 ? [`${index + 1}º círculo: ${slot.total - slot.spent}/${slot.total}`] : []) ?? [];
  if (ruleKey(sheet.className) === 'guerreiro') {
    const uses = secondWindUses(sheet.level);
    remaining.push(`Second Wind: ${uses - (sheet.details?.counters.secondWindSpent ?? 0)}/${uses}`);
  }
  if (remaining.length) bar.append(ruleCard('Recursos disponíveis', remaining));
  if (skills.length) {
    const form = document.createElement('form');
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Perícia');
    select.append(...skills.map(skill => new Option(skillLabel(skill), skill)));
    const description = document.createElement('p');
    const describeSkill = () => { description.textContent = skillDetails[select.value] ?? ''; };
    select.onchange = describeSkill;
    describeSkill();
    const button = document.createElement('button');
    button.textContent = 'Rolar perícia';
    form.append(select, description, button);
    form.onsubmit = event => {
      event.preventDefault();
      send({ type: 'skill:roll', id: token.id, skill: select.value });
    };
    bar.append(form);
  }
  for (const power of entries) {
    const card = power.spell ? spellCard(power, hosting ? undefined : sheet.className) : ruleCard(power.name, [power.requirements, power.description]);
    if (power.spell) {
      card.append(spellCastControl(token, power));
      bar.append(card);
      continue;
    }
    const launch = document.createElement('button');
    launch.textContent = 'Usar na mesa';
    launch.onclick = () => {
      if ((power.circle || power.id === 'second-wind') && !window.confirm(`Confirmar o uso de ${power.name}?`)) return;
      send({ type: 'power:use', id: token.id, power: power.id });
    };
    card.append(launch);
    bar.append(card);
  }
  const characterClass = reference?.classes.find(entry => ruleKey(entry.name) === ruleKey(sheet.className));
  const subclass = normalizeRule(canonicalSubclass(sheet.details?.notes.subclass ?? ''));
  if (!hosting) {
    bar.hidden = false;
    bar.prepend(ruleCard('Meu personagem', [
      `${characterClass?.name ?? sheet.className} · nível ${sheet.level}`,
      sheet.details?.notes.subclass ? `Subclasse: ${subclassLabel(sheet.details.notes.subclass)}` : '',
      sheet.background ? `Antecedente: ${sheet.background}` : '',
      sheet.talents ? `Talentos: ${sheet.talents}` : '',
    ]));
  }
  if (characterClass) {
    const card = ruleCard('Características de classe', []);
    card.append(...characterClass.abilities.filter(feature => (feature.level ?? 0) <= sheet.level
      && (!feature.subclass || normalizeRule(feature.subclass) === subclass)).map(feature => {
      const detail = featureCard(feature);
      if (feature.subclass) {
        const button = document.createElement('button');
        button.textContent = 'Declarar uso na mesa';
        button.onclick = () => send({ type: 'feature:declare', id: token.id, feature: feature.name });
        detail.append(button);
      }
      return detail;
    }));
    bar.append(card);
  }
  const speciesEntry = reference?.species.find(entry => [ruleKey(entry.name), ruleKey(entry.english)].includes(species)
    || (entry.english === 'Elf' && (species.startsWith('elfo ') || species === 'drow' || species === 'wood elf')));
  if (speciesEntry) {
    if (hosting) bar.append(featureCard(speciesEntry));
    else {
      const traits = sheet.details?.notes.traits;
      bar.append(ruleCard(sheet.species || speciesEntry.name, [speciesEntry.summary ?? '', traits ?? '']));
    }
  }
}
$('delete-map').onclick = () => {
  if (!hosting || !table) return;
  const scene = table.scenes.find(entry => entry.id === activeMap);
  if (!scene) return;
  const remaining = table.scenes.filter(entry => entry.id !== scene.id);
  const destination = remaining.find(entry => entry.id === table!.defaultScene) ?? remaining[0];
  if (!destination && table.tokens.some(token => token.scene === scene.id && token.owner)) {
    return log('Adicione outro mapa antes de excluir este. Há personagens de jogadores nele.', 'sys');
  }
  const message = destination
    ? `Os jogadores e seus personagens neste mapa vão para “${destination.name}”.`
    : 'A campanha ficará sem mapas até você adicionar outro.';
  if (window.confirm(`Excluir “${scene.name}”?\n\n${message}\nOs tokens controlados pelo mestre neste mapa serão excluídos.`)) {
    act({ kind: 'scene:delete', id: scene.id });
  }
};

$<HTMLInputElement>('level').onchange = event => {
  act({ kind: 'level', level: (event.currentTarget as HTMLInputElement).valueAsNumber });
};
$<HTMLInputElement>('map-file').onchange = event => {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (file.size > 5_500_000 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    log('Escolha uma imagem PNG, JPEG ou WebP de até 5,5 MB.', 'sys');
    return;
  }
  const currentSocket = sock;
  const reader = new FileReader();
  reader.onload = () => {
    if (sock === currentSocket && typeof reader.result === 'string') {
      act({ kind: 'scene', name: file.name.replace(/\.[^.]+$/, '') || 'Mapa', image: reader.result });
    }
  };
  reader.onerror = () => { if (sock === currentSocket) log('Não foi possível ler a imagem.', 'sys'); };
  reader.readAsDataURL(file);
};
$('transfer').onclick = () => {
  if (table?.scenes.some(scene => scene.id === activeMap)) {
    placement = 'transfer';
    renderTable();
  } else log('Abra a guia do mapa de destino.', 'sys');
};
$('spawn').onclick = () => {
  if (!table?.scenes.some(scene => scene.id === activeMap)) return log('Abra a guia do mapa.', 'sys');
  const name = $<HTMLInputElement>('token-name');
  const model = monsters.find(entry => entry.id === $<HTMLSelectElement>('creature').value);
  if (!name.value.trim() && model) name.value = model.name;
  if (!name.value.trim()) return log('Informe o nome do token.', 'sys');
  placement = 'spawn';
  renderTable();
};
function renderMonsterOptions(): void {
  const select = $<HTMLSelectElement>('creature');
  const last = select.value;
  const query = normalizeRule($<HTMLInputElement>('creature-search').value);
  const matching = monsters.filter(entry => normalizeRule(entry.name).includes(query) || entry.cr.split(' ')[0] === query);
  select.replaceChildren(new Option('Ficha em branco', ''), ...matching.map(entry => new Option(entry.name, entry.id)));
  select.value = matching.some(entry => entry.id === last) ? last : '';
  renderMonsterChoice();
}

function renderMonsterChoice(): void {
  const monster = monsters.find(entry => entry.id === $<HTMLSelectElement>('creature').value);
  const summary = $('creature-summary');
  summary.hidden = !monster;
  summary.textContent = monster ? `ND ${monster.cr} · CA ${monster.armor} · ${monster.hp} PV` : '';
  const owner = $<HTMLSelectElement>('token-owner');
  owner.disabled = !!monster;
  if (monster) owner.value = '';
}
$('creature-search').oninput = renderMonsterOptions;
$('creature').onchange = renderMonsterChoice;
$('toggle-token').onclick = () => {
  const token = table?.tokens.find(entry => entry.id === selectedToken);
  if (token) act({ kind: 'visibility', id: token.id, hidden: !token.hidden });
};
function updateDarkvisionControls(): void {
  const manual = $<HTMLSelectElement>('darkvision-mode').value === 'manual';
  const distance = $<HTMLInputElement>('darkvision-distance');
  distance.required = manual;
  distance.disabled = !manual;
  $('darkvision-distance-field').hidden = !manual;
}
$('darkvision-mode').onchange = updateDarkvisionControls;
$('token-perception').onsubmit = event => {
  event.preventDefault();
  if (!selectedToken) return;
  const vision = $<HTMLInputElement>('token-vision');
  const mode = $<HTMLSelectElement>('darkvision-mode').value;
  act({ kind: 'perception', id: selectedToken, vision: vision.value ? vision.valueAsNumber : null,
    darkvisionFeet: mode === 'manual' ? $<HTMLInputElement>('darkvision-distance').valueAsNumber : mode === 'off' ? 0 : null,
    attackRange: $<HTMLInputElement>('attack-range').valueAsNumber });
};
$('save-notes').onclick = () => act({ kind: 'notes', text: $<HTMLTextAreaElement>('notes').value });
$('remove-token').onclick = () => { if (selectedToken) act({ kind: 'remove', id: selectedToken }); };
function mapPoint(event: MouseEvent): { x: number; y: number } | undefined {
  const bounds = $('map').getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
  const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
  return { x, y };
}

$('map').onpointermove = event => {
  const preview = $('move-preview');
  const scene = table?.scenes.find(entry => entry.id === activeMap);
  const token = table?.tokens.find(entry => entry.id === selectedToken && entry.scene === activeMap);
  const destination = mapPoint(event);
  if (!scene || !token || !destination || placement || (!hosting && token.needsSheet)
    || (scene.turn && scene.turn.actor !== token.id)) {
    preview.hidden = true;
    return;
  }
  const width = scene.calibration?.widthFeet ?? scene.feet ?? 100;
  const height = scene.calibration?.heightFeet ?? scene.feet ?? 100;
  const distance = Math.hypot((destination.x - token.x) * width, (destination.y - token.y) * height);
  const limited = !!scene.turn || !hosting;
  const remaining = Math.max(0, (token.effectiveSpeed ?? token.sheet?.speed ?? 0) - (scene.turn ? token.movementSpent ?? 0 : 0));
  const tooFar = limited && distance > remaining + 1e-6;
  preview.classList.toggle('too-far', tooFar);
  preview.textContent = `${feetFormat.format(distance)} pés até o destino`;
  if (limited) preview.append(tooFar
    ? ` · Excede o deslocamento em ${feetFormat.format(distance - remaining)} pés.`
    : ` · ${feetFormat.format(Math.max(0, remaining - distance))} pés de saldo após o clique.`);
  preview.hidden = false;
};
$('map').onpointerleave = () => { $('move-preview').hidden = true; };
$('map').onclick = event => {
  const point = mapPoint(event);
  if (!point) return;
  const { x, y } = point;
  if (placement === 'calibrate') {
    if (!calibrationStart) {
      calibrationStart = point;
      renderTable();
      return;
    }
    if (calibrationStart.x === x && calibrationStart.y === y) return log('Clique em um ponto diferente do primeiro.', 'sys');
    const image = $<HTMLImageElement>('map-image');
    const bounds = $('map').getBoundingClientRect();
    if (!image.hidden && (!image.naturalWidth || !image.naturalHeight)) return log('Aguarde a imagem carregar para calibrar.', 'sys');
    const aspect = image.hidden ? bounds.width / bounds.height : image.naturalWidth / image.naturalHeight;
    act({ kind: 'scene:calibrate', id: activeMap, start: calibrationStart, end: point,
      feet: $<HTMLInputElement>('map-baseline').valueAsNumber, aspect });
    calibrationStart = undefined;
  } else if (placement === 'inventory' && groundPlacement) {
    send({ type: 'inventory:place', scene: activeMap, x, y, ...groundPlacement });
    groundPlacement = undefined;
  } else if (placement === 'transfer') {
    const targets = Array.from($<HTMLSelectElement>('transfer-users').selectedOptions, option => option.value);
    if (!targets.length) return log('Selecione os jogadores que devem mudar de mapa.', 'sys');
    act({ kind: 'transfer', scene: activeMap, users: targets, x, y });
  } else if (placement === 'spawn') {
    act({ kind: 'spawn', scene: activeMap, name: $<HTMLInputElement>('token-name').value,
      owner: $<HTMLSelectElement>('token-owner').value, hidden: $<HTMLInputElement>('token-hidden').checked, x, y,
      creature: $<HTMLSelectElement>('creature').value || undefined });
  } else if (selectedToken) {
    const token = table?.tokens.find(entry => entry.id === selectedToken);
    if (!hosting && token?.needsSheet) return openSheet(token);
    act({ kind: 'move', id: selectedToken, x, y });
  }
  placement = undefined;
  renderTable();
};
$('roll-form').onsubmit = event => {
  event.preventDefault();
  const visibility = $<HTMLSelectElement>('roll-visibility').value as Extract<ClientMessage, { type: 'roll' }>['visibility'];
  send({ type: 'roll', formula: $<HTMLInputElement>('formula').value, visibility });
};
const abilities = ['Força', 'Destreza', 'Constituição', 'Inteligência', 'Sabedoria', 'Carisma'];
const sheetDialog = $<HTMLDialogElement>('sheet-dialog');
const sheetForm = $<HTMLFormElement>('sheet-form');
for (const [index, name] of abilities.entries()) {
  const card = document.createElement('fieldset');
  card.className = 'attribute-card';
  const title = document.createElement('legend');
  title.textContent = name;
  const label = document.createElement('label');
  label.className = 'field';
  label.textContent = 'Valor';
  const input = document.createElement('input');
  input.type = 'number';
  input.name = 'score' + index;
  input.min = '1';
  input.max = '30';
  input.required = true;
  label.append(input);
  const baseLabel = document.createElement('label');
  baseLabel.className = 'field';
  baseLabel.hidden = true;
  baseLabel.textContent = 'Valor base';
  const base = document.createElement('select');
  base.id = 'attribute-base-' + index;
  base.onchange = () => {
    input.value = base.value;
    renderCreationOptions();
    renderDerived();
  };
  baseLabel.append(base);
  const result = document.createElement('p');
  result.id = 'attribute-total-' + index;
  result.hidden = true;
  const modifier = document.createElement('output');
  modifier.id = 'score-modifier-' + index;
  const skillList = document.createElement('div');
  skillList.id = 'score-skills-' + index;
  card.append(title, label, baseLabel, result, modifier, skillList);
  $('sheet-abilities').append(card);
  $<HTMLSelectElement>('ability').add(new Option(name, String(index)));
  $<HTMLSelectElement>('weapon-ability').add(new Option(name, String(index)));
}
const sheetField = (name: string) => sheetForm.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement;
let guided = false;
let savedCreation: CreationChoices | undefined;
const creationOptions = $('creation-options');
let creationGroup: HTMLElement = creationOptions;
function addCreationGroup(title: string, parent = creationOptions): void {
  const group = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = title;
  creationGroup = document.createElement('div');
  creationGroup.className = 'sheet-fields';
  group.append(legend, creationGroup);
  parent.append(group);
}
const creationValues = new Map<string, string>();
const creationMethod = () => creationValues.get('method') === 'Compra de pontos' ? 'point-buy'
  : creationValues.get('method') === 'Valores rolados na mesa' ? 'manual' : 'standard';
const creationScores = () => abilities.map((_, index) => Number(sheetField('score' + index).value));
const attributeToken = () => table?.tokens.find(token => token.id === sheetToken);
let renderedRolls = '';
let awaitingAttributeRoll = false;
function setCreationScores(scores: number[]): void {
  abilities.forEach((_, index) => { sheetField('score' + index).value = scores[index] ? String(scores[index]) : ''; });
}
function renderAttributeChoices(): void {
  if (!guided) return;
  const method = creationMethod();
  $('standard-scores').hidden = method !== 'standard';
  const rolls = attributeToken()?.attributeRolls ?? [];
  const scores = creationScores();
  const pool = method === 'manual' ? rolls.map(roll => roll.total) : standardScores;
  const pointBuy = method === 'point-buy';
  const spent = pointsSpent(scores);
  for (const [index, value] of scores.entries()) {
    const select = $<HTMLSelectElement>('attribute-base-' + index);
    const others = scores.filter((_, other) => other !== index);
    const available = pointBuy
      ? pointCosts.map((_, candidate) => candidate + 8).filter(candidate => pointsSpent(others) + pointCosts[candidate - 8] <= pointBudget)
      : Array.from(new Set(pool)).filter(candidate => pool.filter(score => score === candidate).length > others.filter(score => score === candidate).length);
    select.replaceChildren(...(pointBuy ? [] : [new Option('Selecione', '')]), ...available.map(candidate =>
      new Option(pointBuy ? `${abilities[index]} ${candidate} · custa ${pointCosts[candidate - 8]} ${pointCosts[candidate - 8] === 1 ? 'ponto' : 'pontos'}` : String(candidate), String(candidate))));
    select.value = value ? String(value) : '';
    select.disabled = method === 'manual' && !rolls.length;
  }
  const help = $('attribute-help');
  if (help) {
    const left = pool.filter((score, index) => pool.slice(0, index + 1).filter(value => value === score).length > scores.filter(value => value === score).length);
    help.textContent = pointBuy ? `${spent} de ${pointBudget} pontos usados. Restam ${pointBudget - spent}. Todos começam em 8. O custo é para escolher o valor base. De 13 a 14 e de 14 a 15, cada aumento custa 2 pontos.`
      : method === 'manual' && !rolls.length ? 'Clique em Rolar atributos. O jogo faz seis rolagens de quatro dados e soma os três maiores de cada uma. Depois, escolha qual total vai em cada atributo.'
        : left.length ? `Valores disponíveis: ${left.join(', ')}. Limpe um campo para trocar um valor já atribuído.`
          : 'Todos os valores foram atribuídos. Limpe um campo para trocar a distribuição.';
  }
  const button = $<HTMLButtonElement>('attribute-roll');
  if (button) {
    button.hidden = method !== 'manual' || !!rolls.length;
    button.disabled = awaitingAttributeRoll;
  }
  const results = $('attribute-roll-results');
  if (results) {
    results.hidden = method !== 'manual' || !rolls.length;
    results.textContent = rolls.map(roll => `[${roll.dice.join(', ')}] → ${roll.total}`).join(' · ');
  }
}
function syncSheetAttributeRolls(): void {
  if (!sheetDialog.open) return;
  const token = attributeToken();
  $('reset-attribute-roll').hidden = !hosting || !token?.owner || !!token.sheet || !token.attributeRolls?.length;
  const key = JSON.stringify(token?.attributeRolls ?? []);
  if (renderedRolls === key) return;
  renderedRolls = key;
  awaitingAttributeRoll = false;
  if (guided && creationMethod() === 'manual') {
    setCreationScores([]);
    renderAttributeChoices();
    renderDerived();
  }
}
const classForSheet = () => reference?.classes.find(entry => ruleKey(entry.name) === ruleKey(sheetField('className').value));
const creationLevel = () => Number(sheetField('level').value) || 1;
const speciesForSheet = () => {
  const name = ruleKey(sheetField('species').value);
  return reference?.species.find(entry => [ruleKey(entry.name), ruleKey(entry.english)].includes(name))?.english.toLowerCase()
    ?? (['elfo drow', 'elfo da floresta'].includes(name) ? name : '');
};
const subclassesFor = () => {
  const entry = classForSheet();
  return entry && creationLevel() >= 3 ? classSubclasses(entry) : [];
};
function creationSelect(key: string, title: string, values: string[], first = '', labels?: Map<string, string>): void {
  const label = document.createElement('label');
  label.className = 'field';
  label.textContent = title;
  const select = document.createElement('select');
  const labelFor = key === 'subclass' ? subclassLabel : /^(skill\d+|expertise\d+|speciesSkill)$/.test(key) ? skillLabel : (value: string) => value;
  select.replaceChildren(...(first ? [] : [new Option('Selecione', '')]), ...values.map(value => new Option(labels?.get(value) ?? labelFor(value), value)));
  const saved = creationValues.get(key);
  select.value = saved && values.includes(saved) ? saved : first;
  creationValues.set(key, select.value);
  select.dataset.choice = key;
  select.onchange = () => {
    creationValues.set(key, select.value);
    if (key === 'method') setCreationScores(creationMethod() === 'point-buy' ? Array(6).fill(8) : []);
    renderCreationOptions();
    if (key === 'subclass') renderMagic(checkedMagic());
    sheetForm.querySelector<HTMLSelectElement>(`[data-choice="${key}"]`)?.focus();
    renderDerived();
  };
  label.append(select);
  creationGroup.append(label);
}

function numberedChoices(prefix: string, title: string, options: string[], count: number): string[] {
  const selected = Array.from({ length: count }, (_, index) => creationValues.get(prefix + index) ?? '');
  for (let index = 0; index < count; index++) {
    creationSelect(prefix + index, `${title} ${index + 1} de ${count}`, options.filter(value =>
      !selected.some((chosen, other) => other !== index && chosen === value)));
  }
  return Array.from({ length: count }, (_, index) => creationValues.get(prefix + index) ?? '');
}

function renderCreationOptions(): void {
  if (!guided) return;
  $('attribute-creation').replaceChildren();
  creationOptions.replaceChildren();
  const characterClass = classForSheet()?.english ?? '';
  const training = classTraining[characterClass];
  const background = sheetField('background').value;
  const origin = backgrounds[background];
  const level = creationLevel();
  addCreationGroup('Atributos', $('attribute-creation'));
  const methods = ['Conjunto padrão', 'Compra de pontos', 'Valores rolados na mesa'];
  creationSelect('method', 'Método de atributos', methods, methods[0]);
  creationSelect('increases', 'Aumentos do antecedente', increaseChoices(background).map(entry => entry.label));
  const help = document.createElement('p');
  help.id = 'attribute-help';
  help.setAttribute('aria-live', 'polite');
  const roll = document.createElement('button');
  roll.type = 'button';
  roll.id = 'attribute-roll';
  roll.textContent = 'Rolar atributos';
  roll.onclick = () => {
    if (awaitingAttributeRoll) return;
    awaitingAttributeRoll = true;
    roll.disabled = true;
    send({ type: 'attributes:roll', id: sheetToken });
  };
  const results = document.createElement('p');
  results.id = 'attribute-roll-results';
  results.setAttribute('aria-live', 'polite');
  creationGroup.parentElement!.append(help, roll, results);
  const sequence = document.createElement('p');
  sequence.textContent = 'Escolha os valores base primeiro. Os aumentos do antecedente e dos níveis anteriores são somados depois, sem gastar pontos da compra.';
  creationGroup.parentElement!.append(sequence);
  addCreationGroup('Perícias e treinamento');
  const fromClass = training ? (training.skills === '*' ? skills : training.skills.split(',')) : [];
  const selectedSkills = numberedChoices('skill', 'Perícia da classe', fromClass.filter(value => !origin?.skills.includes(value)), training?.count ?? 0);
  const granted = origin?.skills ?? [];
  const fromSpecies = speciesSkills(speciesForSheet(), skills).filter(value => !granted.includes(value) && !selectedSkills.includes(value));
  if (fromSpecies.length) creationSelect('speciesSkill', 'Perícia da espécie', fromSpecies);
  else creationValues.delete('speciesSkill');
  const trained = [...granted, ...selectedSkills, creationValues.get('speciesSkill') ?? ''].filter(Boolean);
  numberedChoices('expertise', 'Especialização', trained, expertiseCount(characterClass, level));
  if (speciesForSheet() === 'human') creationSelect('speciesFeat', 'Talento de origem do Humano', originFeats.filter(feat => feat !== origin?.feat || feat === 'Skilled'));
  else creationValues.delete('speciesFeat');
  numberedChoices('language', 'Idioma além de Comum', commonLanguages, 2);
  if (origin && toolChoices[origin.tool]) creationSelect('tool', 'Ferramenta do antecedente', toolChoices[origin.tool]);
  else creationValues.delete('tool');
  if (styleAvailable(characterClass, level)) creationSelect('style', 'Estilo de luta', fightingStyles);
  else creationValues.delete('style');
  const subclasses = subclassesFor();
  if (subclasses.length) creationSelect('subclass', 'Subclasse', subclasses, subclasses.length === 1 ? subclasses[0] : '');
  else creationValues.delete('subclass');
  const advancement = startingAdvancement(currentCreation(), background, characterClass, level);
  const extraStyle = additionalStyleAtStart(characterClass, level, creationValues.get('subclass') ?? '');
  if (characterClass && (advancement.steps.length || extraStyle)) {
    addCreationGroup('Escolhas dos níveis anteriores');
    for (const step of advancement.steps) {
      const labels = new Map(step.options.map(option => [option.value, option.label]));
      creationSelect('advance' + step.level, step.level === 19 ? 'Nível 19 · Dádiva épica e atributo' : `Nível ${step.level} · Aumento de atributos ou talento`, [...labels.keys()], '', labels);
    }
    if (extraStyle) creationSelect('additionalStyle', 'Nível 7 · Segundo estilo de luta', fightingStyles.filter(style => style !== creationValues.get('style')));
  }
  if (!extraStyle) creationValues.delete('additionalStyle');
  addCreationGroup('Equipamento');
  const sizes = startingSizes(sheetField('species').value);
  creationSelect('size', 'Tamanho', sizes, sizes.at(-1), new Map(sizes.map(size => [size, creatureSizes[size]])));
  creationSelect('armor', 'Armadura equipada', Object.keys(armorCatalog), 'Sem armadura');
  creationSelect('weapon', 'Arma equipada (opcional)', weaponNames);
  creationSelect('pack', 'Equipamento adicional', ['Sem equipamento adicional', '50 PO do antecedente',
    ...(table?.starterPackEnabled === false ? [] : ['Kit básico da campanha'])], 'Sem equipamento adicional');
  if (creationValues.get('weapon')) creationSelect('weaponAbility', 'Atributo da arma quando houver escolha', ['Força', 'Destreza'], 'Força');
  renderAttributeChoices();
}

function currentCreation(): CreationChoices {
  const get = (key: string) => creationValues.get(key) ?? '';
  const characterClass = classForSheet()?.english ?? '';
  const background = sheetField('background').value;
  const many = (prefix: string, count: number) => Array.from({ length: count }, (_, index) => get(prefix + index));
  return {
    method: creationMethod(),
    baseScores: creationScores(),
    increases: increaseChoices(background).find(entry => entry.label === get('increases'))?.values ?? [0, 0, 0, 0, 0, 0],
    classSkills: many('skill', classTraining[characterClass]?.count ?? 0), speciesSkill: get('speciesSkill'),
    expertise: many('expertise', expertiseCount(characterClass, creationLevel())), languages: many('language', 2),
    tool: get('tool') || backgrounds[background]?.tool || '', armor: get('armor'), fightingStyle: get('style'), subclass: get('subclass'), speciesFeat: get('speciesFeat'),
    advances: Object.fromEntries(Array.from({ length: creationLevel() - 1 }, (_, index) => index + 2).map(level => [level, get('advance' + level)]).filter(([, value]) => value)),
    additionalStyle: get('additionalStyle'),
    startingPack: get('pack') === 'Kit básico da campanha', startingGold: get('pack') === '50 PO do antecedente',
    size: get('size') === 'small' ? 'small' : 'medium',
  };
}
const frontTextFields = {
  subclass: 'Subclasse', size: 'Tamanho', saveProficiencies: 'Salvaguardas proficientes', armorTraining: 'Treinamento em armaduras',
  weapons: 'Proficiência em armas', tools: 'Proficiência em ferramentas', traits: 'Traços de espécie e características',
};
const backTextFields = {
  spellAbility: 'Atributo de conjuração', appearance: 'Aparência', story: 'História e personalidade',
  equipment: 'Equipamento', attunement: 'Itens sintonizados',
};
const frontNumbers = { xp: 'XP', tempHp: 'PV temporários', hitDiceSpent: 'Dados de Vida gastos', secondWindSpent: 'Usos gastos de Second Wind',
  deathSuccess: 'Salvaguardas contra morte · sucessos', deathFailure: 'Salvaguardas contra morte · falhas' };
const backNumbers = { cp: 'PC', sp: 'PP', ep: 'PE', gp: 'PO', pp: 'PL' };
function addSheetFields(parent: string, fields: Record<string, string>, numeric = false): void {
  for (const [name, title] of Object.entries(fields)) {
    const label = document.createElement('label');
    label.className = 'field';
    label.textContent = title;
    const multiline = ['traits', 'appearance', 'story', 'equipment', 'attunement'].includes(name);
    const field = multiline ? document.createElement('textarea') : document.createElement('input');
    field.name = name;
    if (numeric && field instanceof HTMLInputElement) {
      field.type = 'number';
      field.min = '0';
      field.max = String(name.startsWith('death') ? 3 : name === 'hitDiceSpent' ? 20 : 9_999_999);
    } else field.maxLength = 2000;
    label.append(field);
    $(parent).append(label);
  }
}
addSheetFields('sheet-resources', frontTextFields);
sheetField('subclass').setAttribute('list', 'sheet-subclass-options');
addSheetFields('sheet-resources', frontNumbers, true);
addSheetFields('sheet-inventory', backTextFields);
addSheetFields('sheet-inventory', backNumbers, true);
const sheetNotes = [...Object.keys(frontTextFields), ...Object.keys(backTextFields)];
const sheetCounters = [...Object.keys(frontNumbers), ...Object.keys(backNumbers)];
for (let index = 1; index <= 9; index++) {
  addSheetFields('sheet-slots', { ['slot' + index]: `${index}º · gastos` }, true);
  const total = document.createElement('small');
  total.id = 'slot-total-' + index;
  sheetField('slot' + index).parentElement?.append(total);
}
$('sheet-page-one').onclick = () => $('sheet-front').scrollIntoView({ block: 'start' });
$('sheet-page-two').onclick = () => $('sheet-back').scrollIntoView({ block: 'start' });
$('standard-scores').onclick = () => {
  setCreationScores(standardScores);
  if (guided) { creationValues.set('method', 'Conjunto padrão'); renderCreationOptions(); }
  renderDerived();
};
$('starting-hp').onclick = () => {
  const hitDie = reference?.classes.find(entry => ruleKey(entry.name) === ruleKey(sheetField('className').value))?.hitDie;
  if (!hitDie) return sheetField('className').focus();
  const level = Number(sheetField('level').value) || 1;
  const constitution = Math.floor(((Number(sheetField('score2').value) || 10) - 10) / 2);
  const dwarf = ['anao', 'dwarf'].includes(ruleKey(sheetField('species').value));
  const hp = Math.max(1, hitDie + constitution)
    + (level - 1) * Math.max(1, hitDie / 2 + 1 + constitution) + (dwarf ? level : 0);
  sheetField('hp').value = sheetField('maxHp').value = String(hp);
  sheetField('hp').setCustomValidity('');
};
function renderDerived(): void {
  const level = Number(sheetField('level').value) || 1;
  const className = ruleKey(sheetField('className').value);
  const classEntry = reference?.classes.find(entry => ruleKey(entry.name) === className);
  const bonus = classEntry?.rows[level - 1]?.bonus ?? 2 + Math.floor((level - 1) / 4);
  const choice = guided ? currentCreation() : undefined;
  const origin = backgrounds[sheetField('background').value];
  const advancement = choice ? startingAdvancement(choice, sheetField('background').value, classEntry?.english ?? '', level) : undefined;
  if (choice) {
    const scores = advancement!.scores.map((value, index) => value + (choice.baseScores[index] ? 0 : 10));
    choice.baseScores.forEach((base, index) => {
      const increase = choice.increases[index];
      const fromLevels = scores[index] - base - increase;
      $('attribute-total-' + index).textContent = base ? `Final ${scores[index]} · Base ${base}${increase ? ' · Antecedente +' + increase : ''}${fromLevels ? ' · Níveis +' + fromLevels : ''}` : 'Escolha o valor base.';
    });
    const training = classTraining[classEntry?.english ?? ''];
    const trained = [...(origin?.skills ?? []), ...choice.classSkills, choice.speciesSkill].filter(Boolean);
    sheetField('skills').value = trained.map(skillLabel).join(', ');
    sheetField('saveProficiencies').value = training?.saves.map(index => abilities[index]).join(', ') ?? '';
    sheetField('languages').value = ['Comum', ...choice.languages.filter(Boolean), ...(classEntry?.english === 'Rogue' ? ['Gíria dos Ladrões'] : classEntry?.english === 'Druid' ? ['Druídico'] : [])].join(', ');
    sheetField('talents').value = [...advancement!.feats, choice.fightingStyle, choice.additionalStyle].filter(Boolean).join(', ');
    sheetField('subclass').value = subclassLabel(choice.subclass);
    if (classEntry?.hitDie) {
      const hp = initialHp(classEntry.hitDie, level, scores[2], speciesForSheet() === 'dwarf', advancement!.feats.includes('Tough'))
        + (choice.subclass === 'Draconic Sorcery' ? level : 0);
      sheetField('hp').value = sheetField('maxHp').value = String(hp);
    }
    const shield = $<HTMLInputElement>('sheet-shield').checked;
    const armorTraining = training?.armor ?? '';
    const armor = armorCatalog[choice.armor];
    const warning = armor?.type && !armorTraining.includes(armor.type) || shield && !armorTraining.includes('+');
    sheetField('armor').value = String(armorClass(scores, choice.armor, shield, classEntry?.english ?? '', [choice.fightingStyle, choice.additionalStyle].includes('Defense'), choice.subclass));
    sheetField('speed').value = String(startingSpeed(speciesForSheet(), classEntry?.english ?? '', level, choice.armor, shield));
    const points = choice.baseScores.reduce((sum, score) => sum + (pointCosts[score - 8] ?? 0), 0);
    const weapon = catalogWeapon(creationValues.get('weapon') ?? '', creationValues.get('weaponAbility') === 'Destreza' ? 1 : 0, classEntry?.english ?? '');
    const gear = starterItems(choice.armor, weapon?.name ?? '', shield, !!choice.startingPack);
    const weight = gear.reduce((total, item) => total + item.quantity * item.grams, choice.startingGold ? 500 : 0);
    const capacity = loadLimits({ scores, size: choice.size, species: sheetField('species').value }).carry;
    $('creation-load').textContent = `Carga inicial: ${kg(weight)} de ${kg(capacity)}${weight > capacity ? ' · acima da capacidade' : ''}.`
      + (gear.length ? ' ' + gear.map(item => `${item.quantity} × ${item.name}`).join(', ') + '.' : '');
    sheetField('weaponName').value = weapon?.name ?? '';
    sheetField('weaponDice').value = weapon?.dice ?? '';
    $<HTMLSelectElement>('weapon-ability').value = String(weapon?.ability ?? 0);
    $<HTMLInputElement>('weapon-proficiency').checked = weapon?.proficient ?? false;
    $('creation-summary').textContent = [
      origin && `Origem: ${origin.skills.map(skillLabel).join(', ')} · ${origin.feat}`,
      choice.tool && !choice.tool.startsWith('@') && `Ferramenta: ${choice.tool}`,
      `Atributos finais: ${scores.join(' / ')}`, `PV: ${sheetField('hp').value} · CA: ${sheetField('armor').value}`,
      choice.method === 'point-buy' && `Pontos gastos: ${points}/27`, warning && 'Você escolheu equipamento sem treinamento.',
      weapon && `${weapon.name}: ${weapon.dice} · ${abilities[weapon.ability]}${weapon.proficient ? ' · Proficiente' : ''}`,
    ].filter(Boolean).join(' · ');
  }
  const modifiers = abilities.map((_, index) => Math.floor(((advancement ? advancement.scores[index] + (choice?.baseScores[index] ? 0 : 10)
    : Number(sheetField('score' + index).value) || 10) - 10) / 2));
  const proficiencies = sheetField('skills').value.split(/[,;\n]/).map(canonicalSkill);
  const saves = sheetField('saveProficiencies').value.split(/[,;\n]/).map(normalizeRule);
  const saved = table?.tokens.find(token => token.id === sheetToken)?.sheet ?? table?.archivedCharacters?.find(token => token.id === sheetToken)?.sheet;
  const expertise = choice?.expertise ?? (saved ? progressionExpertise(saved) : savedCreation?.expertise) ?? [];
  const signed = (value: number) => (value >= 0 ? '+' : '') + value;
  for (const [index, ability] of abilities.entries()) {
    const trained = saves.includes(normalizeRule(ability));
    $('score-modifier-' + index).textContent = `Mod. ${signed(modifiers[index])} · Salvaguarda ${signed(modifiers[index] + (trained ? bonus : 0))}`;
    const list = $('score-skills-' + index);
    list.replaceChildren(...skills.filter(skill => skillDetails[skill]?.startsWith(ability + ' por padrão.')).map(skill => {
      const line = document.createElement('div');
      const proficient = proficiencies.includes(skill);
      const expert = expertise.includes(skill);
      const untrained = classEntry?.english === 'Bard' && level >= 2 ? Math.floor(bonus / 2) : 0;
      line.textContent = `${skillLabel(skill)} ${signed(modifiers[index] + (proficient ? bonus * (expert ? 2 : 1) : untrained))}`;
      return line;
    }));
  }
  const expertPerception = expertise.includes('Perception');
  const passive = 10 + modifiers[4] + (proficiencies.includes('Perception')
    ? bonus * (expertPerception ? 2 : 1)
    : classEntry?.english === 'Bard' && level >= 2 ? Math.floor(bonus / 2) : 0);
  const initiative = modifiers[1] + (sheetField('talents').value.split(',').some(feat => feat.trim() === 'Alert') ? bonus : 0)
    + (level >= 3 && canonicalSubclass(sheetField('subclass').value) === 'Gloom Stalker' ? modifiers[4] : 0);
  $('sheet-derived').textContent = `Proficiência +${bonus} · Iniciativa ${signed(initiative)} · Percepção passiva ${passive}${classEntry?.hitDie ? ` · Dados de Vida: ${level}d${classEntry.hitDie}` : ''}`;
  for (let index = 1; index <= 9; index++) {
    const total = spellSlots(classEntry, level, choice?.subclass ?? canonicalSubclass(sheetField('subclass').value))[index - 1];
    $('slot-total-' + index).textContent = ` de ${total}`;
    const field = sheetField('slot' + index) as HTMLInputElement;
    field.max = String(total);
    if (Number(field.value) > total) field.value = String(total);
  }
  const spellChoices: Record<string, number> = { bardo: 5, bruxo: 5, clerigo: 4, druida: 4,
    feiticeiro: 5, mago: 3, paladino: 5, patrulheiro: 4 };
  const override = abilities.findIndex(ability => normalizeRule(ability) === normalizeRule(sheetField('spellAbility').value));
  const index = override >= 0 ? override : arcaneSubclass(choice?.subclass ?? canonicalSubclass(sheetField('subclass').value)) ? 3 : spellChoices[className];
  $('spell-derived').textContent = index === undefined ? 'Conjuração conforme as características escolhidas.'
    : `${abilities[index]} · Modificador ${modifiers[index] >= 0 ? '+' : ''}${modifiers[index]} · CD ${8 + bonus + modifiers[index]} · Ataque mágico ${bonus + modifiers[index] >= 0 ? '+' : ''}${bonus + modifiers[index]}`;
}
sheetForm.addEventListener('input', renderDerived);

function renderMonsterProfile(token: Token): void {
  const profile = $('monster-profile');
  const monster = token.monster;
  profile.hidden = !hosting || !monster;
  profile.replaceChildren();
  if (!hosting || !monster) return;
  const details = ruleCard(`Ficha de criatura · ${monster.name}`, [
    monster.kind, `ND ${monster.cr} · CA ${monster.armor} · PV base ${monster.hp} (${monster.hitDice}) · Iniciativa ${monster.initiative}`,
    'Deslocamentos: ' + monster.speedText, 'Sentidos: ' + monster.senses, ...monster.stats.split('\n').filter(Boolean),
  ]);
  details.open = true;
  const target = document.createElement('select');
  target.setAttribute('aria-label', 'Alvo da ação da criatura');
  target.append(new Option('Sem alvo', ''), ...(table?.tokens ?? [])
    .filter(entry => entry.scene === token.scene && entry.id !== token.id).map(entry => new Option(entry.name, entry.id)));
  details.append(target);
  const sections: Record<string, string> = { Traits: 'Traços', Actions: 'Ações', 'Bonus Actions': 'Ações bônus',
    Reactions: 'Reações', 'Legendary Actions': 'Ações lendárias', 'Lair Actions': 'Ações de covil' };
  monster.actions.forEach((action, index) => {
    const card = ruleCard(`${sections[action.section] ?? action.section} · ${action.name}`, [action.description]);
    if (action.section !== 'Traits') {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Usar ação';
      button.onclick = () => send({ type: 'monster:roll', id: token.id, action: index, target: target.value });
      card.append(button);
    }
    details.append(card);
  });
  profile.append(details);
}
const checkedMagic = () => Array.from(document.querySelectorAll<HTMLInputElement>('#magic-choices input:checked'), input => input.value);
const checkedSpellbook = () => Array.from(document.querySelectorAll<HTMLInputElement>('#spellbook-choices input:checked'), input => input.value);
const selectionProgress = (title: string, selected: number, limit: number) => {
  const remaining = limit - selected;
  return `${title}: ${selected} de ${limit} selecionados · ${remaining < 0 ? 'desmarque ' + -remaining : 'faltam ' + remaining}`;
};
function limitSelections(fields: HTMLInputElement[], limit: number): number {
  const count = fields.filter(field => field.checked).length;
  for (const field of fields) field.disabled = !field.checked && count >= limit;
  return count;
}
function refreshSpellbookProgress(): void {
  if (!guided) return;
  const limit = 6 + 2 * (creationLevel() - 1);
  const count = limitSelections(Array.from($('spellbook-choices').querySelectorAll<HTMLInputElement>('input')), limit);
  $('spellbook-limit').textContent = selectionProgress('Grimório', count, limit);
}
function refreshMagicProgress(): void {
  if (!guided) return;
  const [cantripLimit, spellLimit] = spellLimits(classForSheet(), creationLevel(), creationValues.get('subclass') ?? '');
  const choices = $('magic-choices');
  const cantrips = limitSelections(Array.from(choices.querySelectorAll<HTMLInputElement>('[data-magic-kind="cantrip"]')), cantripLimit);
  const spells = limitSelections(Array.from(choices.querySelectorAll<HTMLInputElement>('[data-magic-kind="spell"]')), spellLimit);
  const granted = choices.querySelectorAll('[data-magic-kind="granted"]').length;
  const arcana = [6, 7, 8, 9].flatMap(circle => {
    const fields = Array.from(choices.querySelectorAll<HTMLInputElement>(`[data-magic-kind="arcanum-${circle}"]`));
    return fields.length ? [`Arcano Místico ${circle}º · ${limitSelections(fields, 1)}/1`] : [];
  });
  $('magic-limit').textContent = [
    selectionProgress('Truques', cantrips, cantripLimit), selectionProgress('Magias preparadas', spells, spellLimit),
    granted ? `${granted} concedidas pela subclasse, fora do limite` : '', ...arcana,
  ].filter(Boolean).join(' | ');
}
function renderSpellbook(selected: string[], readOnly = false): void {
  const wizard = classForSheet()?.english === 'Wizard';
  const level = creationLevel();
  $('sheet-spellbook').hidden = !wizard || !guided && !selected.length;
  $('spellbook-limit').textContent = '';
  const available = powers.filter(power => wizard && power.circle! > 0
    && (guided ? canChooseSpell(power, 'Mago', level, '') : selected.includes(power.id)));
  $('spellbook-choices').replaceChildren(...available.map(power => {
    const label = document.createElement('label');
    label.className = 'field';
    const field = document.createElement('input');
    field.type = 'checkbox';
    field.value = power.id;
    field.checked = selected.includes(power.id);
    field.disabled = readOnly || !guided;
    field.onchange = () => { refreshSpellbookProgress(); renderMagic(checkedMagic()); };
    label.append(field, ` ${power.name} · ${power.circle}º círculo`);
    return label;
  }));
  if (wizard) refreshSpellbookProgress();
}
function renderMagic(selected: string[], readOnly = false): void {
  const className = normalizeRule(sheetField('className').value);
  const level = Number(sheetField('level').value);
  const subclass = guided ? creationValues.get('subclass') ?? '' : canonicalSubclass(sheetField('subclass').value);
  const wizardBook = guided && classForSheet()?.english === 'Wizard' ? new Set(checkedSpellbook()) : undefined;
  const spells = powers.filter(power => canChooseSpell(power, className, level, subclass)
    && (!wizardBook || power.circle === 0 || wizardBook.has(power.id))
    && (!readOnly || selected.includes(power.id)));
  const [cantrips, prepared] = spellLimits(classForSheet(), level, subclass);
  $('sheet-magic').hidden = !spells.length && (!guided || !cantrips && !prepared);
  $('magic-limit').textContent = '';
  $('magic-choices').replaceChildren(...spells.map(spell => {
    const label = document.createElement('label');
    label.className = 'field';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.value = spell.id;
    const granted = grantedSubclassSpell(spell.name, subclass, level);
    box.checked = granted || selected.includes(spell.id);
    box.disabled = readOnly || granted;
    box.dataset.magicKind = granted ? 'granted' : spell.circle === 0 ? 'cantrip'
      : isArcanum(classForSheet(), spell.circle ?? 0) ? 'arcanum-' + spell.circle : 'spell';
    box.onchange = refreshMagicProgress;
    label.append(box, ` ${spell.name} (${spell.circle === 0 ? 'truque' : `${spell.circle}º círculo`})${granted ? ' · concedida pela subclasse' : ''}`);
    return label;
  }));
  refreshMagicProgress();
}
for (const field of ['className', 'level', 'background', 'species']) sheetField(field).oninput = () => {
  renderCreationOptions();
  if (field === 'className' || field === 'level') {
    updateSubclassOptions();
    renderSpellbook(checkedSpellbook());
    renderMagic(checkedMagic());
  }
};
function updateSubclassOptions(): void {
  $('sheet-subclass-options').replaceChildren(...subclassesFor().map(name => new Option(subclassLabel(name))));
}
sheetField('subclass').oninput = () => renderMagic(checkedMagic());
$('open-sheet').onclick = () => {
  const token = table?.tokens.find(entry => entry.id === selectedToken);
  if (token) openSheet(token);
};
function openSheet(token: Token): void {
  if (sheetDialog.open) return;
  sheetToken = token.id;
  const sheet: Sheet = token.sheet ?? { level: table?.level ?? 1, className: '', species: '', background: '',
    scores: [10, 10, 10, 10, 10, 10], hp: 8, maxHp: 8, armor: 10, speed: 30, notes: '' };
  const { scores, weapon, magic, spellbook, details, inventory, equippedArmor, size, creation: storedChoices, progression: storedProgress, ...fields } = sheet;
  for (const [name, value] of Object.entries(fields)) sheetField(name).value = String(value);
  sheetField('className').value = reference?.classes.find(entry => ruleKey(entry.name) === ruleKey(sheet.className))?.name ?? sheet.className;
  const species = ruleKey(sheet.species);
  sheetField('species').value = reference?.species.find(entry => [ruleKey(entry.name), ruleKey(entry.english)].includes(species))?.name
    ?? (species === 'drow' ? 'Elfo Drow' : species === 'wood elf' ? 'Elfo da Floresta' : sheet.species);
  sheetField('characterName').value = sheet.characterName ?? token.name;
  for (const name of ['alignment', 'languages', 'skills', 'talents'] as const) sheetField(name).value = sheet[name] ?? '';
  sheetField('skills').value = (sheet.skills ?? '').split(/[,;\n]/).map(skillLabel).join(', ');
  const readOnly = !hosting && !!token.sheet;
  $('sheet-carried').hidden = !token.sheet;
  $('sheet-carried-load').textContent = `Carga ${kg(carriedGrams(sheet))} de ${kg(loadLimits(sheet).carry)}`;
  $('sheet-carried-items').replaceChildren(...carriedStacks(sheet).map(stack => {
    const row = document.createElement('li');
    row.textContent = `${stack.quantity} × ${stack.name} · ${kg(stack.grams * stack.quantity)}`;
    return row;
  }));
  guided = !hosting && !token.sheet;
  renderedRolls = JSON.stringify(token.attributeRolls ?? []);
  awaitingAttributeRoll = false;
  $('reset-attribute-roll').hidden = !hosting || !token.owner || !!token.sheet || !token.attributeRolls?.length || !attributeToken();
  savedCreation = storedChoices;
  creationValues.clear();
  $('guided-creation').hidden = !guided;
  $('attribute-creation').hidden = !guided;
  showSheetIssues([]);
  for (const field of Array.from(sheetForm.elements)) {
    if (field instanceof HTMLTextAreaElement) field.readOnly = readOnly;
    if (field instanceof HTMLSelectElement) field.disabled = readOnly;
    if (field instanceof HTMLInputElement) {
      field.disabled = readOnly && field.type === 'checkbox';
      field.readOnly = readOnly || (!hosting && (field.name === 'level' || field.name === 'speed'));
    }
  }
  $('sheet-readonly').hidden = !readOnly;
  $('save-sheet').hidden = readOnly;
  $('standard-scores').hidden = readOnly;
  $('starting-hp').hidden = readOnly || guided;
  for (const name of ['className', 'species', 'background']) sheetField(name).required = !readOnly && (!!token.needsSheet || !hosting);
  setCreationScores(guided ? [] : scores);
  abilities.forEach((_, index) => {
    sheetField('score' + index).parentElement!.hidden = guided;
    $('attribute-base-' + index).parentElement!.hidden = !guided;
    $('attribute-total-' + index).hidden = !guided;
  });
  for (const key of sheetNotes) sheetField(key).value = details?.notes[key] ?? '';
  if (size) sheetField('size').value = creatureSizes[size];
  sheetField('subclass').value = subclassLabel(sheetField('subclass').value);
  updateSubclassOptions();
  for (const key of sheetCounters) sheetField(key).value = String(details?.counters[key] ?? 0);
  for (let index = 1; index <= 9; index++) sheetField('slot' + index).value = String(details?.slots[index - 1]?.spent ?? 0);
  $<HTMLInputElement>('sheet-inspiration').checked = details?.inspiration ?? false;
  $<HTMLInputElement>('sheet-shield').checked = details?.shield ?? false;
  for (const name of ['languages', 'skills', 'talents', 'hp', 'maxHp', 'armor', ...Object.keys(frontTextFields), ...Object.keys(frontNumbers), 'spellAbility']) {
    const field = sheetField(name);
    field.parentElement!.hidden = guided;
  }
  for (const name of Object.keys(backNumbers)) sheetField(name).parentElement!.hidden = guided;
  sheetField('secondWindSpent').parentElement!.hidden = guided || classForSheet()?.english !== 'Fighter';
  for (const counter of ['deathSuccess', 'deathFailure']) sheetField(counter).parentElement!.hidden = guided || readOnly && sheet.hp > 0;
  $('sheet-slots').hidden = guided;
  $('sheet-spellbook').hidden = !guided && !spellbook?.length;
  renderSpellbook(spellbook ?? [], readOnly);
  sheetField('weaponName').closest('details')!.hidden = guided;
  $('sheet-inspiration').parentElement!.hidden = guided;
  renderCreationOptions();
  renderMagic(magic ?? [], readOnly);
  renderDerived();
  renderMonsterProfile(token);
  $('sheet-title').textContent = token.name;
  const archived = table?.archivedCharacters?.some(entry => entry.id === token.id);
  $('ability-roll').hidden = !token.sheet || !!archived;
  sheetField('weaponName').value = weapon?.name ?? '';
  sheetField('weaponDice').value = weapon?.dice ?? '';
  $<HTMLSelectElement>('weapon-ability').value = String(weapon?.ability ?? 0);
  $<HTMLInputElement>('weapon-proficiency').checked = weapon?.proficient ?? false;
  $('attack-roll').hidden = !weapon || !!archived;
  $('attack-button').textContent = weapon ? `Atacar com ${weapon.name}` : 'Rolar ataque e dano';
  const targets = table!.tokens.filter(entry => entry.scene === token.scene && entry.id !== token.id);
  $('attack-target').replaceChildren(new Option('Sem alvo', ''), ...targets.map(entry => new Option(entry.name, entry.id)));
  sheetDialog.showModal();
  sheetDialog.scrollTop = 0;
}
$('close-sheet').onclick = () => sheetDialog.close();
$('reset-attribute-roll').onclick = () => {
  if (window.confirm('Apagar a rolagem atual e liberar outra tentativa para o jogador?')) send({ type: 'attributes:reset', id: sheetToken });
};
type SheetIssue = { message: string; target?: HTMLElement };
let sheetSaveTimer: number | undefined;
function finishSheetSave(): void {
  window.clearTimeout(sheetSaveTimer);
  sheetSaveTimer = undefined;
  const button = $<HTMLButtonElement>('save-sheet');
  button.disabled = false;
  button.textContent = 'Salvar ficha';
}
sheetDialog.onclose = () => { sheetToken = ''; finishSheetSave(); };
function focusSheetIssue(target?: HTMLElement): void {
  if (target && !target.isConnected && target.dataset.choice) target = guidedIssueTarget(target.dataset.choice);
  if (!target) return;
  for (let parent = target.parentElement; parent; parent = parent.parentElement) {
    if (parent instanceof HTMLDetailsElement) parent.open = true;
  }
  if (target.tabIndex < 0) target.tabIndex = -1;
  target.scrollIntoView({ block: 'center' });
  target.focus({ preventScroll: true });
}
function showSheetIssues(issues: SheetIssue[]): void {
  const list = $('sheet-errors-list');
  sheetForm.querySelectorAll('[aria-invalid=true]').forEach(field => field.removeAttribute('aria-invalid'));
  list.replaceChildren(...issues.map(issue => {
    const row = document.createElement('li');
    if (!issue.target) { row.textContent = issue.message; return row; }
    issue.target.setAttribute('aria-invalid', 'true');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = issue.message;
    button.onclick = () => focusSheetIssue(issue.target);
    row.append(button);
    return row;
  }));
  $('sheet-errors').hidden = !issues.length;
}
function guidedIssueTarget(field: string): HTMLElement | undefined {
  if (field.startsWith('score')) {
    const choices = Array.from(sheetForm.querySelectorAll<HTMLSelectElement>('[id^="attribute-base-"]'));
    return choices.find(select => !select.value && !select.disabled) ?? choices[0];
  }
  if (field === 'attribute-roll') return $('attribute-roll');
  const exact = sheetForm.querySelector<HTMLElement>(`[data-choice="${field}"]`);
  if (exact) return exact;
  const named = sheetForm.elements.namedItem(field);
  if (named instanceof HTMLElement && !named.closest('[hidden]')) return named;
  const group = Array.from(creationOptions.querySelectorAll<HTMLSelectElement>(`[data-choice^="${field}"]`));
  return group.find(select => !select.value) ?? group[0];
}
sheetForm.onsubmit = event => {
  event.preventDefault();
  const token = table?.tokens.find(entry => entry.id === sheetToken)
    ?? table?.archivedCharacters?.find(entry => entry.id === sheetToken);
  if (!token || (!hosting && token.sheet) || sheetSaveTimer !== undefined) return;
  const value = (name: string) => sheetField(name).value;
  const issues: SheetIssue[] = [];
  const add = (message: string, target?: HTMLElement) => {
    if (target && issues.some(issue => issue.target === target)) return;
    issues.push({ message, target });
  };
  for (const field of Array.from(sheetForm.elements)) {
    if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)
      || !field.willValidate || field.closest('[hidden]')) continue;
    const missing = field.required && !field.value.trim();
    if (!missing && field.validity.valid) continue;
    const title = field.labels?.[0]?.childNodes[0]?.textContent?.trim() || 'Campo da ficha';
    add(missing ? `${title}: preencha este campo.` : `${title}: ${field.validationMessage}`, field);
  }
  const creation = guided ? currentCreation() : undefined;
  if (creation) {
    if (value('alignment') && !alignments.includes(value('alignment'))) add('Escolha um alinhamento da lista ou deixe em branco.', sheetField('alignment'));
    for (const issue of creationIssues(creation, value('background'), classForSheet()?.english ?? '', creationLevel(), skills, speciesForSheet(), subclassesFor(), attributeToken()?.attributeRolls)) {
      add(issue.message, guidedIssueTarget(issue.field));
    }
    const english = classForSheet()?.english ?? '';
    if (english) {
      for (const step of startingAdvancement(creation, value('background'), english, creationLevel()).steps) {
        if (!step.valid) add(`Complete a escolha do nível ${step.level}.`, guidedIssueTarget('advance' + step.level));
      }
      if (additionalStyleAtStart(english, creationLevel(), creation.subclass) && !creation.additionalStyle) {
        add('Escolha o segundo estilo de luta do Campeão no nível 7.', guidedIssueTarget('additionalStyle'));
      }
    }
    const level = creationLevel();
    const [cantrips, prepared] = spellLimits(classForSheet(), level, creation.subclass);
    const selected = powers.filter(power => checkedMagic().includes(power.id) && !grantedSubclassSpell(power.name, creation.subclass, level));
    const bookLimit = 6 + 2 * (level - 1);
    const bookCount = checkedSpellbook().length;
    const cantripCount = selected.filter(power => power.circle === 0).length;
    const spellCount = selected.filter(power => power.circle! > 0 && !isArcanum(classForSheet(), power.circle ?? 0)).length;
    if (classForSheet()?.english === 'Wizard' && bookCount !== bookLimit) add(selectionProgress('Grimório', bookCount, bookLimit), $('sheet-spellbook'));
    if (cantripCount !== cantrips) add(selectionProgress('Truques', cantripCount, cantrips), $('magic-choices').querySelector<HTMLElement>('[data-magic-kind="cantrip"]:enabled') ?? $('sheet-magic'));
    if (spellCount !== prepared) add(selectionProgress('Magias preparadas', spellCount, prepared), $('magic-limit'));
    if (classForSheet()?.english === 'Warlock') {
      const missing = [6, 7, 8, 9].filter(circle => level >= 11 + (circle - 6) * 2 && selected.filter(power => power.circle === circle).length !== 1);
      if (missing.length) add('Escolha um Arcano Místico por círculo desbloqueado: ' + missing.join(', ') + '.', $('sheet-magic'));
    }
  }
  const hp = Number(value('hp'));
  const maxHp = Number(value('maxHp'));
  const weaponName = value('weaponName').trim();
  const dice = value('weaponDice');
  const details: SheetDetails = {
    notes: Object.fromEntries(sheetNotes.map(name => [name, name === 'subclass' ? canonicalSubclass(value(name)) : value(name)])),
    counters: Object.fromEntries(sheetCounters.map(name => [name, Number(value(name))])),
    inspiration: $<HTMLInputElement>('sheet-inspiration').checked, shield: $<HTMLInputElement>('sheet-shield').checked,
    slots: Array.from({ length: 9 }, (_, index) => ({ total: 0, spent: Number(value('slot' + (index + 1))) })),
  };
  if (hp > maxHp) add('Os PV atuais não podem ultrapassar os PV máximos.', sheetField('hp'));
  const damage = dice.match(/^(\d{0,2})d(\d{1,4})$/i);
  if (weaponName && (!damage || Number(damage[1] || 1) < 1 || Number(damage[2]) < 2)) {
    add('Informe os dados de dano da arma, como 1d8.', sheetField('weaponDice'));
  }
  showSheetIssues(issues);
  if (issues.length) {
    focusSheetIssue(issues[0].target);
    return;
  }
  const button = $<HTMLButtonElement>('save-sheet');
  button.disabled = true;
  button.textContent = 'Salvando…';
  sheetSaveTimer = window.setTimeout(() => {
    finishSheetSave();
    showSheetIssues([{ message: 'A mesa não confirmou o salvamento. Confira a conexão e tente novamente.' }]);
  }, 8000);
  act({ kind: 'sheet', id: sheetToken, sheet: {
    characterName: value('characterName'), alignment: value('alignment'), languages: value('languages'),
    skills: value('skills').split(/[,;\n]/).map(canonicalSkill).filter(Boolean).join(', '), talents: value('talents'), creation,
    size: (Object.keys(creatureSizes) as NonNullable<Sheet['size']>[]).find(size => creatureSizes[size] === value('size')),
    magic: checkedMagic(), spellbook: checkedSpellbook(), details,
    level: Number(value('level')), className: value('className'), species: value('species'), background: value('background'),
    scores: abilities.map((_, index) => Number(value('score' + index))),
    hp, maxHp, armor: Number(value('armor')), speed: Number(value('speed')), notes: value('notes'),
    weapon: weaponName ? { name: weaponName, dice, ability: Number($<HTMLSelectElement>('weapon-ability').value),
      proficient: $<HTMLInputElement>('weapon-proficiency').checked } : undefined,
  } });
};
for (const name of ['hp', 'maxHp']) sheetField(name).oninput = () => sheetField('hp').setCustomValidity('');
for (const name of ['weaponName', 'weaponDice']) sheetField(name).oninput = () => sheetField('weaponDice').setCustomValidity('');
$('ability-roll').onsubmit = event => {
  event.preventDefault();
  send({ type: 'ability:roll', id: sheetToken, ability: Number($<HTMLSelectElement>('ability').value),
    proficiency: $<HTMLInputElement>('proficiency').checked,
    mode: $<HTMLSelectElement>('ability-mode').value as Extract<ClientMessage, { type: 'ability:roll' }>['mode'] });
  sheetDialog.close();
};
$('attack-roll').onsubmit = event => {
  event.preventDefault();
  send({ type: 'attack:roll', id: sheetToken, target: $<HTMLSelectElement>('attack-target').value,
    mode: $<HTMLSelectElement>('ability-mode').value as Extract<ClientMessage, { type: 'attack:roll' }>['mode'] });
  sheetDialog.close();
};
$('request-check').onsubmit = event => {
  event.preventDefault();
  const targets = Array.from($<HTMLSelectElement>('transfer-users').selectedOptions, option => option.value);
  if (!targets.length) return log('Selecione quem deve fazer o teste.', 'sys');
  const [kind, stat] = $<HTMLSelectElement>('check-stat').value.split(':');
  send({ type: 'check:request', name: $<HTMLInputElement>('check-name').value,
    dc: $<HTMLInputElement>('check-dc').valueAsNumber, users: targets,
    skill: kind === 'skill' ? stat : undefined, save: kind === 'save' ? Number(stat) : undefined });
};

function showCheck(id: string, name: string, modifier?: number): void {
  const existing = document.getElementById('check-' + id);
  if (existing) {
    const field = existing.querySelector('input');
    if (field && modifier !== undefined) { field.value = String(modifier); field.readOnly = true; }
    return;
  }
  const form = document.createElement('form');
  form.id = 'check-' + id;
  const label = document.createElement('label');
  label.textContent = name + (modifier === undefined ? ' · Modificador' : ' · Bônus da ficha');
  const bonus = document.createElement('input');
  bonus.type = 'number';
  bonus.min = '-99';
  bonus.max = '99';
  bonus.value = String(modifier ?? 0);
  bonus.readOnly = modifier !== undefined;
  bonus.required = true;
  label.append(bonus);
  const mode = document.createElement('select');
  mode.setAttribute('aria-label', 'Modo da rolagem');
  mode.append(new Option('Normal', 'normal'), new Option('Vantagem', 'advantage'), new Option('Desvantagem', 'disadvantage'));
  const button = document.createElement('button');
  button.textContent = 'Confirmar teste';
  form.append(label, mode, button);
  form.onsubmit = event => {
    event.preventDefault();
    send({ type: 'check:roll', id, bonus: bonus.valueAsNumber,
      mode: mode.value as Extract<ClientMessage, { type: 'check:roll' }>['mode'] });
  };
  $('checks').append(form);
}
void loadWorlds(localStorage.getItem('vtt.lastWorld') ?? undefined);
setTimeout(() => { if (updateLock && $('update').hidden) unlock(); }, 20000); // segurança: nunca deixa travado
void window.vtt.version().then(v => { $('version').textContent = 'v' + v; });
setBusy(false);
