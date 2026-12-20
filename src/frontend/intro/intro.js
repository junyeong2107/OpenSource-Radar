const palette = ['#101219', '#1c202b', '#353b51', '#55516f', '#77738f', '#96a5ac', '#c4c2cd', '#e0dcd3'];
const rgb = palette.map(color => [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16)));
const sandTint = [1, -3, 10];
const waterTint = [1, 4, 12];
const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const mix = (a, b, amount) => a + (b - a) * amount;
const smooth = value => value * value * (3 - 2 * value);
const ease = value => 1 - (1 - value) ** 3;
const TAU = Math.PI * 2;

const pieces = [
  {
    label: '소스 코드', color: 2, glyph: 'code',
    shape: [[-18,-8],[-9,-10],[7,-11],[15,-6],[18,3],[11,9],[-8,11],[-17,5]],
    hull: [[-28,-2],[-12,0],[7,0],[27,-5],[24,2],[15,11],[-14,12],[-24,8]],
    x: .49, mobileX: .15, height: 53,
  },
  {
    label: '기술 분석', color: 3, glyph: 'chart',
    shape: [[-16,1],[-9,-9],[10,-11],[17,-4],[16,3],[9,10],[-8,12],[-15,7]],
    hull: [[-25,2],[-17,3],[-7,4],[-4,4],[-5,9],[-10,12],[-16,12],[-21,8]],
    x: .64, mobileX: .37, height: 73,
  },
  {
    label: '저장소 데이터', color: 4, glyph: 'data',
    shape: [[-14,-7],[-6,-11],[7,-11],[14,-6],[14,6],[7,11],[-6,11],[-14,6]],
    hull: [[-5,4],[1,4],[10,2],[19,-1],[17,5],[12,10],[2,12],[-5,12]],
    x: .90, mobileX: .62, height: 65,
  },
  {
    label: '개발 아이디어', color: 5, glyph: 'spark',
    shape: [[-17,-4],[-8,-10],[7,-11],[17,-5],[18,1],[8,11],[-7,12],[-17,6]],
    hull: [[-28,-2],[-19,-7],[2,-8],[24,-11],[29,-7],[25,-4],[7,1],[-12,1]],
    x: .82, mobileX: .85, height: 31,
  },
];

function hash(x, y) {
  let value = Math.imul(x + 4603, 2654435761) ^ Math.imul(y + 6211, 1597334677);
  value = Math.imul(value ^ (value >>> 16), 2246822519);
  return ((value ^ (value >>> 13)) >>> 0) / 4294967295;
}

function noise(x, y, size) {
  const cx = Math.floor(x / size);
  const cy = Math.floor(y / size);
  const u = smooth(x / size - cx);
  const v = smooth(y / size - cy);
  return mix(mix(hash(cx, cy), hash(cx + 1, cy), u), mix(hash(cx, cy + 1), hash(cx + 1, cy + 1), u), v);
}

function dot(ctx, x, y, color, width = 1, height = 1) {
  ctx.fillStyle = palette[color];
  ctx.fillRect(Math.round(x), Math.round(y), width, height);
}

function line(ctx, a, b, color, width = 1) {
  const distance = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
  const steps = Math.max(1, Math.ceil(distance));
  ctx.fillStyle = palette[color];
  for (let step = 0; step <= steps; step++) {
    ctx.fillRect(Math.round(mix(a[0], b[0], step / steps)), Math.round(mix(a[1], b[1], step / steps)), width, width);
  }
}

function outline(ctx, points, color) {
  points.forEach((point, index) => line(ctx, point, points[(index + 1) % points.length], color));
}

function polygon(ctx, points, color, stroke) {
  const rows = points.map(point => point[1]);
  ctx.fillStyle = palette[color];
  for (let y = Math.ceil(Math.min(...rows)); y <= Math.floor(Math.max(...rows)); y++) {
    const crossing = [];
    points.forEach((a, index) => {
      const b = points[(index + 1) % points.length];
      if ((y < a[1]) === (y < b[1])) return;
      crossing.push(mix(a[0], b[0], (y - a[1]) / (b[1] - a[1])));
    });
    crossing.sort((a, b) => a - b);
    for (let index = 0; index < crossing.length; index += 2) {
      const left = Math.ceil(crossing[index]);
      const right = Math.floor(crossing[index + 1]);
      ctx.fillRect(left, y, right - left + 1, 1);
    }
  }
  if (stroke !== undefined) outline(ctx, points, stroke);
}

