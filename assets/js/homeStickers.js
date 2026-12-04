// Stickers (homepage): a pile of stickers in the corner of the page. Press one and it
// is peeled off, a corner first, and held in the middle of the window. There it turns
// to follow the mouse (a drag on touch screens, or the arrow keys) under a light that
// stays put, and the light slides across its laminate. A click on it, or Enter or
// space, turns it over. Esc or a click outside sticks it back down.
//
// While one is held up the address ends in #sticker- and its file's name, and a page
// opened at such an address holds that sticker up at once, so one can be sent to someone.
//
// With a mouse or a pen a sticker can also be dragged off the pile and stuck down
// anywhere on the page. It moves to a layer laid over the whole page (.stickers-loose,
// made when the first one is moved) and stays where it is put until the page is
// loaded again. Touch keeps the tap alone, so a finger on a sticker still scrolls.
//
// The company stickers (data-spot) start out already on that layer, stuck just after
// the name of their entry under Research Experience (data-sticker-spot). They follow
// the name as the window changes, go back to the pile when the entry has no room for
// them beside it, and stay put once someone has moved one by hand. The wolverine
// (data-spot="portrait") is stuck the same way on the portrait's bottom right corner.
//
// It has its own dialog (.inspect-stickers) beside the records' one, and shares that
// one's look (home-records.css) but none of its script.
//
// Tilt is in degrees: x tips the top away, y turns the right side away; turned over,
// y rests at 180.

