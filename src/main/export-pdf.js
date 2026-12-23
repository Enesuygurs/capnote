// Saving exports: a note as PDF (Chromium's own renderer, works offline) or HTML, both around the
// bundled export styles, and plain files (text, JSON, the full backup). Each asks where to save
// first and reports whether the file was written, so the app only says "exported" when it was.

import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { app, BrowserWindow, clipboard, dialog, ipcMain, net } from 'electron';
import { RENDERER_DIR } from './paths.js';
import { uploadPathFromUrl } from './uploads.js';
import { lockedImageResponse } from './locked-images.js';

const IMAGE_TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  ico: 'image/x-icon',
};

// A file of the uploads folder; an image of an opened locked note is read decrypted
async function readUpload(file) {
  if (fs.existsSync(file)) return fs.readFileSync(file);
  const response = await lockedImageResponse(path.basename(file));
  return response && response.ok ? Buffer.from(await response.arrayBuffer()) : null;
}

// A picture of a note by its address, wherever it lies: { bytes, ext }, or null when it is not a
// picture or cannot be read
async function readPicture(src) {
  const extOf = (name) => path.extname(name).slice(1).toLowerCase();
  const extOfType = (type) =>
    Object.keys(IMAGE_TYPES).find((ext) => IMAGE_TYPES[ext] === type?.split(';')[0].trim());
  const { protocol, pathname } = new URL(src);
  if (protocol === 'capnote-file:' || protocol === 'file:') {
    const file = protocol === 'file:' ? fileURLToPath(src) : uploadPathFromUrl(src);
    const ext = file && extOf(file);
    if (!IMAGE_TYPES[ext]) return null;
    const bytes = protocol === 'file:' ? fs.readFileSync(file) : await readUpload(file);
    return bytes && { bytes, ext };
  }
  if (!['data:', 'https:'].includes(protocol)) return null;
  const response = await net.fetch(src);
  const type = response.headers.get('content-type');
  const ext = extOfType(type) || (IMAGE_TYPES[extOf(pathname)] && extOf(pathname));
  if (!response.ok || !ext) return null;
  return { bytes: Buffer.from(await response.arrayBuffer()), ext };
}

