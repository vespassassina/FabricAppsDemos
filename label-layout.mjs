// Shared deterministic label placement and viewBox clamping helpers (0 external dependencies).

export function clampBoxToBounds(box, bounds, pad = 4) {
  const minX = bounds.x + pad;
  const maxX = Math.max(minX, bounds.x + bounds.width - pad - box.width);
  const minY = bounds.y + pad;
  const maxY = Math.max(minY, bounds.y + bounds.height - pad - box.height);
  return {
    ...box,
    x: Math.min(maxX, Math.max(minX, box.x)),
    y: Math.min(maxY, Math.max(minY, box.y)),
  };
}

export function estimateTextBox(x, y, text, { fontSize = 12, anchor = 'middle', padX = 2, padY = 1 } = {}) {
  const width = String(text ?? '').length * fontSize * 0.58 + padX * 2;
  const height = fontSize + padY * 2;
  const left = anchor === 'end' ? x - width + padX : anchor === 'start' ? x - padX : x - width / 2;
  return { x: left, y: y - fontSize * 0.82 - padY, width, height };
}

export function boxToTextPoint(box, { fontSize = 12, anchor = 'middle', padX = 2, padY = 1 } = {}) {
  const x = anchor === 'end'
    ? box.x + box.width - padX
    : anchor === 'start'
      ? box.x + padX
      : box.x + box.width / 2;
  const y = box.y + fontSize * 0.82 + padY;
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}

export function boxesOverlap(a, b, gap = 0) {
  return (
    a.x < b.x + b.width + gap &&
    a.x + a.width + gap > b.x &&
    a.y < b.y + b.height + gap &&
    a.y + a.height + gap > b.y
  );
}

export function placeLabelsGreedy(items, bounds, opts = {}) {
  const { gap = 4, pad = 3, maxPasses = 36 } = opts;
  const working = items.map((item, idx) => {
    const startX = item.x ?? item.anchorX ?? bounds.x;
    const startY = item.y ?? item.anchorY ?? bounds.y;
    const clamped = item.fixed
      ? { ...item, x: startX, y: startY }
      : clampBoxToBounds({ ...item, x: startX, y: startY }, bounds, pad);
    return { ...clamped, _idx: idx, _origX: startX, _origY: startY };
  });

  for (let pass = 0; pass < maxPasses; pass += 1) {
    working.sort((a, b) =>
      (a.y + a.height * 0.5) - (b.y + b.height * 0.5) ||
      (a.x + a.width * 0.5) - (b.x + b.width * 0.5) ||
      a._idx - b._idx,
    );
    let anyOverlap = false;
    for (let i = 0; i < working.length; i += 1) {
      for (let j = i + 1; j < working.length; j += 1) {
        const a = working[i];
        const b = working[j];
        if (!boxesOverlap(a, b, gap)) continue;
        anyOverlap = true;
        const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) + gap;
        const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) + gap;
        const aMidY = a.y + a.height * 0.5;
        const bMidY = b.y + b.height * 0.5;
        const dirY = aMidY < bMidY ? -1 : aMidY > bMidY ? 1 : (a._idx < b._idx ? -1 : 1);
        const shareA = a.fixed ? 0 : b.fixed ? 1 : 0.5;
        const shareB = b.fixed ? 0 : a.fixed ? 1 : 0.5;
        const dy = overlapY + 0.8;

        const prevAY = a.y;
        const prevBY = b.y;
        if (!a.fixed) {
          a.y += dirY * dy * shareA;
          Object.assign(a, clampBoxToBounds(a, bounds, pad));
        }
        if (!b.fixed) {
          b.y -= dirY * dy * shareB;
          Object.assign(b, clampBoxToBounds(b, bounds, pad));
        }

        const verticalStuck = Math.abs(a.y - prevAY) + Math.abs(b.y - prevBY) < 0.8 || pass >= 8;
        if (verticalStuck && boxesOverlap(a, b, gap)) {
          const aMidX = a.x + a.width * 0.5;
          const bMidX = b.x + b.width * 0.5;
          const dirX = aMidX < bMidX ? -1 : aMidX > bMidX ? 1 : (a._idx < b._idx ? -1 : 1);
          const dx = overlapX + 1;
          if (!a.fixed && !a.lockX) {
            a.x += dirX * dx * shareA;
            Object.assign(a, clampBoxToBounds(a, bounds, pad));
          }
          if (!b.fixed && !b.lockX) {
            b.x -= dirX * dx * shareB;
            Object.assign(b, clampBoxToBounds(b, bounds, pad));
          }
        }
      }
    }
    if (!anyOverlap) break;
  }

  // Deterministic nearest-free-slot sweep for dense 2D clusters where spring relaxation hits bounds walls.
  const settled = [];
  const fixedFirst = [...working].sort((a, b) => (b.fixed ? 1 : 0) - (a.fixed ? 1 : 0) || a._idx - b._idx);
  for (const w of fixedFirst) {
    if (!w.fixed && settled.some(s => boxesOverlap(w, s, gap))) {
      const minX = bounds.x + pad;
      const maxX = Math.max(minX, bounds.x + bounds.width - pad - w.width);
      const minY = bounds.y + pad;
      const maxY = Math.max(minY, bounds.y + bounds.height - pad - w.height);
      const stepX = Math.max(12, Math.round((maxX - minX) / 22));
      const stepY = Math.max(10, Math.round((maxY - minY) / 18));
      let best = null;
      let bestDist = Infinity;
      for (let cy = minY; cy <= maxY + 0.5; cy += stepY) {
        const y = Math.min(maxY, cy);
        for (let cx = minX; cx <= maxX + 0.5; cx += stepX) {
          const x = Math.min(maxX, cx);
          const cand = { x, y, width: w.width, height: w.height };
          if (settled.some(s => boxesOverlap(cand, s, gap))) continue;
          const dist = Math.hypot(x - w._origX, y - w._origY);
          if (dist < bestDist) {
            bestDist = dist;
            best = cand;
          }
        }
      }
      if (best) {
        w.x = best.x;
        w.y = best.y;
      }
    }
    settled.push(w);
  }

  working.sort((a, b) => a._idx - b._idx);
  return working.map(w => {
    const moved = Math.hypot(w.x - w._origX, w.y - w._origY) > 2;
    const anchorX = w.anchorX ?? w._origX;
    const anchorY = w.anchorY ?? (w._origY + w.height * 0.5);
    const nearestX = Math.max(w.x, Math.min(w.x + w.width, anchorX));
    const centerY = w.y + w.height * 0.5;
    const out = {
      ...w,
      moved,
      leader: moved ? { x1: anchorX, y1: anchorY, x2: nearestX, y2: centerY } : null,
    };
    delete out._idx;
    delete out._origX;
    delete out._origY;
    return out;
  });
}
