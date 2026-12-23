const params = new URLSearchParams(window.location.search);
const noteId = params.get('id');

const shell = document.querySelector('.note-shell');
const titleInput = document.querySelector('#title');
const bodyInput = document.querySelector('#body');
const itemsEl = document.querySelector('#items');
const itemText = document.querySelector('#itemText');
const addItemForm = document.querySelector('#addItem');
const pinButton = document.querySelector('#pin');
const deleteButton = document.querySelector('#delete');
const newButton = document.querySelector('#newNote');
const swatches = [...document.querySelectorAll('.swatch')];

let note = null;
let saveTimer = null;

function debounceSave(patch) {
  note = { ...note, ...patch };
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => window.notesApi.updateNote(patch), 160);
}

function immediateSave(patch) {
  note = { ...note, ...patch };
  clearTimeout(saveTimer);
  return window.notesApi.updateNote(patch);
}

function setColor(color) {
  shell.dataset.color = color;
  swatches.forEach((swatch) => {
    swatch.classList.toggle('selected', swatch.dataset.color === color);
  });
}

function renderChecklist() {
  itemsEl.replaceChildren();

  note.checklist.forEach((item, index) => {
    const row = document.createElement('label');
    row.className = 'check-row';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = item.done;
    checkbox.addEventListener('change', () => {
      const checklist = [...note.checklist];
      checklist[index] = { ...checklist[index], done: checkbox.checked };
      immediateSave({ checklist }).then((updated) => {
        note = updated;
        renderChecklist();
      });
    });

    const text = document.createElement('span');
    text.textContent = item.text;

    const remove = document.createElement('button');
    remove.className = 'remove-item';
    remove.type = 'button';
    remove.title = '移除';
    remove.setAttribute('aria-label', '移除');
    remove.textContent = '×';
    remove.addEventListener('click', (event) => {
      event.preventDefault();
      const checklist = note.checklist.filter((_, itemIndex) => itemIndex !== index);
      immediateSave({ checklist }).then((updated) => {
        note = updated;
        renderChecklist();
      });
    });

    row.append(checkbox, text, remove);
    itemsEl.append(row);
  });
}

function hydrate(initialNote) {
  note = initialNote;
  titleInput.value = note.title || '';
  bodyInput.value = note.body || '';
  pinButton.classList.toggle('active', note.alwaysOnTop);
  pinButton.title = note.alwaysOnTop ? '取消置顶' : '固定置顶';
  setColor(note.color || 'sun');
  renderChecklist();
}

titleInput.addEventListener('input', () => debounceSave({ title: titleInput.value }));
bodyInput.addEventListener('input', () => debounceSave({ body: bodyInput.value }));

pinButton.addEventListener('click', () => {
  const alwaysOnTop = !note.alwaysOnTop;
  pinButton.classList.toggle('active', alwaysOnTop);
  pinButton.title = alwaysOnTop ? '取消置顶' : '固定置顶';
  immediateSave({ alwaysOnTop });
});

newButton.addEventListener('click', () => window.notesApi.newNote());

deleteButton.addEventListener('click', () => {
  if (confirm('删除这张便笺？')) {
    window.notesApi.deleteNote();
  }
});

swatches.forEach((swatch) => {
  swatch.addEventListener('click', () => {
    const color = swatch.dataset.color;
    setColor(color);
    immediateSave({ color });
  });
});

addItemForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = itemText.value.trim();
  if (!text) return;

  const checklist = [...note.checklist, { text, done: false }];
  itemText.value = '';
  immediateSave({ checklist }).then((updated) => {
    note = updated;
    renderChecklist();
  });
});

window.notesApi.getNote(noteId).then(hydrate);
