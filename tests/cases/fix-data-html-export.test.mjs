// A note exported as HTML carries its images inside the file, so they show outside the app

export async function run() {
  const a = window.app;
  await window.electronAPI.uploads.write({ '1-a-pic.png': 'iVBORw0KGgo=' });
  const now = new Date().toISOString();
  const note = {
    id: 'h1',
    title: 'Pic',
    content: '<p>x<img src="capnote-file://upload/1-a-pic.png"></p>',
    createdAt: now,
    updatedAt: now,
    folderId: null,
    isLocked: false,
    tags: [],
  };
  a.notes.unshift(note);
  a.currentNote = note;
  await a.exportNote('html');
  await new Promise((r) => setTimeout(r, 300));
  return true;
}

export const expected = true;

export function checkFiles(files) {
  const html = files['Pic.html']?.toString('utf8') || '';
  return html.match(/<img[^>]*>/g) || [];
}

export const expectedFiles = ['<img src="data:image/png;base64,iVBORw0KGgo=">'];
