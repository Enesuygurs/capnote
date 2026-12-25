// Pieces of the drawings at the top of the routines, tasks, archive and deleted notes pages.

// The figure, what it counts and an empty line by hand: { head, line }
export function bandHead(count, label) {
  const head = document.createElement('div');
  head.className = 'thread-head';
  head.innerHTML = '<div><b></b><span></span></div><p class="thread-line"></p>';
  head.querySelector('b').textContent = count;
  head.querySelector('span').textContent = label;
  return { head, line: head.querySelector('.thread-line') };
}

// Only the figure and what it counts, in one line
export function bandCount(count, label) {
  const el = document.createElement('p');
  el.className = 'band-count';
  el.innerHTML = '<b></b><span></span>';
  el.querySelector('b').textContent = count;
  el.querySelector('span').textContent = label;
  return el;
}

// The drawing's lane in its scrolling box; the wheel moves along it
export function bandScroll(lane) {
  const scroll = document.createElement('div');
  scroll.className = 'thread-scroll';
  scroll.appendChild(lane);
  scroll.addEventListener(
    'wheel',
    (e) => {
      if (scroll.scrollWidth <= scroll.clientWidth || e.deltaX) return;
      const before = scroll.scrollLeft;
      scroll.scrollLeft += e.deltaY;
      if (scroll.scrollLeft !== before) e.preventDefault();
    },
    { passive: false }
  );
  return scroll;
}

// A name and a line under it, below a drawing
export function bandLabel(name, text) {
  const el = document.createElement('div');
  el.className = 'thread-label';
  el.innerHTML = '<b></b><span></span>';
  el.querySelector('b').textContent = name;
  el.querySelector('b').title = name;
  el.querySelector('span').textContent = text;
  return el;
}

// The line above the cards: the name of each column
export function columnHead(names, className) {
  const head = document.createElement('div');
  head.className = `routine-head ${className}`;
  head.setAttribute('aria-hidden', 'true');
  names.forEach((name) => {
    const el = document.createElement('span');
    el.textContent = name;
    head.appendChild(el);
  });
  return head;
}
