import type { ClientMessage, Role, ServerMessage, Sheet, Table, TableAction, UserInfo } from '../shared/protocol';

// Mantenha em sincronia com src/shared/protocol.ts (o renderer só importa tipos).
const PROTOCOL_VERSION = 2;

interface VttApi {
  addresses(): Promise<{ iface: string; address: string; kind: string }[]>;
  worlds(): Promise<{ id: string; name: string }[]>;
  startHost(opts: { port: number; worldName: string; worldId: string }): Promise<{ port: number; gmToken: string }>;
  stopHost(): Promise<void>;
  version(): Promise<string>;
  onUpdate(cb: (s: UpdateStatus) => void): void;
}
interface UpdateStatus { state: 'checking' | 'available' | 'downloading' | 'downloaded' | 'none' | 'dev' | 'error'; version?: string; percent?: number }
declare global { interface Window { vtt: VttApi } }

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const nameInput = $<HTMLInputElement>('name');
let sock: WebSocket | null = null;
let hosting = false;
let updateLock = true; // botões travados enquanto verifica/baixa atualização
let table: Table | undefined;
let users: UserInfo[] = [];
let userId = '';
let activeMap = '';
let selectedToken = '';
let sheetToken = '';
let placement: 'spawn' | 'transfer' | undefined;
const sceneImages = new Map<string, string>();

function setBusy(busy: boolean): void {
  ($('host') as HTMLButtonElement).disabled = busy || updateLock;
  ($('join') as HTMLButtonElement).disabled = busy || updateLock;
}

function userKey(): string {
  let k = localStorage.getItem('vtt.userKey');
  if (!k) { k = crypto.randomUUID(); localStorage.setItem('vtt.userKey', k); }
  return k;
}

function connect(host: string, port: number, name: string, gmToken?: string): Promise<{ role: Role; worldName: string; users: UserInfo[] }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://${host}:${port}`);
    let welcomed = false;
    const timer = setTimeout(() => { ws.close(); reject(new Error('Tempo esgotado. Confira o IP, a porta e se o Radmin está conectado.')); }, 8000);
    const hello: ClientMessage = { type: 'hello', protocol: PROTOCOL_VERSION, name, userKey: userKey(), gmToken };
    ws.onopen = () => ws.send(JSON.stringify(hello));
    ws.onmessage = ev => {
      const msg = JSON.parse(ev.data) as ServerMessage;
      if (!welcomed) {
        if (msg.type === 'welcome') { welcomed = true; clearTimeout(timer); sock = ws; userId = msg.userId; resolve({ role: msg.role, worldName: msg.world.name, users: msg.world.users }); }
        else if (msg.type === 'error') { clearTimeout(timer); reject(new Error(msg.message)); }
        return;
      }
      onMessage(msg);
    };
    ws.onclose = () => { clearTimeout(timer); if (!welcomed) reject(new Error('Não foi possível conectar.')); else if (sock === ws) void onDisconnected(); };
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
    case 'users': users = msg.users; renderUsers(users); renderTable(); break;
    case 'table':
      table = msg.table;
      for (const scene of table.scenes) if (scene.image) sceneImages.set(scene.id, scene.image);
      renderTable();
      break;
    case 'check': showCheck(msg.id, msg.name); break;
    case 'check:done': document.getElementById('check-' + msg.id)?.remove(); break;
    case 'chat': log(`${msg.from}: ${msg.text}`); break;
    case 'error': log(msg.message, 'sys'); break;
    // doc:upsert / doc:delete: serão tratados quando existirem fichas, cenas, etc.
  }
}

async function onDisconnected(): Promise<void> {
  sock = null;
  if (hosting) {
    hosting = false;
    await window.vtt.stopHost();
  }
  showHome('Conexão encerrada.');
}

async function showRoom(info: { role: Role; worldName: string; users: UserInfo[] }): Promise<void> {
  $('home').hidden = true; $('room').hidden = false;
  $('room-title').textContent = info.worldName;
  $('role-badge').textContent = info.role === 'gm' ? 'Mestre' : 'Jogador';
  $('log').textContent = '';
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
  $<HTMLDialogElement>('sheet-dialog').close();
  table = undefined;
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
  void loadWorlds();
}

