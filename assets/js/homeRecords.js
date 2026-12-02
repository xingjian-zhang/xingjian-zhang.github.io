// Records (homepage): a crate of records, one behind another. Press one and it is
// drawn up out of the crate and held in the middle of the window. There it turns to
// follow the mouse (a drag on touch screens, or the arrow keys) under a light that
// stays put; Esc or a click outside puts it back. CSS 3D transforms only.
//
// Tilt is in degrees: x tips the top away, y turns the right side away. A thing with
// sides leaves the board flat and comes to rest a little turned (--rest-x, --rest-y in
// the stylesheet), so that its thickness shows before the mouse moves.

(() => {
  'use strict';
  const board = document.querySelector('.records');
  const dialog = document.querySelector('.inspect');
  if (!board || !dialog || !dialog.showModal) return;

  const stage = dialog.querySelector('.inspect-stage');
  const fly = dialog.querySelector('.inspect-fly');
  const tilt = dialog.querySelector('.inspect-tilt');
  const caption = dialog.querySelector('.inspect-caption');

  const LIMIT = 20; // Furthest tilt from rest in degrees; it eases into this rather than stopping dead.
  const REACH = 13; // Tilt when the mouse is half the window's shorter side from the item.
  const KEYS = { ArrowUp: ['x', 15], ArrowDown: ['x', -15], ArrowLeft: ['y', -15], ArrowRight: ['y', 15] };
  const soft = (degrees) => LIMIT * Math.tanh(degrees / LIMIT);
  // How squarely a face tilted by x and y degrees meets the light, which is above it and
  // to its left: 1 when it faces the light, .8 lying flat.
  const RAD = Math.PI / 180;
  const facing = (x, y) => Math.cos(y * RAD) * (.5 * Math.sin(x * RAD) + .8 * Math.cos(x * RAD)) - .35 * Math.sin(y * RAD);

  let active = null; // { pin, source, face } while a pin is picked up
  let closing = false;
  let arriving = false; // Still on its way up out of the crate
  let pointer = null; // Where the mouse is, while it is over the window
  let from = null; // Where the mouse was when the record was picked up
  let moved = 0; // How far the mouse has travelled since
  let drag = null; // A touch dragging the item
  let outside = false; // Did the current press start off the item and its caption?
  const centre = { x: 0, y: 0 }; // Middle of the inspected item on screen
  const hold = { x: 0, y: 0 }; // Tilt asked for by the arrow keys
  const rest = { x: 0, y: 0 }; // Tilt the item settles at when nothing pulls on it
  const fulls = new WeakMap(); // Pin button -> its full-size image, once asked for
  let rx = 0, ry = 0, vx = 0, vy = 0;
  let frame = 0, last = 0, idleFrom = 0;

  // Positions are read with the copy lying flat, as its pin does on the board.
  function flat(read) {
    const turned = tilt.style.transform;
    tilt.style.transform = 'none';
    const value = read();
    tilt.style.transform = turned;
    return value;
  }

  function measure() {
    const box = flat(() => active.face.getBoundingClientRect());
    centre.x = box.left + box.width / 2;
    centre.y = box.top + box.height / 2;
  }

  // Where the copy starts from and goes back to: laid over its cover in the crate. The
  // two are matched by their cover images, since the copy has room beside the sleeve
  // for its disc, and the transform works about the copy's middle. A record shows
  // only its top there, the rest hidden by the record in front of it (or, for the
  // front one, by the foot of the page), so the copy starts cut off at that line (--cut, which the fly's clip reads)
  // and is first drawn straight up until all of it is clear, then carried to the
  // middle of the window. Going back is the same in reverse.
  function steps() {
    const middle = (box) => [box.left + box.width / 2, box.top + box.height / 2];
    const small = active.source.getBoundingClientRect();
    const cover = flat(() => active.face.querySelector('img').getBoundingClientRect());
    const [fx, fy] = middle(small), [tx, ty] = middle(cover), [cx, cy] = middle(fly.getBoundingClientRect());
    const scale = small.width / cover.width;
    const dx = fx - cx - (tx - cx) * scale, dy = fy - cy - (ty - cy) * scale;
    const ahead = active.pin.previousElementSibling;
    // The front record is hidden only where the crate runs off the foot of the page.
    const edge = ahead ? ahead.querySelector('img').getBoundingClientRect().top : board.getBoundingClientRect().bottom;
    const hidden = Math.max(0, small.bottom - edge);
    const box = fly.getBoundingClientRect();
    // Scaled in depth too, or a small copy would keep its full thickness and turn.
    const at = (x, y, size) => `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale3d(${size.toFixed(4)}, ${size.toFixed(4)}, ${size.toFixed(4)})`;
    // One movement, not two: the pull upward is at its quickest at the start and has
    // died away by halfway, while the carry to the middle sets in gently underneath
    // it, so the path bends from one into the other without a pause. The cut follows
    // the line the record is hidden behind for as long as any of it is still below.
    const frames = [];
    const COUNT = 32;
    for (let index = 0; index <= COUNT; index += 1) {
      const t = index / COUNT;
      const a = Math.min(1, t / .55), b = Math.max(0, (t - .08) / .92);
      const lift = 1 - Math.pow(1 - a, 3);
      const carry = b * b * b * (b * (b * 6 - 15) + 10);
      const y0 = dy - hidden * lift;
      const x = dx * (1 - carry), y = y0 * (1 - carry), size = scale + (1 - scale) * carry;
      const bottom = cy + y + (box.height / 2) * size;
      const cut = Math.max(0, ((bottom - edge) / (box.height * size)) * 100);
      frames.push({ transform: at(x, y, size), clipPath: `inset(-100vmax -100vmax ${cut.toFixed(3)}% -100vmax)`, offset: t, easing: 'linear' });
    }
    return frames;
  }

  // A clipped box is drawn flat, so the copy lies flat for as long as it is in flight
  // (arriving, closing), and the clip is dropped once it has arrived: held up, the
  // record must turn in depth.
  function travel(back) {
    const flight = fly.animate(steps(), {
      duration: back ? 460 : 620,
      easing: 'cubic-bezier(.3, 0, .25, 1)',
      direction: back ? 'reverse' : 'normal',
      fill: 'both',
    });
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
    // Covers are matte, so the light shows only as shade. Lying flat a cover is as it was
    // printed; it brightens a little as it turns to the light and dims further as it
    // turns away, its far corner most of all.
    const light = facing(rx, ry) - facing(0, 0);
    style.setProperty('--lit', (light * (light > 0 ? .4 : .6)).toFixed(4));
    style.setProperty('--shade', Math.min(1, Math.max(0, light * -4)).toFixed(3));
    // A record's disc does shine, and its shine swings round as it tilts.
    style.setProperty('--turn', `${((ry - rest.y) * 2.4 - (rx - rest.x) * 1.6).toFixed(1)}deg`);
    style.setProperty('--sx', `${(-ry * 1.6).toFixed(1)}px`);
    style.setProperty('--sy', `${(22 + rx * 1.6).toFixed(1)}px`);
  }

  // A damped spring pulls the tilt toward the mouse, a touch drag, the arrow keys, or a
  // slow idle sway, each added to the resting tilt. The side nearest the mouse tips
  // away, as if pressed.
  function tick(now) {
    const step = Math.min(2, (now - last) / 16.67);
    last = now;
    let tx = rest.x, ty = rest.y, pull = .09, keep = .8;
    if (closing || arriving) { tx = ty = 0; pull = .3; } // Flat while it is in flight.
    else if (drag) { tx = drag.tx; ty = drag.ty; pull = .3; keep = .55; }
    else if (hold.x || hold.y) { tx += hold.x; ty += hold.y; }
    else if (pointer) {
      const span = Math.min(window.innerWidth, window.innerHeight) / 2;
      // The mouse is down at the crate when a record is picked up, which would tip it
      // hard the moment it lands. So the place it was pressed counts as the middle at
      // first, and the true middle takes over as the mouse moves.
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
      ty += Math.sin(t * .6) * 6;
    }
    vx = (vx + (tx - rx) * pull * step) * Math.pow(keep, step);
    vy = (vy + (ty - ry) * pull * step) * Math.pow(keep, step);
    rx += vx * step;
    ry += vy * step;
    paint();
    frame = requestAnimationFrame(tick);
  }

  function reset() {
    cancelAnimationFrame(frame);
    dialog.classList.remove('is-in');
    if (active) active.pin.classList.remove('is-lifted');
    tilt.replaceChildren();
    caption.replaceChildren();
    active = drag = null;
    closing = arriving = false;
  }

  // The page shows a small image. The full one is fetched as soon as a record is
  // pressed, so that the click which follows usually finds it decoded and nothing has
  // to change while the copy is in flight.
  function full(button) {
    let entry = fulls.get(button);
    if (!entry) {
      const image = new Image();
      image.decoding = 'sync';
      image.alt = button.querySelector('img').alt;
      image.src = button.dataset.full;
      entry = { image, ready: false };
      entry.decoded = image.decode().then(() => { entry.ready = true; });
      // A failed fetch is forgotten, so the next press tries again.
      entry.decoded.catch(() => fulls.delete(button));
      fulls.set(button, entry);
    }
    return entry;
  }

  function open(button, click) {
    if (active && dialog.open) return;
    reset();
    const pin = button.closest('.record');
    const small = button.querySelector('img');
    const part = (name) => Object.assign(document.createElement('span'), { className: name });
    const face = part('pin-face');
    // The copy must be drawn in its very first frame, while the original is already hidden.
    const image = small.cloneNode();
    image.loading = 'eager';
    image.decoding = 'sync';
    const sharp = full(button);
    face.append(sharp.ready ? sharp.image : image);
    if (!sharp.ready) {
      sharp.decoded.then(() => {
        if (active && active.face === face) image.replaceWith(sharp.image);
      }, () => {});
    }
    tilt.className = 'inspect-tilt pin-record';
    tilt.style.setProperty('--c', pin.style.getPropertyValue('--c'));
    // Behind it, its shadow.
    tilt.replaceChildren(part('inspect-shadow'), face);
    caption.replaceChildren(...[...pin.querySelector('.pin-note').children].map((node) => node.cloneNode(true)));

    active = { pin, source: small, face };
    const look = getComputedStyle(tilt);
    rest.x = parseFloat(look.getPropertyValue('--rest-x')) || 0;
    rest.y = parseFloat(look.getPropertyValue('--rest-y')) || 0;
    rx = ry = 0;
    vx = vy = hold.x = hold.y = 0;
    // Start from where the mouse already is, so the item does not wait for it to move.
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
    const done = () => {
      reset();
      dialog.close();
    };
    // It is given a moment to turn flat before it sets off.
    setTimeout(() => {
      if (active && closing) travel(true).finished.then(done, done);
    }, 130);
  }

  // ---- The crate ----
  //
  // The record under the mouse rises. Each record owns a band of the crate, from its
  // own top edge down to the top edge of the one in front of it (the front one owns
  // the rest), and the band the mouse is in decides, whatever has risen over it.
  const records = [...board.querySelectorAll('.record')];
  let up = null;
  function raise(record) {
    if (record === up) return;
    if (up) up.classList.remove('is-up');
    up = record;
    if (up) up.classList.add('is-up');
  }
  function under(event) {
    const box = board.getBoundingClientRect();
    const look = getComputedStyle(board);
    const step = parseFloat(look.getPropertyValue('--step')), rise = parseFloat(look.getPropertyValue('--rise'));
    if (event.clientX < box.left || event.clientX > box.right) return null;
    // How many bands down from the top of the crate; the back record's is the first.
    const band = Math.floor((event.clientY - box.top - rise) / step);
    return records[Math.min(records.length - 1, Math.max(0, records.length - 1 - band))];
  }
  board.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') raise(under(event));
  });
  board.addEventListener('pointerleave', () => raise(null));

  board.addEventListener('click', (event) => {
    // A mouse picks up the record whose band it is in; a finger, the one it touched.
    const record = (event.pointerType === 'mouse' && under(event)) || event.target.closest('.record');
    if (record) open(record.querySelector('.record-button'), event);
  });
  // A mouse press means a click is coming. (A finger may only be scrolling.)
  board.addEventListener('pointerdown', (event) => {
    const record = event.pointerType === 'mouse' && event.button === 0 && under(event);
    if (record) full(record.querySelector('.record-button'));
  });
  // The page behind stays where it is while a record is held up.
  for (const type of ['wheel', 'touchmove']) dialog.addEventListener(type, (event) => event.preventDefault(), { passive: false });
  // Covers are there to be picked up, not dragged off the page as images.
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
    outside = !event.target.closest('.pin-face, .inspect-caption');
  });
  dialog.addEventListener('click', () => {
    if (outside) close();
    outside = false;
  });

  // Mouse and pen: the item follows the pointer wherever it is, no button needed.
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

  // Touch has no hover, so a finger drags the item round instead.
  stage.addEventListener('pointerdown', (event) => {
    if (!active || closing || event.pointerType !== 'touch' || !event.target.closest('.pin-face')) return;
    stage.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, rx, ry, tx: rx, ty: ry };
  });
  stage.addEventListener('pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    drag.tx = rest.x + soft(drag.rx - rest.x - (event.clientY - drag.y) * .4);
    drag.ty = rest.y + soft(drag.ry - rest.y + (event.clientX - drag.x) * .4);
  });
  const release = (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    drag = null;
    idleFrom = performance.now();
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);

  dialog.addEventListener('keydown', (event) => {
    const key = KEYS[event.key];
    if (!key || event.target.closest('a')) return;
    event.preventDefault();
    hold[key[0]] = key[1];
  });
  dialog.addEventListener('keyup', (event) => {
    const key = KEYS[event.key];
    if (!key) return;
    hold[key[0]] = 0;
    idleFrom = performance.now();
  });
})();
