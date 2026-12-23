const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('notesApi', {
  getNote: (id) => ipcRenderer.invoke('notes:get', id),
  updateNote: (patch) => ipcRenderer.invoke('notes:update', patch),
  newNote: () => ipcRenderer.invoke('notes:new'),
  closeNote: () => ipcRenderer.invoke('notes:close'),
  deleteNote: () => ipcRenderer.invoke('notes:delete')
});