const worldSelect = $<HTMLSelectElement>('worlds');
worldSelect.onchange = () => { $('world-field').hidden = worldSelect.value !== ''; };

async function loadWorlds(): Promise<void> {
  try {
    const previous = worldSelect.value;
    const worlds = await window.vtt.worlds();
    worldSelect.replaceChildren(...worlds.map(world => new Option(world.name, world.id)), new Option('+ Nova campanha', ''));
    if (Array.from(worldSelect.options).some(option => option.value === previous)) worldSelect.value = previous;
    $('world-field').hidden = worldSelect.value !== '';
  } catch (error) {
    if (!$('home-error').textContent) $('home-error').textContent = (error as Error).message;
  }
}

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
    if (hosting) { await window.vtt.stopHost(); hosting = false; }
    showHome((e as Error).message);
  }
}

$('host').onclick = () => {
  const name = requireName(); if (!name) return;
  void run($('host') as HTMLButtonElement, async () => {
    const port = Number($<HTMLInputElement>('host-port').value);
    const info = await window.vtt.startHost({ port, worldName: $<HTMLInputElement>('world').value, worldId: worldSelect.value });
    hosting = true;
    await showRoom(await connect('127.0.0.1', info.port, name, info.gmToken));
  });
};

$('join').onclick = () => {
  const name = requireName(); if (!name) return;
  void run($('join') as HTMLButtonElement, async () => {
    const ip = $<HTMLInputElement>('ip').value.trim();
    if (!ip) throw new Error('Informe o IP do mestre.');
    hosting = false;
    await showRoom(await connect(ip, Number($<HTMLInputElement>('join-port').value), name));
  });
};

