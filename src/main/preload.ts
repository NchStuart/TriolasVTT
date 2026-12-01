import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('vtt', {
  addresses: () => ipcRenderer.invoke('net:addresses'),
  playerDeviceKey: (legacyKey: string | null) => ipcRenderer.invoke('player:device-key', legacyKey),
  worlds: () => ipcRenderer.invoke('worlds:list'),
  deleteWorld: (id: string) => ipcRenderer.invoke('worlds:delete', id),
  startHost: (opts: { port: number; worldName: string; worldId: string }) => ipcRenderer.invoke('host:start', opts),
  stopHost: () => ipcRenderer.invoke('host:stop'),
  version: () => ipcRenderer.invoke('app:version'),
  onUpdate: (cb: (status: unknown) => void) => ipcRenderer.on('update:status', (_e, s) => cb(s)),
});