function mapped(points, x, y, scale = 1, angle = 0) {
  const sin = Math.sin(angle) * scale;
  const cos = Math.cos(angle) * scale;
  return points.map(([u, v]) => [x + u * cos - v * sin, y + u * sin + v * cos]);
}

function shore(layout, x) {
  const u = x / layout.width;
  return layout.height * (layout.mobile ? .635 : .514)
    + Math.sin(u * TAU * 1.26 + .7) * layout.height * .06
    + Math.sin(u * TAU * 2.9 + 1.6) * layout.height * .021
    + Math.sin(u * TAU * 6.2) * 1.9;
}

function renderGround(ctx, layout) {
  const { width, height } = layout;
  const image = ctx.createImageData(width, height);
  const coastline = Array.from({ length: width }, (_, x) => shore(layout, x));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const broad = noise(x, y, 42);
      const cloud = noise(x + 100, y * 1.5, 14) * .64 + noise(x, y, 5) * .36;
      const grain = hash(x, y);
      const edge = y - coastline[x] + (noise(x, y, 7) - .5) * 4;
      const wash = Math.sin(x / 30 + broad * 2.5) * 3 + Math.sin(x / 11 + 1) * 1.6;
      let dark;
      let light;
      let amount;
      if (edge < 0) {
        dark = 6;
        light = 7;
        amount = .46 + broad * .36 + (cloud - .5) * .22;
        if (edge > -19 + wash) amount -= (1 + edge / 20) * .49;
        if (y < height * .17 && cloud < .34 && (x > width * .43 || x < width * .04)) amount -= .25;
        if (grain < .025) amount -= .27;
      } else {
        const depth = edge + wash;
        const banks = Math.sin(depth / 11 + broad * 2.2) * .24;
        dark = depth < 24 ? 4 : depth < 55 ? 3 : 2;
        light = dark + 1;
        amount = .39 + banks + (cloud - .5) * .66 + (broad - .5) * .19;
        if (depth > 62) amount -= clamp((depth - 62) / 260);
        if (grain < .055) amount += .13;
      }
      const index = (y * width + x) * 4;
      const level = Math.round(clamp(amount) * 7) / 7;
      const tint = edge < 0 ? sandTint : waterTint;
      for (let channel = 0; channel < 3; channel++) {
        image.data[index + channel] = mix(rgb[dark][channel], rgb[light][channel], level) + tint[channel];
      }
      image.data[index + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

function rock(ctx, x, y, scale, angle) {
  const draw = (points, fill, stroke) => polygon(ctx, mapped(points, x, y, scale, angle), fill, stroke);
  ctx.globalAlpha = .22;
  draw([[-12,2],[-1,-2],[15,0],[18,3],[12,6],[-6,7]], 3);
  ctx.globalAlpha = 1;
  draw([[-11,1],[-7,-7],[0,-11],[7,-9],[12,-2],[10,3],[3,6],[-7,5]], 3, 2);
  draw([[-9,-1],[-6,-6],[0,-10],[6,-8],[5,-5],[-1,-2],[-6,2]], 4);
  draw([[-5,-5],[0,-8],[4,-8],[2,-5],[-5,-2]], 5);
  draw([[-7,3],[-1,0],[5,-4],[11,-3],[10,2],[4,4],[-4,5]], 2);
  draw([[3,1],[8,-5],[11,-2],[9,2],[5,4]], 3);
}

const frond = [[0,0],[6,-6],[13,-9],[19,-8],[24,-5],[23,-2],[20,0],[18,5],[16,3],[14,9],[12,6],[10,9],[8,5],[6,7],[4,3]];
const frondRidge = [[1,0],[6,-5],[13,-7],[19,-7],[22,-4],[18,-4],[13,-3],[9,0],[4,1]];

function palm(ctx, x, y, scale, flip) {
  const top = [x - 11 * scale * flip, y - 37 * scale];
  const trunk = [[-2,2],[-3,-6],[-5,-14],[-9,-23],[-13,-32],[-13,-38],[-8,-39],[-7,-31],[-3,-23],[0,-14],[2,-5],[3,0]];
  const blades = [-2.95, -2.22, -1.52, -.74, .06, .76, 1.56, 2.47];
  ctx.globalAlpha = .25;
  polygon(ctx, mapped([[-3,1],[0,-4],[34,-16],[42,-14],[25,-6],[8,1]], x, y, scale), 3);
  blades.forEach((angle, index) => polygon(ctx, mapped(frond, x + 33 * scale, y - 13 * scale, scale * (.73 + index * .015), angle), 3));
  ctx.globalAlpha = 1;
  polygon(ctx, trunk.map(([u, v]) => [x + u * scale * flip, y + v * scale]), 3, 2);
  for (let step = 0; step < 7; step++) {
    const u = x - (step * step / 4) * scale * flip;
    const v = y - step * scale * 5.1;
    line(ctx, [u - scale, v - 1], [u + scale, v], step % 2 ? 4 : 5);
  }
  blades.forEach((angle, index) => {
    const direction = flip === 1 ? angle : Math.PI - angle;
    const size = scale * (index % 3 === 0 ? .85 : 1);
    polygon(ctx, mapped(frond, ...top, size, direction), index % 3 === 0 ? 3 : 2, 1);
    polygon(ctx, mapped(frondRidge, ...top, size, direction), index % 2 === 0 ? 4 : 5);
    const [a, b, c] = mapped([[2,0],[11,-4],[20,-5]], ...top, size, direction);
    line(ctx, a, b, 4);
    line(ctx, b, c, 4);
  });
  dot(ctx, top[0] - 2, top[1], 3, 4, 3);
  dot(ctx, top[0], top[1] - 2, 5, 2, 2);
}

function succulent(ctx, x, y, scale) {
  const blade = [[0,1],[-2,-4],[0,-9],[5,-15],[8,-16],[9,-11],[7,-5],[4,-1]];
  ctx.globalAlpha = .24;
  polygon(ctx, mapped([[-11,0],[1,-6],[14,-2],[19,3],[7,5],[-9,4]], x, y, scale), 3);
  ctx.globalAlpha = 1;
  [-1.3,-.72,-.32,.52,1.12,1.73].forEach((angle, index) => {
    const size = scale * (index % 2 === 0 ? .83 : 1);
    polygon(ctx, mapped(blade, x, y, size, angle), index % 2 === 0 ? 4 : 5, 2);
    const [a, b] = mapped([[1,-2],[6,-13]], x, y, size, angle);
    line(ctx, a, b, index % 2 === 0 ? 5 : 6);
  });
}

function renderLand(ctx, layout) {
  const { width, height, mobile } = layout;
  const palmSites = mobile
    ? [[.98,80,.94,-1],[.02,39,.93,1],[.88,115,.64,1],[.95,18,.71,-1]]
    : [[.014,24,1.1,1],[.43,10,.86,1],[.58,105,.77,1],[.73,98,1.12,-1],[.98,63,.99,-1],[.96,129,.81,1]];
  for (let index = 0; index < width * height / 190; index++) {
    const x = Math.floor(hash(index, 415) * width);
    const y = Math.floor(hash(index, 5641) * shore(layout, x));
    if (y < height * .31 && x < width * (mobile ? .85 : .43)) continue;
    const shade = index % 4 ? 7 : 6;
    ctx.globalAlpha = .38;
    line(ctx, [x,y], [x + 2 + index % 4,y - 1], shade);
    if (index % 6 === 0) dot(ctx, x + 2, y + 2, 4);
    ctx.globalAlpha = 1;
  }
  const rockSites = mobile
    ? [[.09,13,.58],[.36,6,.43],[.94,9,.63],[.56,68,.49],[.04,70,.5]]
    : [[.13,10,.71],[.19,14,.93],[.27,11,.58],[.45,12,.55],[.57,8,.87],[.70,12,.55],[.93,8,1.1],[.98,25,.64],[.82,78,.55],[.68,98,.72],[.53,113,.68]];
  rockSites.forEach(([u, offset, scale], index) => rock(ctx, width * u, shore(layout, width * u) - offset, scale, index % 2 ? .2 : -.22));
  const plantSites = mobile ? [[.05,23,.69],[.96,59,.66],[.77,82,.65]] : [[.24,13,.8],[.34,11,.94],[.54,30,.7],[.61,62,.83],[.75,40,.97],[.91,24,.83],[.88,104,.85],[.99,103,.9]];
  plantSites.forEach(([u, offset, scale]) => succulent(ctx, width * u, shore(layout, width * u) - offset, scale));
  palmSites.sort((a, b) => (shore(layout, width * a[0]) - a[1]) - (shore(layout, width * b[0]) - b[1]));
  palmSites.forEach(([u, offset, scale, flip]) => palm(ctx, width * u, shore(layout, width * u) - offset, scale, flip));
}

function renderSurf(ctx, layout, time) {
  const wave = (x, phase) => Math.sin(x / 12 + phase) * 2.5 + Math.sin(x / 28 + phase * .63) * 3.5 + Math.sin(x / 5.8 - phase) * .9;
  for (let band = 0; band < 4; band++) {
    const phase = time * .52 + band * 1.21;
    const offset = [-1, 5, 17, 28][band] + Math.sin(phase) * (band === 0 ? 2.5 : 5);
    for (let x = 0; x < layout.width; x++) {
      const y = shore(layout, x) + offset + wave(x, phase) * (band === 0 ? .74 : 1.25);
      const variation = hash(x, band * 547);
      if (band === 0 || variation > .13 + band * .08) {
        ctx.globalAlpha = band < 2 ? .86 : .51;
        dot(ctx, x, y, variation > .16 ? 7 : 6, 1, band < 2 && variation > .65 ? 2 : 1);
      }
      if (variation > .47) {
        ctx.globalAlpha = band < 2 ? .54 : .3;
        dot(ctx, x, y + 2 + 2 * hash(x, band), variation > .83 ? 7 : 6);
      }
      if (band && variation > .8) {
        ctx.globalAlpha = .25;
        dot(ctx, x, y - 3 + wave(x, phase + 1), 7, variation > .95 ? 3 : 1);
      }
    }
  }
  for (let step = 0; step < layout.width / 5; step++) {
    const x = step * 5 + hash(step, 234) * 5;
    const tide = time * .52 + 1.21;
    const direction = hash(step, 571) > .49 ? 1 : -1;
    const y = shore(layout, x) + 8 + Math.sin(tide) * 5 + wave(x, tide);
    const a = [x, y];
    const b = [x + direction * 3, y + 3 + hash(step, 421) * 3];
    const c = [x + direction * (5 + 5 * hash(step, 22)), y + 3 + hash(step, 465) * 2];
    const crest = .37 + .22 * Math.sin(time * .48 + step);
    ctx.globalAlpha = crest;
    line(ctx, a, b, 7);
    line(ctx, b, c, 6);
    if (step % 3 === 0) {
      ctx.globalAlpha = crest * .62;
      line(ctx, b, [b[0] - direction * 3, b[1] + 4], 6);
    }
  }
  for (let step = 0; step < layout.width / 2.7; step++) {
    const x = hash(step, 5706) * layout.width;
    const edge = shore(layout, x) + 16;
    const y = mix(edge, layout.height, hash(step, 9250));
    const blink = .3 + .7 * (.5 + .5 * Math.sin(time * .8 + step)) ** 2;
    ctx.globalAlpha = blink * (step % 7 === 0 ? .64 : .29);
    dot(ctx, x, y, step % 7 === 0 ? 7 : 5, step % 4 === 0 ? 3 : 1);
    if (step % 19 === 0) dot(ctx, x + 1, y - 1, 7, 1, 3);
  }
  ctx.globalAlpha = 1;
}

function pieceCenter(piece, layout) {
  const x = layout.width * (layout.mobile ? piece.mobileX : piece.x);
  const offset = layout.mobile ? 26 + (piece.height % 4) * 5 : piece.height;
  return [x, shore(layout, x) - offset];
}

function berth(layout) {
  const x = layout.width * (layout.mobile ? .50 : .70);
  return [x, shore(layout, x) - (layout.mobile ? 4 : 8)];
}

const glyphLines = {
  code: [[[-7,-2],[-10,0],[-7,2]], [[7,-2],[10,0],[7,2]], [[2,-4],[-2,4]]],
  chart: [[[-9,5],[9,5]], [[-6,3],[-6,0]], [[-2,3],[-2,-2]], [[2,3],[2,-1]], [[6,3],[6,-5]]],
  data: [[[-7,-4],[-4,-6],[4,-6],[7,-4],[4,-2],[-4,-2],[-7,-4],[-7,4],[-4,6],[4,6],[7,4],[7,-4]], [[-7,0],[-3,2],[3,2],[7,0]]],
  spark: [[[0,-7],[2,-2],[7,0],[2,2],[0,7],[-2,2],[-7,0],[-2,-2],[0,-7]]],
};

function drawLoose(ctx, piece, points, center, alpha, highlight, scale) {
  ctx.globalAlpha = .31 * alpha;
  polygon(ctx, points.map(([x, y]) => [x + 3, y + 5]), 3);
  ctx.globalAlpha = .77 * alpha;
  polygon(ctx, points, piece.color, 2);
  ctx.globalAlpha = alpha;
  line(ctx, points[0], points[1], 6);
  line(ctx, points[1], points[2], 7);
  line(ctx, points[2], points[3], 6);
  line(ctx, points[5], points[6], 5);
  glyphLines[piece.glyph].forEach(points => {
    const placed = mapped(points, ...center, scale);
    placed.slice(1).forEach((point, index) => line(ctx, placed[index], point, 7));
  });
  if (highlight) {
    const [x, y] = center;
    [-1, 1].forEach(dx => [-1, 1].forEach(dy => {
      const a = [x + dx * 22 * scale, y + dy * 15 * scale];
      line(ctx, a, [a[0] - dx * 4, a[1]], 7);
      line(ctx, a, [a[0], a[1] - dy * 4], 7);
    }));
  }
  ctx.globalAlpha = 1;
}

function drawFitted(ctx, index, points, alpha = 1) {
  ctx.globalAlpha = alpha;
  polygon(ctx, points, [2, 3, 3, 4][index], 1);
  line(ctx, points[0], points[1], 5);
  line(ctx, points[1], points[2], index === 3 ? 7 : 5);
  line(ctx, points[2], points[3], index === 3 ? 7 : 4);
  line(ctx, points[5], points[6], index === 0 ? 4 : 2);
  if (index === 1 || index === 2) {
    const start = points[1];
    const end = points[2];
    [0, .36, .72].forEach(amount => {
      const x = mix(start[0], end[0], amount) + 1;
      const y = mix(start[1], end[1], amount) + 3;
      dot(ctx, x, y, 6, 2, index === 1 ? 2 : 1);
    });
  }
  ctx.globalAlpha = 1;
}

function expeditionPoint(layout, t) {
  const [x, y] = berth(layout);
  return [
    x + layout.width * (layout.mobile ? .44 : .27) * (.3 * t + .7 * t * t),
    y + layout.height * (.22 * Math.sin(t * Math.PI / 2) + .17 * t),
  ];
}

function drawWake(ctx, layout, progress) {
  for (let step = 1; step < 34; step++) {
    const lag = step / 134;
    const time = progress - lag;
    if (time <= 0) break;
    const [x, y] = expeditionPoint(layout, time);
    if (y < shore(layout, x) + 5) continue;
    const [nextX, nextY] = expeditionPoint(layout, time + .01);
    const distance = Math.hypot(nextX - x, nextY - y);
    const offset = 3 + step * .34;
    const alpha = (1 - step / 34) * .73 * Math.sin(progress * 52 + step * .62) ** 2;
    [-1, 1].forEach(side => {
      ctx.globalAlpha = alpha;
      dot(ctx, x - side * (nextY - y) / distance * offset, y + side * (nextX - x) / distance * offset, step % 3 === 0 ? 7 : 5, step % 3 === 0 ? 3 : 1);
    });
  }
  ctx.globalAlpha = 1;
}

function drawVessel(ctx, layout, time, completedAt, fitted, reduced) {
  const elapsed = completedAt === null ? -1 : time - completedAt;
  const mast = clamp(elapsed / .48);
  const sail = smooth(clamp((elapsed - .49) / .7));
  const progress = smooth(clamp((elapsed - 1.30) / 4.6));
  const [x, seaY] = expeditionPoint(layout, progress);
  const water = smooth(clamp((seaY - shore(layout, x)) / 14));
  const sailing = progress < 1 && !reduced;
  const y = seaY + (sailing ? Math.sin(time * 6.3) * water * 2.1 : 0);
  const rotation = sailing ? Math.sin(time * 4.4) * water * .052 + progress * .15 : progress * .13;
  const scale = mix(layout.mobile ? .84 : 1.12, .37, progress);
  const map = shape => mapped(shape, x, y, scale, rotation);
  if (water > 0 && !reduced) drawWake(ctx, layout, progress);
  if (fitted.size) {
    ctx.globalAlpha = .26;
    polygon(ctx, map([[-27,12],[-15,10],[20,9],[29,8],[25,13],[11,17],[-15,17]]), 1);
    ctx.globalAlpha = 1;
  }
  if (mast > 0) {
    const [base, tip, edge] = map([[1,-5],[-2,mix(-5,-50,ease(mast))],[-1,mix(-5,-50,ease(mast))]]);
    line(ctx, base, tip, 1, 2);
    line(ctx, base, edge, 6);
  }
  if (sail > 0) {
    const flutter = reduced ? 0 : Math.sin(time * 7) * 1.5;
    const cloth = [[-2,-49],[-1,-37],[0,-23],[1,-12],[sail * 26,-13],[sail * (18 + flutter),-25],[sail * 8,-40]];
    const shade = [[-1,-44],[sail * 11,-34],[sail * 19,-24],[sail * 26,-13],[sail * 17,-15],[sail * 7,-29]];
    polygon(ctx, map(cloth), 7, 2);
    polygon(ctx, map(shade), 6);
    const [a,b,c,d] = map([[2,-36],[sail * 12,-29],[2,-24],[sail * 20,-18]]);
    if (sail > .43) {
      line(ctx, a, b, 6);
      line(ctx, c, d, 5);
    }
  }
  pieces.forEach((piece, index) => {
    if (fitted.has(index)) drawFitted(ctx, index, map(piece.hull));
  });
  if (water > 0) {
    ctx.globalAlpha = (.22 + (sailing ? Math.sin(time * 6) ** 2 * .43 : .14)) * water;
    const [a, b, c] = map([[-27,11],[-13,14],[5,15]]);
    line(ctx, a, b, 6);
    line(ctx, b, c, 5);
    ctx.globalAlpha = 1;
  }
}

export function mountIntro(root) {
  if (!root || root.dataset.phase64Mounted) return;
  root.dataset.phase64Mounted = 'true';
  root.classList.add('phase64-intro');
  root.setAttribute('aria-labelledby', 'phase64-intro-title');
  root.innerHTML = `
    <canvas class="phase64-scene" aria-hidden="true"></canvas>
    <div class="phase64-copy">
      <h1 id="phase64-intro-title" lang="en">Reassemble<br>The Project.</h1>
      <p>흩어진 오픈소스 기술을 연결하고 새로운 가능성을 발견하세요.</p>
      <div class="phase64-actions">
        <a href="#discovery">기술 탐색 <span aria-hidden="true">↓</span></a>
        <button type="button" data-intro-start aria-controls="phase64-play" aria-expanded="false">배 조립하기</button>
      </div>
        <a class="phase64-overview-link" href="/overview">통합 대시보드 <span aria-hidden="true">↗</span></a>
    </div>
    <div class="phase64-playfield" id="phase64-play" role="group" aria-label="해안의 배 조각" hidden>
      ${pieces.map((piece, index) => `<button class="phase64-piece" type="button" data-intro-piece="${index}" aria-label="${piece.label} 조각" aria-pressed="false"></button>`).join('')}
      <button type="button" class="phase64-piece" data-intro-berth aria-label="선택한 조각을 결합할 위치" hidden></button>
    </div>
    <div class="phase64-panel" hidden>
      <span class="phase64-dots" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      <p role="status"></p>
      <button type="button" data-intro-fit disabled>결합</button>
    </div>`;

  const canvas = root.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    root.querySelector('[data-intro-start]').hidden = true;
    return;
  }
  const ground = document.createElement('canvas');
  const groundCtx = ground.getContext('2d');
  const land = document.createElement('canvas');
  const landCtx = land.getContext('2d');
  const field = root.querySelector('.phase64-playfield');
  const panel = root.querySelector('.phase64-panel');
  const status = panel.querySelector('[role=status]');
  const progress = [...panel.querySelectorAll('i')];
  const start = root.querySelector('[data-intro-start]');
  const fit = panel.querySelector('[data-intro-fit]');
  const berthButton = root.querySelector('[data-intro-berth]');
  const buttons = [...root.querySelectorAll('[data-intro-piece]')];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const fitted = new Set();
  const moving = new Map();
  let layout;
  let active = false;
  let selected = null;
  let drag = null;
  let suppressClick = null;
  let completedAt = null;
  let visible = true;
  let frame = 0;
  let last = -Infinity;
  let time = 0;

  function positionButton(button, [x, y]) {
    button.style.left = `${100 * x / layout.width}%`;
    button.style.top = `${100 * y / layout.height}%`;
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const mobile = bounds.width <= 720;
    const pixel = mobile ? Math.min(2, bounds.width / 220) : 2.28;
    const width = Math.round(bounds.width / pixel);
    const height = Math.round(bounds.height / pixel);
    if (layout?.width === width && layout.height === height && layout.mobile === mobile) return;
    layout = { width, height, mobile };
    canvas.width = ground.width = land.width = width;
    canvas.height = ground.height = land.height = height;
    moving.forEach(morph => { morph.from = pieceCenter(pieces[morph.index], layout); });
    renderGround(groundCtx, layout);
    renderLand(landCtx, layout);
    buttons.forEach((button, index) => positionButton(button, pieceCenter(pieces[index], layout)));
    positionButton(berthButton, berth(layout));
    paint(time);
  }

  function updateControls() {
    buttons.forEach((button, index) => {
      button.hidden = fitted.has(index) || moving.has(index);
      button.setAttribute('aria-pressed', String(selected === index));
    });
    berthButton.hidden = selected === null;
    fit.disabled = selected === null;
    progress.forEach((dot, index) => dot.classList.toggle('is-fitted', fitted.has(index)));
    if (fitted.size === pieces.length) {
      status.textContent = '조립 완료 · 배가 출항합니다.';
      fit.hidden = true;
      start.textContent = '다시 조립하기';
      return;
    }
    status.textContent = selected === null
      ? `${fitted.size}/4 · 조각을 선택하거나 끌어놓으세요.`
      : `${fitted.size}/4 · ${pieces[selected].label} 선택됨`;
  }

  function reset() {
    fitted.clear();
    moving.clear();
    completedAt = null;
    selected = null;
    drag = null;
    suppressClick = null;
    fit.hidden = false;
  }

  function place(index, from) {
    if (!active || fitted.has(index) || moving.has(index)) return;
    const focusWillBeHidden = [buttons[index], berthButton, fit].includes(document.activeElement);
    selected = null;
    if (motion.matches) {
      fitted.add(index);
      if (fitted.size === pieces.length) completedAt = time - 6;
    } else {
      moving.set(index, { index, from: from ?? pieceCenter(pieces[index], layout), start: time });
    }
    updateControls();
    if (focusWillBeHidden) (buttons.find(button => !button.hidden) ?? start).focus({ preventScroll: true });
    if (motion.matches) paint(time);
  }

  function pointerPosition(event) {
    const rect = canvas.getBoundingClientRect();
    return [(event.clientX - rect.left) / rect.width * layout.width, (event.clientY - rect.top) / rect.height * layout.height];
  }

  function paint(now) {
    if (!layout) return;
    ctx.drawImage(ground, 0, 0);
    renderSurf(ctx, layout, motion.matches ? 0 : now);
    ctx.drawImage(land, 0, 0);
    const scale = layout.mobile ? .84 : 1.12;
    if (active && completedAt === null) {
      const [x, y] = berth(layout);
      ctx.globalAlpha = selected === null ? .42 : .85;
      for (let index = 0; index < 30; index += 2) {
        const angle = index / 30 * TAU;
        dot(ctx, x + Math.cos(angle) * 32 * scale, y + Math.sin(angle) * 15 * scale, selected === null ? 3 : 7, 2);
      }
      ctx.globalAlpha = 1;
    }
    drawVessel(ctx, layout, now, completedAt, fitted, motion.matches);
    pieces.forEach((piece, index) => {
      if (fitted.has(index)) return;
      const morph = moving.get(index);
      if (!morph) {
        const center = drag?.index === index && drag.moved ? drag.position : pieceCenter(piece, layout);
        const alpha = active ? .97 : .87;
        drawLoose(ctx, piece, mapped(piece.shape, ...center, scale), center, alpha, active && index === selected, scale);
        return;
      }
      const amount = motion.matches ? 1 : clamp((now - morph.start) / .62);
      const glide = smooth(amount);
      const target = berth(layout);
      const center = [mix(morph.from[0], target[0], glide), mix(morph.from[1], target[1], glide) - Math.sin(amount * Math.PI) * 12];
      const reshaped = piece.shape.map(([u, v], point) => [mix(u, piece.hull[point][0], glide), mix(v, piece.hull[point][1], glide)]);
      const points = mapped(reshaped, ...center, scale);
      if (amount < 1) {
        drawLoose(ctx, piece, points, center, 1 - glide, false, scale);
        drawFitted(ctx, index, points, glide);
        return;
      }
      moving.delete(index);
      fitted.add(index);
      drawFitted(ctx, index, points);
      if (fitted.size === pieces.length) completedAt = now;
      updateControls();
    });
  }

  function tick(timestamp) {
    frame = 0;
    if (!visible || motion.matches) return;
    if (last === -Infinity) last = timestamp;
    if (timestamp - last >= 32) {
      time += Math.min(timestamp - last, 65) / 1000;
      last = timestamp;
      paint(time);
    }
    frame = requestAnimationFrame(tick);
  }

  function schedule() {
    if (visible && !motion.matches && !frame) {
      last = -Infinity;
      frame = requestAnimationFrame(tick);
    }
  }

  start.addEventListener('click', () => {
    reset();
    active = true;
    field.hidden = false;
    panel.hidden = false;
    start.setAttribute('aria-expanded', 'true');
    start.textContent = '다시 조립하기';
    updateControls();
    buttons[0].focus({ preventScroll: true });
    if (motion.matches) paint(time);
  });

  buttons.forEach((button, index) => {
    button.addEventListener('pointerdown', event => {
      if (!active || !layout || event.button !== 0 || !event.isPrimary) return;
      suppressClick = null;
      drag = {
        index, id: event.pointerId, moved: false,
        origin: [event.clientX, event.clientY],
        position: pointerPosition(event),
      };
      button.setPointerCapture(event.pointerId);
    });
    button.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      if (!drag.moved && Math.hypot(event.clientX - drag.origin[0], event.clientY - drag.origin[1]) > 8) {
        drag.moved = true;
        selected = index;
        updateControls();
      }
      if (!drag.moved) return;
      drag.position = pointerPosition(event);
      if (motion.matches) paint(time);
    });
    button.addEventListener('pointerup', event => {
      if (drag?.id !== event.pointerId) return;
      const moved = drag.moved;
      drag = null;
      if (!moved) return;
      suppressClick = index;
      const point = pointerPosition(event);
      const target = berth(layout);
      if (Math.hypot(point[0] - target[0], point[1] - target[1]) < 32) place(index, point);
      if (motion.matches) paint(time);
    });
    const cancelDrag = () => {
      if (drag?.index !== index) return;
      drag = null;
      if (motion.matches) paint(time);
    };
    button.addEventListener('pointercancel', cancelDrag);
    button.addEventListener('lostpointercapture', cancelDrag);
    button.addEventListener('click', event => {
      if (suppressClick === index && event.detail > 0) {
        suppressClick = null;
        return;
      }
      if (fitted.has(index) || moving.has(index)) return;
      selected = selected === index ? null : index;
      updateControls();
      if (motion.matches) paint(time);
    });
  });

  [fit, berthButton].forEach(button => button.addEventListener('click', () => {
    if (selected !== null) place(selected);
  }));

  motion.addEventListener('change', () => {
    if (motion.matches && completedAt !== null) completedAt = time - 6;
    paint(time);
    if (motion.matches && completedAt !== null) {
      completedAt = time - 6;
      paint(time);
    }
    schedule();
  });

  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    schedule();
  }).observe(root);
  resize();
  schedule();
}
