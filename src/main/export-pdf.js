// Saving exports: a note as PDF (Chromium's own renderer, works offline) or HTML, both around the
// bundled export styles, and plain files (text, JSON, the full backup). Each asks where to save
// first and reports whether the file was written, so the app only says "exported" when it was.

import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { app, BrowserWindow, dialog, ipcMain } from 'electron';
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
        let bytes = null;
        if (fs.existsSync(file)) bytes = fs.readFileSync(file);
        else {
          const response = await lockedImageResponse(path.basename(file));
          if (response && response.ok) bytes = Buffer.from(await response.arrayBuffer());
        }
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
