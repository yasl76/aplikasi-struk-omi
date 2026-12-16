'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('posAPI', {
  getInitialState: () => ipcRenderer.invoke('pos:get-initial-state'),
  selectFolder: () => ipcRenderer.invoke('pos:select-folder'),
  loadDate: (dateKey) => ipcRenderer.invoke('pos:load-date', dateKey),
  saveSimulation: (data) => ipcRenderer.invoke('pos:save-simulation', data),
  saveTheme: (theme) => ipcRenderer.invoke('pos:save-theme', theme),
  getPeriodRecap: (filter) => ipcRenderer.invoke('pos:get-period-recap', filter),
  exportExcel: (recapData) => ipcRenderer.invoke('pos:export-excel', recapData),
  onFolderChanged: (callback) => {
    const handler = (event, data) => callback(data);
    ipcRenderer.on('pos:folder-changed', handler);
    return () => ipcRenderer.removeListener('pos:folder-changed', handler);
  }
});