// The note's images (capnote-file URLs, which only the app can open) written into the page as data
// URLs, so the HTML file shows them wherever it is opened. An image of an opened locked note is
// taken as it is shown; one that cannot be read keeps its address.
async function embedUploadImages(bodyHtml) {
  const pattern = /(<img\b[^>]*?\bsrc=")(capnote-file:\/\/upload\/[^"]+)(")/gi;
  const urls = [...new Set([...bodyHtml.matchAll(pattern)].map((m) => m[2]))];
  const data = new Map();
  await Promise.all(
    urls.map(async (url) => {
      try {
        const file = uploadPathFromUrl(url.replace(/&amp;/g, '&'));
        if (!file) return;
        const type =
          IMAGE_TYPES[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream';
        const bytes = await readUpload(file);
        if (bytes) data.set(url, `data:${type};base64,${bytes.toString('base64')}`);
      } catch (err) {
        console.warn('An image could not be put into the HTML export:', url, err);
      }
    })
  );
  return bodyHtml.replace(pattern, (whole, start, url, end) =>
    data.has(url) ? `${start}${data.get(url)}${end}` : whole
  );
}

// Ask where to save; null when the user cancels
async function askSavePath(event, fileName, filters) {
  const parent = BrowserWindow.fromWebContents(event.sender);
  const { canceled, filePath } = await dialog.showSaveDialog(parent, {
    defaultPath: fileName,
    filters,
  });
  return canceled || !filePath ? null : filePath;
}

// The exported note as a standalone page with the export styles written into it
function exportDocument(title, bodyHtml, inlineStyles) {
  const safeTitle = String(title).replace(/[<>&"]/g, '');
  const styles = inlineStyles
    ? `<style>${fs.readFileSync(path.join(RENDERER_DIR, 'export.css'), 'utf8')}</style>`
    : '<link rel="stylesheet" href="fonts.css"><link rel="stylesheet" href="export.css">';
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safeTitle}</title>${styles}</head>
<body>${bodyHtml}</body></html>`;
}

const FILTERS = {
  txt: [{ name: 'Text', extensions: ['txt'] }],
  json: [{ name: 'JSON', extensions: ['json'] }],
  html: [{ name: 'HTML', extensions: ['html'] }],
};

function registerExportIpc() {
  // Text, JSON and the full backup: the renderer sends the finished file content
  ipcMain.handle('save-file', async (event, payload) => {
    const { fileName = 'capnote.txt', content, type = 'txt' } = payload || {};
    if (typeof content !== 'string') return { ok: false, error: 'Invalid content' };
    const filePath = await askSavePath(event, fileName, FILTERS[type] || []);
    if (!filePath) return { ok: false, canceled: true };
    try {
      fs.writeFileSync(filePath, content, 'utf8');
      return { ok: true, filePath };
    } catch (err) {
      return { ok: false, error: String(err && err.message ? err.message : err) };
    }
  });

  // A part of the window as a PNG (the year summary card), returned as base64
  ipcMain.handle('capture-area', async (event, rect) => {
    const valid = rect && ['x', 'y', 'width', 'height'].every((k) => Number.isFinite(rect[k]));
    if (!valid || rect.width <= 0 || rect.height <= 0) return null;
    const image = await event.sender.capturePage(rect);
    return image.toPNG().toString('base64');
  });

  // A PNG (base64) saved where the user picks
  ipcMain.handle('save-png', async (event, payload) => {
    const { data, fileName = 'capnote.png' } = payload || {};
    if (typeof data !== 'string' || !data) return { ok: false, error: 'Invalid image' };
    const filePath = await askSavePath(event, fileName, [{ name: 'PNG', extensions: ['png'] }]);
    if (!filePath) return { ok: false, canceled: true };
    try {
      fs.writeFileSync(filePath, Buffer.from(data, 'base64'));
      return { ok: true, filePath };
    } catch (err) {
      return { ok: false, error: String(err && err.message ? err.message : err) };
    }
  });

  // The picture shown at a point of the page to the clipboard. The copy has no answer of its own:
  // the clipboard is emptied first, and it worked once a picture is there
  ipcMain.handle('copy-picture', async (event, point) => {
    const { x, y } = point || {};
    if (!Number.isFinite(x) || !Number.isFinite(y)) return { ok: false };
    const zoom = event.sender.getZoomFactor();
    clipboard.clear();
    event.sender.copyImageAt(Math.round(x * zoom), Math.round(y * zoom));
    for (let i = 0; i < 40; i++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      if (await clipboard.has('image/png')) return { ok: true };
    }
    return { ok: false };
  });

  // A picture of a note as a file, as it is, where the user picks
  ipcMain.handle('save-picture', async (event, payload) => {
    const { src, name = 'capnote' } = payload || {};
    try {
      const picture = await readPicture(String(src));
      if (!picture) return { ok: false, error: 'Not a picture' };
      const { bytes, ext } = picture;
      const filters = [{ name: ext.toUpperCase(), extensions: [ext] }];
      const fileName = `${path.basename(String(name)) || 'capnote'}.${ext}`;
      const filePath = await askSavePath(event, fileName, filters);
      if (!filePath) return { ok: false, canceled: true };
      fs.writeFileSync(filePath, bytes);
      return { ok: true, filePath };
    } catch (err) {
      return { ok: false, error: String(err && err.message ? err.message : err) };
    }
  });

  // A note as an HTML page that looks like the PDF and opens anywhere
  ipcMain.handle('export-html', async (event, payload) => {
    const { title = 'note', bodyHtml = '', fileName = 'note.html' } = payload || {};
    if (typeof bodyHtml !== 'string') return { ok: false, error: 'Invalid content' };
    const filePath = await askSavePath(event, fileName, FILTERS.html);
    if (!filePath) return { ok: false, canceled: true };
    try {
      const page = exportDocument(title, await embedUploadImages(bodyHtml), true);
      fs.writeFileSync(filePath, page, 'utf8');
      return { ok: true, filePath };
    } catch (err) {
      return { ok: false, error: String(err && err.message ? err.message : err) };
    }
  });

  ipcMain.handle('export-pdf', async (event, payload) => {
    const { title = 'note', bodyHtml = '', fileName = 'note.pdf' } = payload || {};
    if (typeof bodyHtml !== 'string') return { ok: false, error: 'Invalid content' };

    const filePath = await askSavePath(event, fileName, [{ name: 'PDF', extensions: ['pdf'] }]);
    if (!filePath) return { ok: false, canceled: true };

    // The temporary page is loaded from the temp folder, so it points back at the bundled styles
    const rendererDir = pathToFileURL(RENDERER_DIR + path.sep).href;
    const html = exportDocument(title, bodyHtml, false).replace(
      '<meta charset="utf-8">',
      `<meta charset="utf-8"><base href="${rendererDir}">`
    );

    const tmpFile = path.join(app.getPath('temp'), `capnote-export-${Date.now()}.html`);
    const printWindow = new BrowserWindow({
      show: false,
      webPreferences: { javascript: false, sandbox: true },
    });
    try {
      fs.writeFileSync(tmpFile, html, 'utf8');
      await printWindow.loadFile(tmpFile);
      const pdf = await printWindow.webContents.printToPDF({
        pageSize: 'A4',
        printBackground: true,
      });
      fs.writeFileSync(filePath, pdf);
      return { ok: true, filePath };
    } catch (err) {
      console.error('PDF export failed:', err);
      return { ok: false, error: String(err && err.message ? err.message : err) };
    } finally {
      printWindow.destroy();
      fs.rmSync(tmpFile, { force: true });
    }
  });
}

export { registerExportIpc };
