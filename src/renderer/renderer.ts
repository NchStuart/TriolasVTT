import type { ClientMessage, Role, ServerMessage, UserInfo } from '../shared/protocol';

// Mantenha em sincronia com src/shared/protocol.ts (o renderer só importa tipos).
const PROTOCOL_VERSION = 1;

interface VttApi {
  addresses(): Promise<{ iface: string; address: string; kind: string }[]>;
  startHost(opts: { port: number; worldName: string }): Promise<{ port: number; gmToken: string }>;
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
        if (msg.type === 'welcome') { welcomed = true; clearTimeout(timer); sock = ws; resolve({ role: msg.role, worldName: msg.world.name, users: msg.world.users }); }
        else if (msg.type === 'error') { clearTimeout(timer); reject(new Error(msg.message)); }
        return;
      }
      onMessage(msg);
    };
    ws.onclose = () => { clearTimeout(timer); if (!welcomed) reject(new Error('Não foi possível conectar.')); else onDisconnected(); };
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
}

function log(text: string, cls = ''): void {
  const p = document.createElement('p');
  p.className = cls; p.textContent = text;
  const el = $('log'); el.appendChild(p); el.scrollTop = el.scrollHeight;
}

function onMessage(msg: ServerMessage): void {
  switch (msg.type) {
    case 'users': renderUsers(msg.users); break;
    case 'chat': log(`${msg.from}: ${msg.text}`); break;
    case 'error': log(msg.message, 'sys'); break;
    // doc:upsert / doc:delete: serão tratados quando existirem fichas, cenas, etc.
  }
}

function onDisconnected(): void {
  sock = null;
  showHome('Conexão encerrada.');
}

async function showRoom(info: { role: Role; worldName: string; users: UserInfo[] }): Promise<void> {
  $('home').hidden = true; $('room').hidden = false;
  $('room-title').textContent = info.worldName;
  $('role-badge').textContent = info.role === 'gm' ? 'Mestre' : 'Jogador';
  $('log').textContent = '';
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
  $('room').hidden = true; $('home').hidden = false;
  $('home-error').textContent = error;
  setBusy(false);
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
    const info = await window.vtt.startHost({ port, worldName: $<HTMLInputElement>('world').value });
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
setTimeout(() => { if (updateLock && $('update').hidden) unlock(); }, 20000); // segurança: nunca deixa travado
void window.vtt.version().then(v => { $('version').textContent = 'v' + v; });
setBusy(false);
