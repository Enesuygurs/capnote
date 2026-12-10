// The toolbar on one line, on several lines and in lists. A heading or a quote changed only the
// first selected line and nothing in a list; the code button made another block inside a code
// block instead of turning it back into text; a divider, table or code block in a list went after
// the whole list; a highlight did nothing with no selection and nested itself when repeated; and
// aligning a paragraph split by line breaks put a paragraph inside it.

export async function run() {
  const a = window.app;
  const ed = a.richEditor;
  a.createNewNote();
  const r = {};
  const textAt = (word, offset) => {
    const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const i = n.nodeValue.indexOf(word);
      if (i >= 0) return [n, i + offset];
    }
    return null;
  };
  const select = (from, to = from) => {
    const range = document.createRange();
    range.setStart(...textAt(...from));
    range.setEnd(...textAt(...to));
    const s = window.getSelection();
    s.removeAllRanges();
    s.addRange(range);
    a.captureEditorSelection();
  };
  const load = (html) => {
    ed.innerHTML = html;
    a.resetEditorHistory();
    ed.focus();
  };
  const click = (selector) => document.querySelector(selector).click();

  // A heading for every selected line, the selection kept
  load('<p>abc</p><p>def</p>');
  select(['abc', 1], ['def', 2]);
  a.applyBlockStyle('h2');
  r.headings = ed.innerHTML;
  r.selectionKept = window.getSelection().toString().replace(/\s/g, '');
  // In a list: the item becomes a heading of its own
  load('<ul><li>abc</li><li>def</li></ul>');
  select(['abc', 1]);
  a.applyBlockStyle('h1');
  r.headingFromItem = ed.innerHTML;

  // Selected lines are one quote; quoted again they are lines
  load('<p>abc</p><p>def</p>');
  select(['abc', 1], ['def', 2]);
  click('#insertQuoteBtn');
  r.quote = ed.innerHTML;
  select(['abc', 1], ['def', 2]);
  click('#insertQuoteBtn');
  r.unquoted = ed.innerHTML;
  // Taking a quote back keeps the caret where it was in the line
  load('<blockquote>abc</blockquote>');
  select(['abc', 2]);
  click('#insertQuoteBtn');
  r.unquoteCaret = window.getSelection().anchorOffset;

  // The code button in a code block turns it back into lines; a list button there does nothing
  load('<pre><code>abc\ndef</code></pre>');
  select(['def', 1]);
  click('#insertList');
  r.noListInCode = ed.innerHTML;
  click('#insertCodeBlockBtn');
  r.codeToLines = ed.innerHTML;
  r.codeCaret = window.getSelection().anchorNode.textContent;

  // A divider in a list goes under the caret's item, with an empty line for the caret
  load('<ul><li>abc</li><li>def</li></ul>');
  select(['abc', 3]);
  click('#insertDividerBtn');
  r.dividerInList = ed.innerHTML;

  // Highlight: with no selection the next text gets it; repeated, it does not nest
  load('<p>abc</p>');
  select(['abc', 1], ['abc', 2]);
  a.applyFormat('backgroundColor', '#ff0000');
  select(['b', 0], ['b', 1]);
  a.applyFormat('backgroundColor', '#00ff00');
  r.highlightSpans = ed.querySelectorAll('span').length;
  r.highlight = ed.querySelector('span')?.style.backgroundColor;
  load('<p>abc</p>');
  select(['abc', 3]);
  a.applyFormat('backgroundColor', '#ff0000');
  document.execCommand('insertText', false, 'x');
  r.highlightTyped = ed.querySelector('span')?.textContent;

  // Aligning a paragraph split by a line break aligns the paragraph
  load('<p>abc<br>def</p>');
  select(['abc', 1]);
  a.applyAlignment('center');
  r.aligned = ed.innerHTML;
  a.applyAlignment('left');
  r.alignedBack = ed.innerHTML;
  // Several list items at once
  load('<ul><li>abc</li><li>def</li></ul>');
  select(['abc', 1], ['def', 1]);
  a.applyAlignment('right');
  r.alignedItems = ed.innerHTML;

  a.cancelEdit();
  return r;
}

export const expected = {
  headings: '<h2>abc</h2><h2>def</h2>',
  selectionKept: 'abcdef',
  headingFromItem: '<h1>abc</h1><ul><li>def</li></ul>',
  quote: '<blockquote>abc<br>def</blockquote>',
  unquoted: '<p>abc</p><p>def</p>',
  unquoteCaret: 2,
  noListInCode: '<pre><code>abc\ndef</code></pre>',
  codeToLines: '<p>abc</p><p>def</p>',
  codeCaret: 'def',
  dividerInList: '<ul><li>abc</li></ul><hr><p><br></p><ul><li>def</li></ul>',
  highlightSpans: 1,
  highlight: 'rgb(0, 255, 0)',
  highlightTyped: 'x',
  aligned: '<p style="text-align: center;">abc<br>def</p>',
  alignedBack: '<p>abc<br>def</p>',
  alignedItems:
    '<ul><li style="text-align: right;">abc</li><li style="text-align: right;">def</li></ul>',
};
