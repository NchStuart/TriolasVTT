import { app, BrowserWindow, ipcMain } from 'electron';
import { autoUpdater, ProgressInfo, UpdateInfo } from 'electron-updater';
import * as os from 'os';
import * as path from 'path';
import * as fs from 'fs';
import { randomUUID } from 'crypto';
import { GameServer } from '../server/server';
import { WorldStore } from '../server/world';
import { adventures } from '../server/adventures';

let win: BrowserWindow | null = null;
let server: GameServer | null = null;

function createWindow(): void {
  win = new BrowserWindow({
    width: 1280, height: 800, backgroundColor: '#14161a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
    },
  });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.webContents.once('did-finish-load', checkForUpdates);
}

function listAddresses() {
  const out: { iface: string; address: string; kind: string }[] = [];
  for (const [iface, infos] of Object.entries(os.networkInterfaces())) {
    for (const i of infos ?? []) {
      if (i.family !== 'IPv4' || i.internal) continue;
      const kind = i.address.startsWith('26.') ? 'Radmin VPN' : i.address.startsWith('25.') ? 'Hamachi' : 'Rede local';
      out.push({ iface, address: i.address, kind });
    }
  }
  const rank = (k: string) => (k === 'Rede local' ? 1 : 0);
  return out.sort((a, b) => rank(a.kind) - rank(b.kind));
}

ipcMain.handle('net:addresses', () => listAddresses());

const worldsPath = () => path.join(app.getPath('userData'), 'worlds');
let starting = false;

ipcMain.handle('worlds:list', () => {
  const root = worldsPath();
  fs.mkdirSync(root, { recursive: true });
  const worlds = fs.readdirSync(root).filter(file => /^[a-z0-9-]+\.json$/.test(file)).flatMap(file => {
    try {
      const { name } = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
      return typeof name === 'string' ? [{ id: file.slice(0, -5), name }] : [];
    } catch { return []; }
  });
  const presets = Object.entries(adventures).filter(([id]) => !worlds.some(world => world.id === id));
  return [...presets.map(([id, { name }]) => ({ id, name })), ...worlds];
});

ipcMain.handle('host:start', async (_e, opts: { port: number; worldName: string; worldId: string }) => {
  if (server || starting) throw new Error('Já existe um mundo sendo hospedado.');
  const port = Number(opts.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Informe uma porta entre 1 e 65535.');
  const worldName = String(opts.worldName ?? '').trim().slice(0, 60);
  const id = opts.worldId || randomUUID();
  if (!/^[a-z0-9-]{1,100}$/.test(id) || (!opts.worldId && !worldName)) throw new Error('Informe uma campanha válida.');
  const file = path.join(worldsPath(), id + '.json');
  const adventure = Object.hasOwn(adventures, id) ? adventures[id] : undefined;
  if (opts.worldId && !adventure && !fs.existsSync(file)) throw new Error('Campanha não encontrada.');
  starting = true;
  try {
    const store = new WorldStore(file, adventure?.name ?? worldName);
    if (adventure && !store.data.table) store.data.table = adventure.createTable();
    const s = new GameServer(store);
    await s.start(port);
    server = s;
    return { port, gmToken: s.gmToken };
  } catch (err: any) {
    throw new Error(err?.code === 'EADDRINUSE' ? 'Porta em uso. Escolha outra.' : String(err?.message ?? err));
  } finally { starting = false; }
});

ipcMain.handle('host:stop', () => { server?.stop(); server = null; });


// ---------- atualização automática (GitHub Releases) ----------
function sendUpdate(status: object): void { win?.webContents.send('update:status', status); }

function checkForUpdates(): void {
  if (!app.isPackaged) return sendUpdate({ state: 'dev' }); // em desenvolvimento não atualiza
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.logger = null;

  let settled = false;
  let downloading = false;
  const done = (status: object) => { settled = true; sendUpdate(status); };

  autoUpdater.on('checking-for-update', () => sendUpdate({ state: 'checking' }));
  autoUpdater.on('update-available', (i: UpdateInfo) => { downloading = true; sendUpdate({ state: 'available', version: i.version }); });
  autoUpdater.on('update-not-available', () => done({ state: 'none' }));
  autoUpdater.on('download-progress', (p: ProgressInfo) => sendUpdate({ state: 'downloading', percent: p.percent }));
  autoUpdater.on('update-downloaded', (i: UpdateInfo) => {
    done({ state: 'downloaded', version: i.version });
    setTimeout(() => autoUpdater.quitAndInstall(true, true), 1500); // silencioso e reabre o app
  });
  autoUpdater.on('error', () => done({ state: 'error' }));

  autoUpdater.checkForUpdates().catch(() => done({ state: 'error' }));
  // Sem internet ou sem resposta: libera o app (só vale para a fase de verificação, não para o download)
  setTimeout(() => { if (!settled && !downloading) done({ state: 'none' }); }, 15000);
}

ipcMain.handle('app:version', () => app.getVersion());

app.whenReady().then(createWindow);
app.on('before-quit', () => server?.stop());
app.on('window-all-closed', () => app.quit());
