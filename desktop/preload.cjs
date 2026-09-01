const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('workflowStudio', {
  selectFolder: () => ipcRenderer.invoke('workspace:select-folder')
});
