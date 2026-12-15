// The quick note's text as a note: a line of only spaces is an empty line, and a numbered list
// keeps the number it starts with

export async function run() {
  const a = window.app;
  return {
    spaces: a.quickNoteHtml('a\n   \nb'),
    fromThree: a.quickNoteHtml('3. x\n4. y'),
    fromOne: a.quickNoteHtml('1. x\n2. y'),
  };
}

export const expected = {
  spaces: '<p>a</p><p><br></p><p>b</p>',
  fromThree: '<ol start="3"><li>x</li><li>y</li></ol>',
  fromOne: '<ol><li>x</li><li>y</li></ol>',
};
