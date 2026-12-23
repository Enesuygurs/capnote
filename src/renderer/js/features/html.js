// HTML helpers: escaping, sanitizing, parsing and text extraction

export class HtmlFeature {
  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // Note HTML is untrusted (it can come from an imported file), so it is always sanitized before rendering.
  // file: and blob: URLs stay allowed because dropped images are stored as local files.
  sanitizeHtml(html) {
    if (!window.DOMPurify) return this.escapeHtml(String(html || ''));
    return window.DOMPurify.sanitize(String(html || ''), {
      ADD_ATTR: ['contenteditable', 'target', 'checked'],
      FORBID_TAGS: ['style', 'form'],
      ALLOWED_URI_REGEXP:
        /^(?:(?:https?|mailto|tel|file|blob|capnote-file):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
    });
  }

  // A rich note's HTML, sanitized and with its line breaks repaired: what the editor, the reading
  // view and the exports all show
  noteHtml(html) {
    const body = this.parseInertHtml(this.sanitizeHtml(html));
    const changed = [this.repairLineBreaks(body), this.trimMarks(body)].some(Boolean);
    return changed ? body.innerHTML : this.sanitizeHtml(html);
  }

  // Highlighted words with a space at an end: the space goes outside the mark, so that the
  // highlighter leaves the same room at both sides of the words. True when something changed.
  trimMarks(root) {
    let changed = false;
    root.querySelectorAll('span.hand-mark').forEach((mark) => {
      if (!mark.textContent.trim()) return;
      const endText = (side) => {
        let node = mark;
        while (node?.nodeType === Node.ELEMENT_NODE) node = node[side];
        return node?.nodeType === Node.TEXT_NODE ? node : null;
      };
      const first = endText('firstChild');
      const before = first?.data.match(/^\s+/)?.[0];
      if (before) {
        first.data = first.data.slice(before.length);
        mark.before(before);
        changed = true;
      }
      const last = endText('lastChild');
      const after = last?.data.match(/\s+$/)?.[0];
      if (after) {
        last.data = last.data.slice(0, -after.length);
        mark.after(after);
        changed = true;
      }
    });
    return changed;
  }

  // Line breaks typed as bare newline characters (the editor once kept its spaces and newlines as
  // written, so Shift+Enter and pasted lines were saved that way) become <br>: a newline in text
  // shows as nothing anywhere but in that editor. Code keeps its newlines; the spaces between
  // blocks of a formatted file are left as they are. True when something changed.
  repairLineBreaks(root) {
    const doc = root.ownerDocument;
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode()) {
      if (/[\r\n]/.test(walker.currentNode.nodeValue)) texts.push(walker.currentNode);
    }
    const BLOCK =
      /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DD|DETAILS|DIV|DL|DT|FIELDSET|FIGCAPTION|FIGURE|FOOTER|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|PRE|SECTION|SUMMARY|TABLE|TBODY|TD|TFOOT|TH|THEAD|TR|UL)$/;
    const STRUCTURE = /^(DL|OL|TABLE|TBODY|TFOOT|THEAD|TR|UL)$/;
    const isBlock = (node) => node?.nodeType === Node.ELEMENT_NODE && BLOCK.test(node.tagName);
    let changed = false;
    for (const text of texts) {
      const parent = text.parentNode;
      if (!parent || text.parentElement?.closest('pre, code, textarea, script, style')) continue;
      const blank = !/\S/.test(text.nodeValue);
      // Formatting between blocks or between a list's items: it never showed
      if (
        blank &&
        (STRUCTURE.test(parent.nodeName) ||
          isBlock(text.previousSibling) ||
          isBlock(text.nextSibling))
      )
        continue;
      const parts = text.nodeValue.split(/\r\n|\r|\n/);
      const pieces = [];
      parts.forEach((part, i) => {
        if (i) pieces.push(doc.createElement('br'));
        if (part) pieces.push(doc.createTextNode(part));
      });
      text.replaceWith(...pieces);
      changed = true;
    }
    return changed;
  }

  // Parse HTML into a detached document that never loads resources or runs handlers
  parseInertHtml(html) {
    return new DOMParser().parseFromString(String(html || ''), 'text/html').body;
  }

  getPlainText(html) {
    return this.parseInertHtml(html).textContent || '';
  }

  // Count words/chars from an HTML string (used when saving notes)
  countWordsAndCharsFromHtml(html) {
    // Ensure adjacent tags and text-to-tag boundaries have separating spaces so innerText doesn't concatenate words
    let safeHtml = (html || '').replace(/></g, '> <');
    // Insert a space before a '<' if it's immediately preceded by a non-space and not already separated
    safeHtml = safeHtml.replace(/([^\s>])</g, '$1 <');
    const tmp = this.parseInertHtml(safeHtml);
    const text = (tmp.textContent || '').replace(/\u00A0/g, ' ');
    return { words: this.countWords(text), chars: text.length, text };
  }

  // A word is a run of letters or digits in any script
  countWords(text) {
    return (text.match(/[\p{L}\p{N}]+/gu) || []).length;
  }

  rgbToHex(rgb) {
    if (!rgb) return null;

    // Handle 'transparent'
    if (rgb === 'transparent') return null;

    // Match rgb() or rgba()
    const rgbaMatch = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/i);
    if (rgbaMatch) {
      const r = parseInt(rgbaMatch[1], 10);
      const g = parseInt(rgbaMatch[2], 10);
      const b = parseInt(rgbaMatch[3], 10);
      const a = rgbaMatch[4] !== undefined ? parseFloat(rgbaMatch[4]) : 1;

      // If fully transparent, return null so we can fallback to ancestor/bg
      if (a === 0) return null;

      return ('#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)).toLowerCase();
    }

    // If already a hex color, normalize
    const hexMatch = rgb.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hexMatch) {
      let hex = rgb.toLowerCase();
      // Expand short form #rgb to #rrggbb
      if (hex.length === 4) {
        hex = '#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3];
      }
      return hex;
    }

    return null;
  }

  // Only accept hex colors in style attributes; anything else falls back to the default
  safeColor(color) {
    return /^#[0-9a-f]{3,8}$/i.test(String(color || '')) ? color : '#3b82f6';
  }

  // The same color as it is shown: in the dark theme a dark one is lifted to a light that stands
  // out on the dark page, its hue and strength kept (CSS picks the side, so a theme change needs
  // no redraw)
  toneColor(color) {
    const safe = this.safeColor(color);
    return `light-dark(${safe}, oklch(from ${safe} max(l, 0.69) c h))`;
  }
}
