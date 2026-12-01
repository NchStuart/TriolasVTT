import type { CampaignInfo, ChatMessage, ClientMessage, Monster, Power, Role, RuleFeature, RulesReference, Scene, ServerMessage, Sheet, SheetDetails, Table, TableAction, Token, UserInfo } from '../shared/protocol';

// Mantenha em sincronia com src/shared/protocol.ts (o renderer só importa tipos).
const PROTOCOL_VERSION = 4;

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
let reference: RulesReference | undefined;
const promptedSheets = new Set<string>();
let placement: 'spawn' | 'transfer' | 'calibrate' | undefined;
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
    case 'character:requests':
      $('character-requests').hidden = !msg.requests.length;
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
      reference = msg.reference;
      const options = (names: string[]) => names.map(name => new Option(name, name));
      $('srd-classes').replaceChildren(...options(reference?.classes.map(entry => entry.name) ?? []));
      $('srd-species').replaceChildren(...options([...(reference?.species.map(entry => entry.name) ?? []), 'Elfo Drow', 'Elfo da Floresta']));
      renderCatalog();
      renderTable();
      break;
    case 'monsters': monsters = msg.monsters; renderMonsterOptions(); break;
    case 'check': showCheck(msg.id, msg.name); break;
    case 'check:done': document.getElementById('check-' + msg.id)?.remove(); break;
    case 'chat': log(`${msg.from}: ${msg.text}`); break;
    case 'chat:clear': $('log').replaceChildren(); break;
    case 'error': log(msg.message, 'sys'); break;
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

function renderTable(): void {
  if (!table) return;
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
  $('turn-master').hidden = !hosting || !scene;
  if (hosting && scene) renderTurnOrder(scene, tokens.filter(token => token.sheet && !token.needsSheet));
  $('turn-exit').hidden = !hosting || !turn;
  renderPowers(selected);
  $('token-actions').hidden = !hosting || !selectedToken;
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
      const remaining = Math.max(0, selected.sheet.speed - (turn ? selected.movementSpent ?? 0 : 0));
      $('map-status').append(` Deslocamento: ${Number(remaining.toFixed(1))} de ${selected.sheet.speed} pés${turn ? ' neste turno' : ' por clique'}.`);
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
    button.style.left = `${token.x * 100}%`;
    button.style.top = `${token.y * 100}%`;
    button.textContent = token.name;
    button.title = token.name;
    button.setAttribute('aria-pressed', String(selectedToken === token.id));
    button.onclick = event => {
      if (placement || (!hosting && token.owner !== userId)) return;
      event.stopPropagation();
      selectedToken = hosting && selectedToken === token.id ? '' : token.id;
      renderTable();
    };
    return button;
  }));
  if (!hosting && selected?.needsSheet && !promptedSheets.has(selected.id) && !sheetDialog.open) {
    promptedSheets.add(selected.id);
    openSheet(selected);
  }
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

function ruleCard(title: string, paragraphs: string[]): HTMLDetailsElement {
  const card = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = title;
  card.append(summary, ...paragraphs.filter(Boolean).map(text => {
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    return paragraph;
  }));
  return card;
}

