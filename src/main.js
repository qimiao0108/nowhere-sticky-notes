const { app, BrowserWindow, ipcMain, screen } = require('electron');
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

const STORE_FILE = 'notes.json';
const MIN_WIDTH = 260;
const MIN_HEIGHT = 240;

let notes = [];
let windows = new Map();
let saveTimer = null;

function storePath() {
  return path.join(app.getPath('userData'), STORE_FILE);
}

function createDefaultNote(index = 0) {
  const { workArea } = screen.getPrimaryDisplay();
  return {
    id: crypto.randomUUID(),
    title: '随手记',
    body: '',
    checklist: [],
    color: 'sun',
    alwaysOnTop: true,
    bounds: {
      width: 330,
      height: 390,
      x: Math.round(workArea.x + workArea.width - 370 - index * 24),
      y: Math.round(workArea.y + 56 + index * 24)
    },
    updatedAt: Date.now()
  };
}

async function loadNotes() {
  try {
    const raw = await fs.readFile(storePath(), 'utf8');
    const parsed = JSON.parse(raw);
    notes = Array.isArray(parsed.notes) ? parsed.notes : [];
  } catch (error) {
    notes = [];
  }

  if (notes.length === 0) {
    notes = [createDefaultNote()];
  }
}

async function saveNotesNow() {
  await fs.mkdir(app.getPath('userData'), { recursive: true });
  await fs.writeFile(storePath(), JSON.stringify({ notes }, null, 2), 'utf8');
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveNotesNow().catch((error) => console.error('Failed to save notes:', error));
  }, 180);
}

function findNote(id) {
  return notes.find((note) => note.id === id);
}

function updateNote(id, patch) {
  const note = findNote(id);
  if (!note) return null;

  Object.assign(note, patch, { updatedAt: Date.now() });
  scheduleSave();
  return note;
}

function captureBounds(id) {
  const note = findNote(id);
  const win = windows.get(id);
  if (!note || !win || win.isDestroyed()) return;

  note.bounds = win.getBounds();
  note.alwaysOnTop = win.isAlwaysOnTop();
  note.updatedAt = Date.now();
  scheduleSave();
}

function createNoteWindow(note) {
  if (windows.has(note.id)) {
    const existing = windows.get(note.id);
    existing.show();
    existing.focus();
    return existing;
  }

  const win = new BrowserWindow({
    ...note.bounds,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    frame: false,
    transparent: true,
    resizable: true,
    skipTaskbar: false,
    show: false,
    alwaysOnTop: note.alwaysOnTop,
    title: note.title || 'NowHere Note',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  windows.set(note.id, win);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'), { query: { id: note.id } });

  win.once('ready-to-show', () => win.show());
  win.on('move', () => captureBounds(note.id));
  win.on('resize', () => captureBounds(note.id));
  win.on('closed', () => {
    captureBounds(note.id);
    windows.delete(note.id);
  });

  return win;
}

function createAndOpenNote() {
  const note = createDefaultNote(notes.length);
  notes.push(note);
  scheduleSave();
  createNoteWindow(note);
  return note;
}

ipcMain.handle('notes:get', (_event, id) => findNote(id));

ipcMain.handle('notes:update', (event, patch) => {
  const id = BrowserWindow.fromWebContents(event.sender)?.webContents.id;
  const noteId = [...windows.entries()].find(([, win]) => win.webContents.id === id)?.[0];
  if (!noteId) return null;

  const note = updateNote(noteId, patch);
  const win = windows.get(noteId);
  if (win && typeof patch.alwaysOnTop === 'boolean') {
    win.setAlwaysOnTop(patch.alwaysOnTop);
  }
  if (win && typeof patch.title === 'string') {
    win.setTitle(patch.title || 'NowHere Note');
  }
  return note;
});

ipcMain.handle('notes:new', () => createAndOpenNote());

ipcMain.handle('notes:close', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) win.close();
});

ipcMain.handle('notes:delete', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const noteId = [...windows.entries()].find(([, windowRef]) => windowRef === win)?.[0];
  if (!noteId) return;

  notes = notes.filter((note) => note.id !== noteId);
  windows.delete(noteId);
  scheduleSave();
  if (win && !win.isDestroyed()) win.close();

  if (notes.length === 0) {
    createAndOpenNote();
  }
});

app.whenReady().then(async () => {
  await loadNotes();
  notes.forEach(createNoteWindow);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      notes.forEach(createNoteWindow);
    }
  });
});

app.on('before-quit', async () => {
  for (const id of windows.keys()) captureBounds(id);
  clearTimeout(saveTimer);
  await saveNotesNow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
