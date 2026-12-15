// Markdown export reads back as the same note: text that looks like markup stays text, a line
// break in a table cell stays in its cell, code holding backticks stays code. A .txt file imports
// as plain text, and exported file and folder names are ones every system can write.

export async function run() {
  const a = window.app;
  const cases = {
    dash: '<p>- not a list</p>',
    number: '<p>2024. was a good year</p>',
    hash: '<p># not a heading</p>',
    quote: '<p>&gt; x</p>',
    plus: '<p>+ plus</p>',
    angle: '<p>if a&lt;b and c&gt;d</p>',
    entity: '<p>&amp;copy;</p>',
    tilde: '<p>~~x~~</p>',
    rule: '<p>---</p>',
    lineStarts: '<p>first<br>- second<br>3. third</p>',
    listItem: '<ul><li>- inner</li></ul>',
    headingHash: '<h2>Issue #</h2>',
    tableBr: '<table><tr><th>h</th></tr><tr><td>line1<br>line2</td></tr></table>',
    codeTick: '<p><code>a`b</code></p>',
    codeEdgeTick: '<p><code>`x</code></p>',
    fence: '<pre><code>```\ninner\n```</code></pre>',
    link: '<p><a href="https://e.com/Foo_(bar)">wiki</a> <a href="https://e.com/x)">p</a></p>',
  };
  const roundTrip = {};
  for (const [name, html] of Object.entries(cases)) {
    const back = a.markdownToNoteHtml(a.htmlToMarkdown(html));
    const norm = (h) =>
      a
        .parseInertHtml(h)
        .innerHTML.replace(/\n/g, '')
        .replace(/<\/?(thead|tbody)>/g, '');
    roundTrip[name] = norm(back) === norm(html) ? true : back;
  }

  // A .txt file is plain text
  const [txt] = await a.importMarkdownFiles([
    { name: 'shopping.txt', kind: 'text', content: 'milk\n# 3 apples\n2*3=6\n\n<b>x</b>' },
  ]);

  // Names Windows cannot write are changed; the count says how many were written
  const at = new Date().toISOString();
  a.folders.push(
    { id: 'dots', name: '..', color: '#000' },
    { id: 'trail', name: 'abc. ', color: '#000' }
  );
  const note = (id, title, folderId) => ({
    id,
    title,
    content: '<p>t</p>',
    createdAt: at,
    updatedAt: at,
    folderId,
    isLocked: false,
    tags: [],
  });
  a.notes = [note('m1', 'CON', null), note('m2', 'Hidden', 'dots'), note('m3', 'nul.txt', 'trail')];
  const paths = a.markdownFiles().files.map((f) => f.path);

  return {
    roundTrip,
    txt: { title: txt.title, content: txt.content },
    paths,
    safe: [
      a.safeFileName('a:b?'),
      a.safeFileName('...'),
      a.safeFileName('COM1.md'),
      a.safeFileName('x\u0001y'),
    ],
  };
}

export const expected = {
  roundTrip: {
    dash: true,
    number: true,
    hash: true,
    quote: true,
    plus: true,
    angle: true,
    entity: true,
    tilde: true,
    rule: true,
    lineStarts: true,
    listItem: true,
    headingHash: true,
    tableBr: true,
    codeTick: true,
    codeEdgeTick: true,
    fence: true,
    link: true,
  },
  txt: {
    title: 'shopping',
    content: '<p>milk</p><p># 3 apples</p><p>2*3=6</p><p><br></p><p>&lt;b&gt;x&lt;/b&gt;</p>',
  },
  paths: ['_CON.md', '_/Hidden.md', 'abc/_nul.txt.md'],
  safe: ['a_b_', 'note', '_COM1.md', 'x_y'],
};