function featureCard(feature: RuleFeature): HTMLDetailsElement {
  const card = ruleCard(`${feature.level ? `Nível ${feature.level} · ` : ''}${feature.name}${feature.subclass ? ` · ${feature.subclass}` : ''}`,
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
    sheet?.magic, sheet?.talents, sheet?.details?.notes.subclass, sheet?.details?.notes.traits, powers.length, skills.length]);
  if (bar.dataset.actor === key) return;
  bar.dataset.actor = key;
  bar.replaceChildren();
  bar.hidden = !token || !sheet;
  if (!token || !sheet) return;
  const species = ruleKey(sheet.species);
  const entries = powers.filter(power => sheet.level >= power.minLevel
    && (!power.spell || (sheet.magic?.includes(power.id) && spellLevel(power, sheet.className) <= sheet.level))
    && (power.classes.includes(ruleKey(sheet.className)) || power.species === species || (power.species === 'anao' && species === 'dwarf')));
  bar.hidden = !entries.length && !skills.length;
  if (skills.length) {
    const form = document.createElement('form');
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Perícia');
    select.append(...skills.map(skill => new Option(skill)));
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
    const launch = document.createElement('button');
    launch.textContent = 'Usar na mesa';
    launch.onclick = () => send({ type: 'power:use', id: token.id, power: power.id });
    card.append(launch);
    bar.append(card);
  }
  const characterClass = reference?.classes.find(entry => ruleKey(entry.name) === ruleKey(sheet.className));
  const subclass = normalizeRule(sheet.details?.notes.subclass ?? '');
  if (!hosting) {
    bar.hidden = false;
    bar.prepend(ruleCard('Meu personagem', [
      `${characterClass?.name ?? sheet.className} · nível ${sheet.level}`,
      sheet.details?.notes.subclass ? `Subclasse: ${sheet.details.notes.subclass}` : '',
      sheet.background ? `Antecedente: ${sheet.background}` : '',
      sheet.talents ? `Talentos: ${sheet.talents}` : '',
    ]));
  }
  if (characterClass) {
    const card = ruleCard('Características de classe', []);
    card.append(...characterClass.abilities.filter(feature => (feature.level ?? 0) <= sheet.level
      && (!feature.subclass || normalizeRule(feature.subclass) === subclass)).map(featureCard));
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
  const remaining = Math.max(0, (token.sheet?.speed ?? 0) - (scene.turn ? token.movementSpent ?? 0 : 0));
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
  const modifier = document.createElement('output');
  modifier.id = 'score-modifier-' + index;
  const skillList = document.createElement('div');
  skillList.id = 'score-skills-' + index;
  card.append(title, label, modifier, skillList);
  $('sheet-abilities').append(card);
  $<HTMLSelectElement>('ability').add(new Option(name, String(index)));
  $<HTMLSelectElement>('weapon-ability').add(new Option(name, String(index)));
}
const sheetField = (name: string) => sheetForm.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement;
const frontTextFields = {
  subclass: 'Subclasse', size: 'Tamanho', saveProficiencies: 'Salvaguardas proficientes', armorTraining: 'Treinamento em armaduras',
  weapons: 'Proficiência em armas', tools: 'Proficiência em ferramentas', traits: 'Traços de espécie e características',
};
const backTextFields = {
  spellAbility: 'Atributo de conjuração', appearance: 'Aparência', story: 'História e personalidade',
  equipment: 'Equipamento', attunement: 'Itens sintonizados',
};
const frontNumbers = { xp: 'XP', tempHp: 'PV temporários', hitDiceSpent: 'Dados de Vida gastos',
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
  [15, 14, 13, 12, 10, 8].forEach((score, index) => { sheetField('score' + index).value = String(score); });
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
  const row = classEntry?.rows[level - 1];
  const bonus = row?.bonus ?? 2 + Math.floor((level - 1) / 4);
  const modifiers = abilities.map((_, index) => Math.floor(((Number(sheetField('score' + index).value) || 10) - 10) / 2));
  const proficiencies = sheetField('skills').value.split(/[,;\n]/).map(normalizeRule);
  const saves = sheetField('saveProficiencies').value.split(/[,;\n]/).map(normalizeRule);
  const signed = (value: number) => (value >= 0 ? '+' : '') + value;
  for (const [index, ability] of abilities.entries()) {
    const trained = saves.includes(normalizeRule(ability));
    $('score-modifier-' + index).textContent = `Mod. ${signed(modifiers[index])} · Salvaguarda ${signed(modifiers[index] + (trained ? bonus : 0))}`;
    const list = $('score-skills-' + index);
    list.replaceChildren(...skills.filter(skill => skillDetails[skill]?.startsWith(ability + ' por padrão.')).map(skill => {
      const line = document.createElement('div');
      const proficient = proficiencies.includes(normalizeRule(skill));
      line.textContent = `${skill} ${signed(modifiers[index] + (proficient ? bonus : 0))}`;
      return line;
    }));
  }
  const passive = 10 + modifiers[4] + (proficiencies.includes('perception') || proficiencies.includes('percepcao') ? bonus : 0);
  $('sheet-derived').textContent = `Proficiência +${bonus} · Iniciativa ${signed(modifiers[1])} · Percepção passiva ${passive}${classEntry?.hitDie ? ` · Dados de Vida: ${level}d${classEntry.hitDie}` : ''}`;
  for (let index = 1; index <= 9; index++) {
    const total = row?.slots[index - 1] ?? (row?.pactCircle === index ? row.pactSlots ?? 0 : 0);
    $('slot-total-' + index).textContent = ` de ${total}`;
    const field = sheetField('slot' + index) as HTMLInputElement;
    field.max = String(total);
    if (Number(field.value) > total) field.value = String(total);
  }
  const spellChoices: Record<string, number> = { bardo: 5, bruxo: 5, clerigo: 4, druida: 4,
    feiticeiro: 5, mago: 3, paladino: 5, patrulheiro: 4 };
  const override = abilities.findIndex(ability => normalizeRule(ability) === normalizeRule(sheetField('spellAbility').value));
  const index = override >= 0 ? override : spellChoices[className];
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
function renderMagic(selected: string[], readOnly = false): void {
  const className = normalizeRule(sheetField('className').value);
  const level = Number(sheetField('level').value);
  const spells = powers.filter(power => power.spell && spellLevel(power, className) <= level
    && (!readOnly || selected.includes(power.id)));
  $('sheet-magic').hidden = !spells.length;
  $('magic-choices').replaceChildren(...spells.map(spell => {
    const label = document.createElement('label');
    label.className = 'field';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.value = spell.id;
    box.checked = selected.includes(spell.id);
    box.disabled = readOnly;
    label.append(box, ` ${spell.name} (${spell.circle === 0 ? 'truque' : `${spell.circle}º círculo`})`);
    return label;
  }));
}
sheetField('className').oninput = () => renderMagic(checkedMagic());
sheetField('level').oninput = () => renderMagic(checkedMagic());
$('open-sheet').onclick = () => {
  const token = table?.tokens.find(entry => entry.id === selectedToken);
  if (token) openSheet(token);
};
function openSheet(token: Token): void {
  if (sheetDialog.open) return;
  sheetToken = token.id;
  const sheet: Sheet = token.sheet ?? { level: table?.level ?? 1, className: '', species: '', background: '',
    scores: [10, 10, 10, 10, 10, 10], hp: 8, maxHp: 8, armor: 10, speed: 30, notes: '' };
  const { scores, weapon, magic, details, ...fields } = sheet;
  for (const [name, value] of Object.entries(fields)) sheetField(name).value = String(value);
  sheetField('className').value = reference?.classes.find(entry => ruleKey(entry.name) === ruleKey(sheet.className))?.name ?? sheet.className;
  const species = ruleKey(sheet.species);
  sheetField('species').value = reference?.species.find(entry => [ruleKey(entry.name), ruleKey(entry.english)].includes(species))?.name
    ?? (species === 'drow' ? 'Elfo Drow' : species === 'wood elf' ? 'Elfo da Floresta' : sheet.species);
  sheetField('characterName').value = sheet.characterName ?? token.name;
  for (const name of ['alignment', 'languages', 'skills', 'talents'] as const) sheetField(name).value = sheet[name] ?? '';
  sheetField('skills').value = (sheet.skills ?? '').split(/[,;\n]/).map(name => skillAliases[normalizeRule(name)] ?? name.trim()).join(', ');
  const readOnly = !hosting && !!token.sheet;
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
  $('starting-hp').hidden = readOnly;
  for (const name of ['className', 'species', 'background']) sheetField(name).required = !readOnly && (!!token.needsSheet || !hosting);
  renderMagic(magic ?? [], readOnly);
  scores.forEach((score, index) => { sheetField('score' + index).value = String(score); });
  for (const key of sheetNotes) sheetField(key).value = details?.notes[key] ?? '';
  for (const key of sheetCounters) sheetField(key).value = String(details?.counters[key] ?? 0);
  for (let index = 1; index <= 9; index++) sheetField('slot' + index).value = String(details?.slots[index - 1]?.spent ?? 0);
  $<HTMLInputElement>('sheet-inspiration').checked = details?.inspiration ?? false;
  $<HTMLInputElement>('sheet-shield').checked = details?.shield ?? false;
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
sheetDialog.onclose = () => { sheetToken = ''; };
sheetForm.onsubmit = event => {
  event.preventDefault();
  const token = table?.tokens.find(entry => entry.id === sheetToken)
    ?? table?.archivedCharacters?.find(entry => entry.id === sheetToken);
  if (!token || (!hosting && token.sheet)) return;
  const value = (name: string) => sheetField(name).value;
  const hp = Number(value('hp'));
  const maxHp = Number(value('maxHp'));
  const weaponName = value('weaponName').trim();
  const dice = value('weaponDice');
  const details: SheetDetails = {
    notes: Object.fromEntries(sheetNotes.map(name => [name, value(name)])),
    counters: Object.fromEntries(sheetCounters.map(name => [name, Number(value(name))])),
    inspiration: $<HTMLInputElement>('sheet-inspiration').checked, shield: $<HTMLInputElement>('sheet-shield').checked,
    slots: Array.from({ length: 9 }, (_, index) => ({ total: 0, spent: Number(value('slot' + (index + 1))) })),
  };
  if (hp > maxHp) {
    sheetField('hp').setCustomValidity('Os PV atuais não podem ultrapassar os PV máximos.');
    sheetField('hp').reportValidity();
    return;
  }
  const damage = dice.match(/^(\d{0,2})d(\d{1,4})$/i);
  if (weaponName && (!damage || Number(damage[1] || 1) < 1 || Number(damage[2]) < 2)) {
    sheetField('weaponDice').setCustomValidity('Informe os dados de dano, como 1d8.');
    sheetField('weaponDice').reportValidity();
    return;
  }
  act({ kind: 'sheet', id: sheetToken, sheet: {
    characterName: value('characterName'), alignment: value('alignment'), languages: value('languages'),
    skills: value('skills'), talents: value('talents'),
    magic: checkedMagic(), details,
    level: Number(value('level')), className: value('className'), species: value('species'), background: value('background'),
    scores: abilities.map((_, index) => Number(value('score' + index))),
    hp, maxHp, armor: Number(value('armor')), speed: Number(value('speed')), notes: value('notes'),
    weapon: weaponName ? { name: weaponName, dice, ability: Number($<HTMLSelectElement>('weapon-ability').value),
      proficient: $<HTMLInputElement>('weapon-proficiency').checked } : undefined,
  } });
  sheetDialog.close();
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
  send({ type: 'check:request', name: $<HTMLInputElement>('check-name').value,
    dc: $<HTMLInputElement>('check-dc').valueAsNumber, users: targets });
};

function showCheck(id: string, name: string): void {
  if (document.getElementById('check-' + id)) return;
  const form = document.createElement('form');
  form.id = 'check-' + id;
  const label = document.createElement('label');
  label.textContent = name + ' · Modificador';
  const bonus = document.createElement('input');
  bonus.type = 'number';
  bonus.min = '-99';
  bonus.max = '99';
  bonus.value = '0';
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
