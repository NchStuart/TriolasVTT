import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { autoUpdater, ProgressInfo, UpdateInfo } from 'electron-updater';
import * as os from 'os';
import * as path from 'path';
import * as fs from 'fs';
import { randomUUID } from 'crypto';
import { GameServer } from '../server/server';
import { WorldStore } from '../server/world';
import { adventures } from '../server/adventures';
import { CampaignInfo } from '../shared/protocol';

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
  win.on('close', event => {
    try { stopHosting(); }
    catch (error) {
      event.preventDefault();
      dialog.showErrorBox('Campanha aberta', (error as Error).message);
    }
  });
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

ipcMain.handle('player:device-key', (_event, legacyKey: unknown) => {
  const directory = app.getPath('userData');
  const file = path.join(directory, 'player-device-key');
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  const key = typeof legacyKey === 'string' && /^[\da-f-]{36}$/i.test(legacyKey) ? legacyKey : randomUUID();
  fs.mkdirSync(directory, { recursive: true });
  const temporary = file + '.tmp';
  fs.writeFileSync(temporary, key, { mode: 0o600, flush: true });
  fs.renameSync(temporary, file);
  return key;
});

const worldsPath = () => path.join(app.getPath('userData'), 'worlds');
const validCampaignId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9-]{1,100}$/.test(id);
let starting = false;
let deleting = false;

ipcMain.handle('worlds:list', (): CampaignInfo[] => {
  const root = worldsPath();
  fs.mkdirSync(root, { recursive: true });
  const worlds = fs.readdirSync(root).filter(file => /^[a-z0-9-]+\.json$/.test(file)).flatMap(file => {
    try {
      const { name } = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
      const id = file.slice(0, -5);
      return typeof name === 'string' ? [{ id, name, saved: true, preset: Object.hasOwn(adventures, id) }] : [];
    } catch { return []; }
  });
  const presets = Object.entries(adventures).filter(([id]) => !worlds.some(world => world.id === id));
  return [...presets.map(([id, { name }]) => ({ id, name, saved: false, preset: true })), ...worlds];
});

ipcMain.handle('worlds:delete', async (_event, id: unknown) => {
  if (!validCampaignId(id)) throw new Error('Selecione uma campanha salva.');
  if (server || starting || deleting) throw new Error('Encerre a mesa antes de excluir uma campanha.');
  const file = path.join(worldsPath(), id + '.json');
  if (!fs.existsSync(file) || !fs.lstatSync(file).isFile()) throw new Error('Campanha salva não encontrada.');
  deleting = true;
  try {
    await shell.trashItem(file);
  } catch (error) {
    console.error('Falha ao excluir campanha:', error);
    throw new Error('Não foi possível mover a campanha para a Lixeira.');
  } finally { deleting = false; }
});

ipcMain.handle('host:start', async (_e, opts: { port: number; worldName: string; worldId: string }) => {
  if (server || starting) throw new Error('Já existe um mundo sendo hospedado.');
  if (deleting) throw new Error('Aguarde a exclusão da campanha antes de hospedar.');
  const port = Number(opts.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Informe uma porta entre 1 e 65535.');
  const worldName = String(opts.worldName ?? '').trim().slice(0, 60);
  const id = opts.worldId || randomUUID();
  if (!validCampaignId(id) || (!opts.worldId && !worldName)) throw new Error('Informe uma campanha válida.');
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
    return { port, gmToken: s.gmToken, worldId: id };
  } catch (err: any) {
    if (err?.code === 'EADDRINUSE') throw new Error('Porta em uso. Escolha outra.');
    console.error('Falha ao hospedar campanha:', err);
    throw new Error('Não foi possível carregar ou hospedar a campanha. Confira o arquivo da campanha e a porta escolhida.');
  } finally { starting = false; }
});

function stopHosting(): void {
  try { server?.stop(); }
  catch (error) {
    console.error('Falha ao salvar antes de encerrar:', error);
    throw new Error('Não foi possível salvar a campanha. Confira o espaço no disco e as permissões antes de sair.');
  }
  server = null;
}

ipcMain.handle('host:stop', stopHosting);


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
app.on('before-quit', event => {
  try { stopHosting(); }
  catch (error) {
    event.preventDefault();
    dialog.showErrorBox('Campanha aberta', (error as Error).message);
  }
});
app.on('window-all-closed', () => app.quit());
