import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('vtt', {
  addresses: () => ipcRenderer.invoke('net:addresses'),
  startHost: (opts: { port: number; worldName: string }) => ipcRenderer.invoke('host:start', opts),
  stopHost: () => ipcRenderer.invoke('host:stop'),
  version: () => ipcRenderer.invoke('app:version'),
  onUpdate: (cb: (status: unknown) => void) => ipcRenderer.on('update:status', (_e, s) => cb(s)),
});