(() => {
  'use strict';
  const board = document.querySelector('.stickers');
  const dialog = document.querySelector('.inspect-stickers');
  if (!board || !dialog || !dialog.showModal) return;

  const stage = dialog.querySelector('.inspect-stage');
  const fly = dialog.querySelector('.inspect-fly');
  const tilt = dialog.querySelector('.inspect-tilt');
  const caption = dialog.querySelector('.inspect-caption');

  const LIMIT = 22; // Furthest tilt from rest in degrees; it eases into this rather than stopping dead.
  const REACH = 15; // Tilt when the mouse is half the window's shorter side from the sticker.
  const KEYS = { ArrowUp: ['x', 15], ArrowDown: ['x', -15], ArrowLeft: ['y', -15], ArrowRight: ['y', 15] };
  const soft = (degrees) => LIMIT * Math.tanh(degrees / LIMIT);
  // How squarely a face tilted by x and y degrees meets the light, which is above it and
  // to its left: 1 when it faces the light, .8 lying flat.
  const RAD = Math.PI / 180;
  const facing = (x, y) => Math.cos(y * RAD) * (.5 * Math.sin(x * RAD) + .8 * Math.cos(x * RAD)) - .35 * Math.sin(y * RAD);

  let active = null; // { pin, source, cast } while a sticker is picked up
  let closing = false;
  let arriving = false; // Still on its way up off the page
  let flipped = false; // Showing its back
  let pointer = null; // Where the mouse is, while it is over the window
  let from = null; // Where the mouse was when the sticker was picked up
  let moved = 0; // How far the mouse has travelled since
  let drag = null; // A touch dragging the sticker
  let dragged = false; // Did the last touch move far enough to be a drag, not a tap?
  let outside = false; // Did the current press start off the sticker and its caption?
  const centre = { x: 0, y: 0 }; // Middle of the sticker on screen
  const hold = { x: 0, y: 0 }; // Tilt asked for by the arrow keys
  let rx = 0, ry = 0, vx = 0, vy = 0;
  let frame = 0, last = 0, idleFrom = 0;

  function measure() {
    const turned = tilt.style.transform;
    tilt.style.transform = 'none';
    const box = tilt.getBoundingClientRect();
    tilt.style.transform = turned;
    centre.x = box.left + box.width / 2;
    centre.y = box.top + box.height / 2;
  }

  // Where the copy starts from and goes back to: laid over the sticker on the page, at
  // its size and its angle. It comes away a corner first (the turn about the diagonal
  // early on), is lifted a little, and only then carried to the middle and squared up.
  // Going back is the same in reverse, so that corner is the last to be pressed down.
  function steps() {
    const small = active.source.getBoundingClientRect();
    const box = fly.getBoundingClientRect();
    // A turned sticker's box is bigger than it is, but shares its middle.
    const dx = small.left + small.width / 2 - (box.left + box.width / 2);
    const dy = small.top + small.height / 2 - (box.top + box.height / 2);
    const scale = active.source.offsetWidth / tilt.offsetWidth;
    const angle = parseFloat(active.pin.style.getPropertyValue('--r')) || 0;
    const at = (x, y, size, turn, peel) =>
      `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${size.toFixed(4)}) rotate(${turn.toFixed(2)}deg) rotate3d(1, -1, 0, ${peel}deg)`;
    return [
      { transform: at(dx, dy, scale, angle, 0), offset: 0, easing: 'cubic-bezier(.3, 0, .6, 1)' },
      { transform: at(dx - 2, dy - 8, scale * 1.08, angle * .9, 26), offset: .24, easing: 'cubic-bezier(.3, 0, .2, 1)' },
      { transform: at(0, 0, 1, 0, 0), offset: 1 },
    ];
  }

  function travel(back) {
    const flight = fly.animate(steps(), { duration: back ? 420 : 560, direction: back ? 'reverse' : 'normal', fill: 'both' });
    if (!back) {
      const landed = () => {
        arriving = false;
        if (!closing) flight.cancel();
      };
      flight.finished.then(landed, landed);
    }
    return flight;
  }

  function paint() {
    const style = tilt.style;
    style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    // The side that shows, and how far it is turned from facing the window.
    const back = Math.cos(ry * RAD) < 0;
    const turn = back ? ry - 180 : ry;
    const light = facing(rx, turn) - facing(0, 0);
    style.setProperty('--lit', (light * (light > 0 ? .25 : .5)).toFixed(4));
    style.setProperty('--shade', Math.min(1, Math.max(0, light * -4)).toFixed(3));
    // The band of light on the laminate runs across as the sticker turns.
    style.setProperty('--gx', `${(50 + turn * 2.4 - rx * 1.5).toFixed(2)}%`);
    if (active) {
      const cast = active.cast.style;
      cast.transform = `translate(${(-turn * 1.6).toFixed(1)}px, ${(20 + rx * 1.6).toFixed(1)}px) scale(${Math.cos(ry * RAD).toFixed(4)}, ${Math.cos(rx * RAD).toFixed(4)})`;
    }
  }

  // A damped spring pulls the tilt toward the mouse, a touch drag, the arrow keys, or a
  // slow idle sway, each added to the side it rests on. The side nearest the mouse tips
  // away, as if pressed.
  function tick(now) {
    const step = Math.min(2, (now - last) / 16.67);
    last = now;
    const home = flipped ? 180 : 0;
    let tx = 0, ty = home, pull = .09, keep = .8;
    if (closing || arriving) { ty = 0; pull = .3; keep = .6; } // Flat, face up, while it is in flight.
    else if (drag) { tx = drag.tx; ty = home + drag.ty; pull = .3; keep = .55; }
    else if (hold.x || hold.y) { tx += hold.x; ty += hold.y; }
    else if (pointer) {
      const span = Math.min(window.innerWidth, window.innerHeight) / 2;
      // The mouse is down in the corner when a sticker is picked up, which would tip
      // it hard the moment it lands. So the place it was pressed counts as the middle
      // at first, and the true middle takes over as the mouse moves.
      const lean = from ? Math.max(0, 1 - moved / 360) : 0;
      const px = pointer.x + (from ? (centre.x - from.x) * lean : 0);
      const py = pointer.y + (from ? (centre.y - from.y) * lean : 0);
      tx += soft(((centre.y - py) / span) * REACH);
      ty += soft(((px - centre.x) / span) * REACH);
      pull = .12;
      keep = .76;
    } else {
      const t = (now - idleFrom) / 1000;
      tx += Math.sin(t * .9) * 3;
      ty += Math.sin(t * .6) * 7;
    }
    vx = (vx + (tx - rx) * pull * step) * Math.pow(keep, step);
    vy = (vy + (ty - ry) * pull * step) * Math.pow(keep, step);
    rx += vx * step;
    ry += vy * step;
    paint();
    frame = requestAnimationFrame(tick);
  }

  // The address of a sticker held up: #sticker- and the name of its picture's file.
  const MARK = '#sticker-';
  const slug = (pin) => (pin.querySelector('img').getAttribute('src').match(/([^/]+)\.png$/) || [])[1];
  const address = (hash) => {
    try { history.replaceState(history.state, '', hash || location.pathname + location.search); } catch { /* Not allowed here. */ }
  };

  function reset() {
    cancelAnimationFrame(frame);
    dialog.classList.remove('is-in');
    if (active) {
      if (location.hash.startsWith(MARK)) address('');
      active.pin.classList.remove('is-lifted');
      active.cast.remove();
    }
    tilt.replaceChildren();
    caption.replaceChildren();
    active = drag = null;
    closing = arriving = flipped = false;
  }

  function turnOver() {
    if (!active || closing || arriving) return;
    flipped = !flipped;
    idleFrom = performance.now();
  }

  function open(button, click) {
    if (active && dialog.open) return;
    reset();
    const pin = button.closest('.sticker');
    const small = button.querySelector('img');
    const part = (tag, name) => Object.assign(document.createElement(tag), { className: name });
    // The copy must be drawn in its very first frame, while the original is already hidden.
    const copy = (name) => {
      const image = small.cloneNode();
      image.className = name;
      image.loading = 'eager';
      image.decoding = 'sync';
      return image;
    };
    const cast = copy('sticker-cast');
    cast.alt = '';
    tilt.className = 'inspect-tilt pin-sticker';
    for (const name of ['--img', '--w', '--nx', '--ny', '--nw']) tilt.style.setProperty(name, pin.style.getPropertyValue(name));
    tilt.style.setProperty('--ar', (small.width / small.height).toFixed(4));
    tilt.style.setProperty('--rt', Math.sqrt(small.width / small.height).toFixed(4));
    const back = part('span', 'sticker-back');
    if (document.fonts) document.fonts.load("16px 'Nothing You Could Do'").catch(() => {});
    // The line written on the backing paper, if the sticker has one.
    if (button.dataset.note) back.append(Object.assign(part('span', 'sticker-note'), { textContent: button.dataset.note }));
    tilt.replaceChildren(copy('sticker-front'), part('span', 'sticker-gloss'), back);
    fly.prepend(cast);

    const name = Object.assign(document.createElement('h3'), { textContent: button.dataset.name || small.alt });
    // A sticker that points somewhere keeps its link in a hidden .pin-note, as the records do.
    const note = pin.querySelector('.pin-note');
    caption.replaceChildren(name, ...(note ? [...note.children].map((node) => node.cloneNode(true)) : []));

    active = { pin, source: small, cast };
    if (slug(pin)) address(MARK + slug(pin));
    rx = ry = 0;
    vx = vy = hold.x = hold.y = 0;
    // Start from where the mouse already is, so the sticker does not wait for it to move.
    pointer = click.pointerType === 'mouse' ? { x: click.clientX, y: click.clientY } : null;
    from = pointer && { ...pointer };
    moved = 0;
    fly.getAnimations().forEach((animation) => animation.cancel());
    dialog.showModal();
    measure();
    paint();
    arriving = true;
    travel(false);
    pin.classList.add('is-lifted');
    requestAnimationFrame(() => dialog.classList.add('is-in'));

    last = idleFrom = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function close() {
    if (!active || closing) return;
    closing = true;
    drag = null;
    dialog.classList.remove('is-in');
    const button = active.pin.querySelector('.sticker-button');
    const done = () => {
      reset();
      dialog.close();
      // Pressed back down: it gives a little under the thumb.
      button.animate(
        [{ scale: '1.05' }, { scale: '.985', offset: .55 }, { scale: '1' }],
        { duration: 240, easing: 'cubic-bezier(.3, 0, .2, 1)' },
      );
    };
    // It is given a moment to turn flat and face up before it sets off, longer from its back.
    const wait = Math.abs(ry) > 60 ? 380 : 130;
    setTimeout(() => {
      if (active && closing) travel(true).finished.then(done, done);
    }, wait);
  }

  // ---- Moving them about the page ----

  const SLIP = 5; // How far the pointer may move, in pixels, and still be a click.
  const root = document.documentElement;
  let loose = null; // The layer over the page that moved stickers are stuck to
  let carry = null; // A press on a sticker, and the sticker itself once it is being moved
  let carried = false; // Did the press that just ended move a sticker?
  let above = 100; // The last sticker put down lies on top

  function pick(event) {
    const button = event.target.closest('.sticker-button');
    if (!button) return;
    // The click that ends a move puts the sticker down; it does not pick it up.
    if (carried) carried = false;
    else open(button, event);
  }

  function press(event) {
    carried = false;
    const button = event.target.closest('.sticker-button');
    if (!button || carry || event.pointerType === 'touch' || event.button !== 0) return;
    carry = { button, pin: button.closest('.sticker'), id: event.pointerId, x: event.clientX, y: event.clientY, cx: event.clientX, cy: event.clientY, moving: false };
  }

  function layer() {
    if (loose) return loose;
    loose = Object.assign(document.createElement('ul'), { className: 'stickers-loose' });
    loose.setAttribute('aria-label', 'Stickers moved about the page');
    loose.addEventListener('click', pick);
    loose.addEventListener('pointerdown', press);
    loose.addEventListener('dragstart', (event) => event.preventDefault());
    document.body.append(loose);
    return loose;
  }

  // The sticker comes off whatever it is stuck to, the pile or the page, and is from
  // then on placed in pixels from the top left corner of the page.
  function lift() {
    const { pin, button } = carry;
    const focused = document.activeElement === button;
    const sheet = layer();
    const home = pin.parentNode.getBoundingClientRect();
    const page = sheet.getBoundingClientRect();
    carry.left = home.left - page.left + pin.offsetLeft;
    carry.top = home.top - page.top + pin.offsetTop;
    carry.sx = window.scrollX;
    carry.sy = window.scrollY;
    carry.moving = true;
    placed.add(pin);
    pin.style.setProperty('--z', ++above);
    place();
    if (pin.parentNode !== sheet) sheet.append(pin);
    if (focused) button.focus({ preventScroll: true });
    // Moving a node lets go of the pointer, so it is taken hold of only now.
    try { button.setPointerCapture(carry.id); } catch { /* The pointer is already gone. */ }
    pin.classList.add('is-carried');
    root.classList.add('is-carrying');
  }

  // It follows the pointer, and the page if that is scrolled under it. Its middle stays
  // on the page, so that there is always something left to take hold of.
  function place() {
    const { pin } = carry;
    const sheet = layer();
    const within = (value, most) => Math.min(most, Math.max(0, value));
    const half = { x: pin.offsetWidth / 2, y: pin.offsetHeight / 2 };
    const left = carry.left + carry.cx - carry.x + window.scrollX - carry.sx;
    const top = carry.top + carry.cy - carry.y + window.scrollY - carry.sy;
    pin.style.left = `${(within(left + half.x, sheet.offsetWidth) - half.x).toFixed(1)}px`;
    pin.style.top = `${(within(top + half.y, sheet.offsetHeight) - half.y).toFixed(1)}px`;
  }

  function drop(event) {
    if (!carry || event.pointerId !== carry.id) return;
    const { pin, button, moving } = carry;
    carry = null;
    if (!moving) return;
    pin.classList.remove('is-carried');
    root.classList.remove('is-carrying');
    // Pressed down where it is let go.
    button.animate(
      [{ scale: '1' }, { scale: '.975', offset: .5 }, { scale: '1' }],
      { duration: 220, easing: 'cubic-bezier(.3, 0, .2, 1)' },
    );
    carried = true;
    setTimeout(() => { carried = false; });
  }

  // ---- Stuck beside the work they came from ----

  const GAP = 32; // Between the end of the name and the sticker, in pixels
  const spotted = [...board.querySelectorAll('.sticker[data-spot]')];
  const placed = new WeakSet(); // Stickers someone has moved by hand, which are left where they are put

  function spot() {
    for (const pin of spotted) {
      if (placed.has(pin) || (carry && carry.pin === pin) || pin.classList.contains('is-lifted')) continue;
      const entry = document.querySelector(`[data-sticker-spot="${pin.dataset.spot}"]`);
      if (entry && entry.classList.contains('avatar-frame')) {
        // Half over the portrait's bottom edge, toward its right corner, as a
        // sticker slapped on a framed photo. On a phone the portrait is too small
        // for it, so it stays in the pile.
        const frame = entry.getBoundingClientRect();
        if (frame.width < pin.offsetWidth * 2) {
          if (pin.parentNode !== board) {
            pin.style.removeProperty('left');
            pin.style.removeProperty('top');
            board.append(pin);
          }
          continue;
        }
        const sheet = layer();
        if (pin.parentNode !== sheet) sheet.append(pin);
        const page = sheet.getBoundingClientRect();
        const cx = frame.right - frame.width * 0.32 - page.left;
        const cy = frame.bottom - frame.width * 0.04 - page.top;
        pin.style.left = `${(cx - pin.offsetWidth / 2).toFixed(1)}px`;
        pin.style.top = `${(cy - pin.offsetHeight / 2).toFixed(1)}px`;
        continue;
      }
      const heading = entry && entry.querySelector('h3');
      let name = null;
      if (heading) {
        const text = document.createRange();
        text.selectNodeContents(heading);
        name = text.getBoundingClientRect();
      }
      const row = entry && entry.getBoundingClientRect();
      if (!name || name.right + GAP + pin.offsetWidth > row.right) {
        // Back to its place in the pile, which its --x and --y still give.
        if (pin.parentNode !== board) {
          pin.style.removeProperty('left');
          pin.style.removeProperty('top');
          board.append(pin);
        }
        continue;
      }
      const sheet = layer();
      if (pin.parentNode !== sheet) sheet.append(pin);
      const page = sheet.getBoundingClientRect();
      // Just after the name, its top level with the top of the line.
      pin.style.left = `${(name.right - page.left + GAP).toFixed(1)}px`;
      pin.style.top = `${(name.top - page.top - 4).toFixed(1)}px`;
    }
  }

  spot();
  window.addEventListener('resize', spot);
  // Web fonts can move the entries once they arrive.
  if (document.fonts) document.fonts.ready.then(spot);

  board.addEventListener('click', pick);
  board.addEventListener('pointerdown', press);
  board.addEventListener('dragstart', (event) => event.preventDefault());
  document.addEventListener('pointermove', (event) => {
    if (!carry || event.pointerId !== carry.id) return;
    carry.cx = event.clientX;
    carry.cy = event.clientY;
    if (!carry.moving && Math.hypot(carry.cx - carry.x, carry.cy - carry.y) > SLIP) lift();
    if (carry.moving) place();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) document.addEventListener(type, drop);
  window.addEventListener('scroll', () => {
    if (carry && carry.moving) place();
  }, { passive: true });

  // The page behind stays where it is while a sticker is held up.
  for (const type of ['wheel', 'touchmove']) dialog.addEventListener(type, (event) => event.preventDefault(), { passive: false });
  // Stickers are there to be picked up, not dragged off the page as images.
  dialog.addEventListener('dragstart', (event) => event.preventDefault());

  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  // The browser can close the dialog itself (a second Esc, for one); tidy up then too.
  dialog.addEventListener('close', () => {
    if (!dialog.open) reset();
  });
  dialog.querySelector('.inspect-close').addEventListener('click', close);
  dialog.addEventListener('pointerdown', (event) => {
    outside = !event.target.closest('.pin-sticker, .inspect-caption');
  });
  dialog.addEventListener('click', (event) => {
    if (outside) close();
    else if (event.target.closest('.pin-sticker') && !dragged) turnOver();
    outside = dragged = false;
  });

  // Mouse and pen: the sticker follows the pointer wherever it is, no button needed.
  dialog.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    if (pointer) moved += Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y);
    pointer = { x: event.clientX, y: event.clientY };
  });
  dialog.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'touch') return;
    pointer = null;
    idleFrom = performance.now();
  });
  window.addEventListener('resize', () => {
    if (active) measure();
  });

  // Touch has no hover, so a finger drags the sticker round instead. The drag is kept
  // as a tilt away from whichever side is showing.
  stage.addEventListener('pointerdown', (event) => {
    if (!active || closing || event.pointerType !== 'touch' || !event.target.closest('.pin-sticker')) return;
    stage.setPointerCapture(event.pointerId);
    const home = flipped ? 180 : 0;
    dragged = false;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, rx, ry: ry - home, tx: rx, ty: ry - home };
  });
  stage.addEventListener('pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 8) dragged = true;
    drag.tx = soft(drag.rx - (event.clientY - drag.y) * .4);
    drag.ty = soft(drag.ry + (event.clientX - drag.x) * .4);
  });
  const release = (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    drag = null;
    idleFrom = performance.now();
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);

  dialog.addEventListener('keydown', (event) => {
    // Enter or space turns it over, unless a link or the close button has the focus.
    if ((event.key === 'Enter' || event.key === ' ') && !event.target.closest('a, button')) {
      event.preventDefault();
      if (!event.repeat) turnOver();
      return;
    }
    const key = KEYS[event.key];
    if (!key) return;
    event.preventDefault();
    hold[key[0]] = key[1];
  });
  dialog.addEventListener('keyup', (event) => {
    const key = KEYS[event.key];
    if (!key) return;
    hold[key[0]] = 0;
    idleFrom = performance.now();
  });

  // A page opened at a sticker's address holds that sticker up, and so does a page
  // already open when the address is changed to one.
  const summon = () => {
    if (!location.hash.startsWith(MARK)) return;
    const wanted = location.hash.slice(MARK.length);
    const pin = [...document.querySelectorAll('.sticker')].find((item) => slug(item) === wanted);
    if (!pin || (active && active.pin === pin)) return;
    if (dialog.open) {
      reset();
      dialog.close();
    }
    open(pin.querySelector('.sticker-button'), {});
  };
  window.addEventListener('hashchange', summon);
  summon();
})();