$('leave').onclick = async () => {
  const wasHosting = hosting;
  sock?.close(); sock = null;
  if (wasHosting) { await window.vtt.stopHost(); hosting = false; }
  showHome();
};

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
  }
  const scene = table.scenes.find(entry => entry.id === activeMap);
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
  if (!overview.hidden) for (const entry of table.scenes) {
    const who = users.filter(user => user.role === 'player' && (table!.assignments[user.id] ?? table!.defaultScene) === entry.id);
    const row = document.createElement('p');
    row.textContent = `${entry.name} — ${who.map(user => user.name).join(', ') || 'Sem jogadores'}`;
    overview.append(row);
  }
  $('map').hidden = !scene;
  $('map-status').textContent = placement ? 'Clique no mapa para escolher a posição.'
    : scene?.name ?? (activeMap === 'overview' ? 'Jogadores por mapa' : 'Aguardando um mapa do mestre.');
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
  const tokens = table.tokens.filter(token => token.scene === scene?.id);
  if (!tokens.some(token => token.id === selectedToken)) selectedToken = '';
  $('token-actions').hidden = !hosting || !selectedToken;
  $('open-sheet').hidden = !selectedToken;
  if (sheetToken && sheetToken !== selectedToken) $<HTMLDialogElement>('sheet-dialog').close();
  $('tokens').replaceChildren(...tokens.map(token => {
    const button = document.createElement('button');
    button.className = token.hidden ? 'token hidden-token' : 'token';
    button.style.left = `${token.x * 100}%`;
    button.style.top = `${token.y * 100}%`;
    button.textContent = token.name;
    button.title = token.name;
    button.setAttribute('aria-pressed', String(selectedToken === token.id));
    button.onclick = event => {
      if (placement) return;
      event.stopPropagation();
      if (hosting || token.owner === userId) {
        selectedToken = selectedToken === token.id ? '' : token.id;
        renderTable();
      }
    };
    return button;
  }));
}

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
  if (!$<HTMLInputElement>('token-name').value.trim()) return log('Informe o nome do token.', 'sys');
  placement = 'spawn';
  renderTable();
};
$<HTMLSelectElement>('creature').onchange = event => {
  const model = (event.currentTarget as HTMLSelectElement).value;
  const name = $<HTMLInputElement>('token-name');
  if (model === 'goblin-minion' && !name.value.trim()) name.value = 'Lacaio goblin';
};
$('toggle-token').onclick = () => {
  const token = table?.tokens.find(entry => entry.id === selectedToken);
  if (token) act({ kind: 'visibility', id: token.id, hidden: !token.hidden });
};
$('save-notes').onclick = () => act({ kind: 'notes', text: $<HTMLTextAreaElement>('notes').value });
$('remove-token').onclick = () => { if (selectedToken) act({ kind: 'remove', id: selectedToken }); };
$('map').onclick = event => {
  const bounds = $('map').getBoundingClientRect();
  const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
  const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
  if (placement === 'transfer') {
    const targets = Array.from($<HTMLSelectElement>('transfer-users').selectedOptions, option => option.value);
    if (!targets.length) return log('Selecione os jogadores que devem mudar de mapa.', 'sys');
    act({ kind: 'transfer', scene: activeMap, users: targets, x, y });
  } else if (placement === 'spawn') {
    act({ kind: 'spawn', scene: activeMap, name: $<HTMLInputElement>('token-name').value,
      owner: $<HTMLSelectElement>('token-owner').value, hidden: $<HTMLInputElement>('token-hidden').checked, x, y,
      creature: $<HTMLSelectElement>('creature').value === 'goblin-minion' ? 'goblin-minion' : undefined });
  } else if (selectedToken) act({ kind: 'move', id: selectedToken, x, y });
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
  const label = document.createElement('label');
  label.className = 'field';
  label.textContent = name;
  const input = document.createElement('input');
  input.type = 'number';
  input.name = 'score' + index;
  input.min = '1';
  input.max = '30';
  input.required = true;
  label.append(input);
  $('sheet-abilities').append(label);
  $<HTMLSelectElement>('ability').add(new Option(name, String(index)));
  $<HTMLSelectElement>('weapon-ability').add(new Option(name, String(index)));
}
const sheetField = (name: string) => sheetForm.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement;
$('open-sheet').onclick = () => {
  const token = table?.tokens.find(entry => entry.id === selectedToken);
  if (!token) return;
  sheetToken = token.id;
  const sheet: Sheet = token.sheet ?? { level: table?.level ?? 1, className: '', species: '', background: '',
    scores: [10, 10, 10, 10, 10, 10], hp: 8, maxHp: 8, armor: 10, speed: 30, notes: '' };
  const { scores, weapon, ...fields } = sheet;
  for (const [name, value] of Object.entries(fields)) sheetField(name).value = String(value);
  scores.forEach((score, index) => { sheetField('score' + index).value = String(score); });
  $('sheet-title').textContent = token.name;
  $('ability-roll').hidden = !token.sheet;
  sheetField('weaponName').value = weapon?.name ?? '';
  sheetField('weaponDice').value = weapon?.dice ?? '';
  $<HTMLSelectElement>('weapon-ability').value = String(weapon?.ability ?? 0);
  $<HTMLInputElement>('weapon-proficiency').checked = weapon?.proficient ?? false;
  $('attack-roll').hidden = !weapon;
  $('attack-button').textContent = weapon ? `Atacar com ${weapon.name}` : 'Rolar ataque e dano';
  const targets = table!.tokens.filter(entry => entry.scene === token.scene && entry.id !== token.id);
  $('attack-target').replaceChildren(new Option('Sem alvo', ''), ...targets.map(entry => new Option(entry.name, entry.id)));
  sheetDialog.showModal();
};
$('close-sheet').onclick = () => sheetDialog.close();
sheetDialog.onclose = () => { sheetToken = ''; };
sheetForm.onsubmit = event => {
  event.preventDefault();
  const value = (name: string) => sheetField(name).value;
  const hp = Number(value('hp'));
  const maxHp = Number(value('maxHp'));
  const weaponName = value('weaponName').trim();
  const dice = value('weaponDice');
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
void loadWorlds();
setTimeout(() => { if (updateLock && $('update').hidden) unlock(); }, 20000); // segurança: nunca deixa travado
void window.vtt.version().then(v => { $('version').textContent = 'v' + v; });
setBusy(false);
