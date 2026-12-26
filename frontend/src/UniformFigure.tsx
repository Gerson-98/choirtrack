import { memo, useId } from 'react';
import type { ReactNode } from 'react';

// ── Colores de las prendas ─────────────────────────────────
// Se buscan nombres de colores dentro del texto de cada prenda.
const COLORS: [RegExp, string][] = [
  [/azul rey/i, '#1f4fbf'], [/azul marino/i, '#1b2a4e'], [/azul centenario|centenario/i, '#2f4a6d'],
  [/celeste/i, '#8cc8ec'], [/gris claro/i, '#cfd2d8'], [/gris oscuro/i, '#4a4f57'], [/gris/i, '#8d939b'],
  [/verde cemento/i, '#8f9d8a'], [/verde/i, '#2e7d4f'], [/corinto/i, '#7b1e2d'], [/roj[oa]/i, '#c62828'],
  [/rosa pastel/i, '#f6c9d4'], [/rosa/i, '#e889a8'], [/lila/i, '#b9a2d8'], [/morad[oa]/i, '#6a3d9a'],
  [/pitaya/i, '#d81b78'], [/café/i, '#6b4226'], [/terracota/i, '#c0603a'], [/durazno/i, '#f6b58f'],
  [/beige/i, '#e3d3b4'], [/dorad[oa]/i, '#c9a23a'], [/plata/i, '#c0c4cc'],
  [/negr[oa]/i, '#141414'], [/blanc[oa]/i, '#ffffff'],
];

export function swatches(piece: string) {
  let rest = piece;
  const found: { at: number; hex: string }[] = [];
  for (const [re, hex] of COLORS) {
    const m = rest.match(re);
    if (m && m.index !== undefined) {
      found.push({ at: m.index, hex });
      rest = rest.slice(0, m.index) + ' '.repeat(m[0].length) + rest.slice(m.index + m[0].length);
    }
  }
  return found.sort((a, b) => a.at - b.at).slice(0, 2).map(f => f.hex);
}

function mix(hex: string, to: string, t: number) {
  const full = (h: string) => (h.length === 4 ? '#' + [...h.slice(1)].map(c => c + c).join('') : h);
  const p = (h: string) => [1, 3, 5].map(i => parseInt(full(h).slice(i, i + 2), 16));
  const a = p(hex), b = p(to);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

// ── Lectura del uniforme ───────────────────────────────────
interface Fabric { c: string; c2?: string; tul?: string; metal: boolean }

function fabric(detail: string): Fabric {
  const [base, extra = ''] = detail.split(/\s+(?:con|tul)\s+/i);
  const main = swatches(base)[0] ?? swatches(detail)[0] ?? '#b9bcc4';
  const second = swatches(extra)[0];
  return {
    c: main,
    c2: /\scon\s/i.test(detail) && !/capa/i.test(detail) ? second : undefined,
    tul: /\stul\s/i.test(detail) ? second : undefined,
    metal: /met[aá]lic|dorad|plata/i.test(base),
  };
}

const GARMENT = /^(Blusa y Saco|Camisa y Saco|Toga|Falda|Blusa|Vestido|Chalina|Estola|Pantal[oó]n|Camisa|Corbata|Traje|Saco)\s+(.*)$/i;

interface Outfit {
  toga?: Fabric; vestido?: Fabric; capa?: boolean; falda?: Fabric; blusa?: Fabric; saco?: Fabric;
  chalina?: Fabric; estola?: Fabric; pantalon?: Fabric; camisa?: Fabric; corbata?: Fabric;
}

function readOutfit(items: string[]): Outfit {
  const o: Outfit = {};
  for (const it of items) {
    const m = it.trim().match(GARMENT);
    if (!m) continue;
    const g = m[1].toLowerCase(), f = fabric(m[2]);
    if (g === 'toga') o.toga = f;
    else if (g === 'vestido') { o.vestido = f; o.capa = /con capa/i.test(m[2]); }
    else if (g === 'falda') o.falda = f;
    else if (g === 'blusa') o.blusa = f;
    else if (g === 'blusa y saco') { o.saco = f; o.blusa = { ...f, c: mix(f.c, '#ffffff', 0.18) }; }
    else if (g === 'camisa') o.camisa = f;
    else if (g === 'camisa y saco') { o.saco = f; o.camisa = { ...f, c: mix(f.c, '#ffffff', 0.18) }; }
    else if (g === 'saco') o.saco = f;
    else if (g === 'traje') { o.saco = f; o.pantalon ??= f; }
    else if (g.startsWith('pantal')) o.pantalon = f;
    else if (g === 'chalina') o.chalina = f;
    else if (g === 'estola') o.estola = f;
    else if (g === 'corbata') o.corbata = f;
  }
  return o;
}

// ── Dibujo ─────────────────────────────────────────────────
// Figura de cuerpo entero en SVG puro: solo trazos y degradados (sin filtros),
// para que se dibuje al instante también en celulares sencillos.
const SKIN = '#dcae86';
const SKIN_D = '#b9845e';
const HAIR = '#2a1d17';
const SHOE = '#1b1b20';

// Mano: forma alargada con el pulgar hacia el cuerpo.
const handD = (x: number, y: number, side: 1 | -1) =>
  `M${x - 4} ${y - 5} Q${x - 5.5} ${y + 3} ${x - 3} ${y + 9} Q${x} ${y + 12} ${x + 3} ${y + 9} Q${x + 5.5} ${y + 3} ${x + 4} ${y - 5} Z ` +
  `M${x + side * 3.5} ${y - 2} Q${x + side * 6.5} ${y + 2} ${x + side * 5} ${y + 6} Q${x + side * 3} ${y + 5} ${x + side * 2.5} ${y + 1} Z`;

function UniformFigure({ items, kind, label }: { items: string[]; kind: 'w' | 'm'; label: string }) {
  const uid = 'uf' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const o = readOutfit(items);
  let n = 0;
  const defs: ReactNode[] = [];

  // Relleno de una tela: color plano, brillo metálico o tul encima.
  const paint = (f: Fabric) => {
    if (!f.metal) return f.c;
    const id = `${uid}m${n++}`;
    defs.push(
      <linearGradient key={id} id={id} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={mix(f.c, '#000000', 0.28)} />
        <stop offset="0.3" stopColor={mix(f.c, '#ffffff', 0.6)} />
        <stop offset="0.48" stopColor={f.c} />
        <stop offset="0.7" stopColor={mix(f.c, '#ffffff', 0.35)} />
        <stop offset="1" stopColor={mix(f.c, '#000000', 0.34)} />
      </linearGradient>,
    );
    return `url(#${id})`;
  };
  const tulId = (f: Fabric) => {
    if (!f.tul) return null;
    const id = `${uid}t${n++}`;
    defs.push(
      <pattern key={id} id={id} width="3" height="3" patternUnits="userSpaceOnUse">
        <rect width="3" height="3" fill={f.tul} opacity="0.3" />
        <circle cx="1.5" cy="1.5" r="0.55" fill={f.tul} opacity="0.5" />
      </pattern>,
    );
    return `url(#${id})`;
  };
  const vol = `url(#${uid}v)`;
  const top = `url(#${uid}l)`;

  // Una pieza con volumen: color + luz lateral + luz desde arriba + contorno suave.
  const piece = (d: string, f: Fabric | string, shade = true) => {
    const fill = typeof f === 'string' ? f : paint(f);
    const tul = typeof f === 'string' ? null : tulId(f);
    return (
      <g>
        <path d={d} fill={fill} stroke="rgba(20,22,35,.3)" strokeWidth="0.7" strokeLinejoin="round" />
        {tul && <path d={d} fill={tul} />}
        {shade && <><path d={d} fill={vol} /><path d={d} fill={top} /></>}
      </g>
    );
  };
  // Pliegues de la tela: una línea de sombra y, al lado, un brillo.
  const folds = (ds: string[], w = 1.3) => (
    <g fill="none" strokeLinecap="round">
      {ds.map((d, i) => <g key={i}>
        <path d={d} stroke="rgba(10,12,25,.2)" strokeWidth={w} />
        <path d={d} stroke="rgba(255,255,255,.16)" strokeWidth={w * 0.7} transform="translate(1.3 0)" />
      </g>)}
    </g>
  );
  const dark = (f: Fabric, t = 0.22): Fabric => ({ ...f, c: mix(f.c, '#000000', t) });
  const btn = (x: number, y: number, c: string, r = 1.3) => (
    <g><circle cx={x} cy={y} r={r} fill={c} /><circle cx={x - r * 0.3} cy={y - r * 0.3} r={r * 0.4} fill="rgba(255,255,255,.45)" /></g>
  );

  const hairBack = kind === 'w' && !o.chalina && (
    <path d="M64 30 Q62 8 80 8 Q98 8 96 30 Q97 46 92 55 L68 55 Q63 46 64 30 Z" fill={HAIR} />
  );
  const head = (
    <g>
      {hairBack}
      <path d="M74 38 L86 38 L87 60 Q80 64 73 60 Z" fill={SKIN} />
      <path d="M74 38 L86 38 L86.5 49 Q80 53 73.5 49 Z" fill={SKIN_D} opacity="0.45" />
      <ellipse cx="67" cy="30" rx="2.3" ry="3.8" fill={SKIN_D} />
      <ellipse cx="93" cy="30" rx="2.3" ry="3.8" fill={SKIN_D} />
      <path d="M67 27 Q67 12 80 12 Q93 12 93 27 Q93 38 86.5 43.5 Q80 47.5 73.5 43.5 Q67 38 67 27 Z" fill={SKIN} />
      <path d="M67 27 Q67 12 80 12 Q93 12 93 27 Q93 38 86.5 43.5 Q80 47.5 73.5 43.5 Q67 38 67 27 Z" fill={vol} />
      {kind === 'w'
        ? <path d="M66.5 29 Q65.5 11 80 11 Q94.5 11 93.5 29 Q91 18.5 83 17.5 Q76 23 66.5 29 Z" fill={HAIR} />
        : <path d="M66.5 26 Q66 10 80 10.5 Q94 10 93.5 26 Q92 18 88 16.5 Q80 19 71 17.5 Q67.5 20 66.5 26 Z M66.6 24 L68.4 24 L68.6 31 L67 30 Z M93.4 24 L91.6 24 L91.4 31 L93 30 Z" fill={HAIR} />}
      <path d={kind === 'w' ? 'M71 15.5 Q78 12.5 87 14.5' : 'M72 13.5 Q79 11.8 87 13.2'} fill="none" stroke="rgba(255,255,255,.2)" strokeWidth="1.2" strokeLinecap="round" />
    </g>
  );
  const hands = (y: number, lx: number, rx: number) => (
    <g>
      <path d={handD(lx, y, 1)} fill={SKIN} />
      <path d={handD(rx, y, -1)} fill={SKIN} />
      <path d={handD(lx, y, 1)} fill={vol} />
      <path d={handD(rx, y, -1)} fill={vol} />
    </g>
  );
  // Estola: sobre los hombros, con las dos puntas cayendo al frente y un remate.
  const stole = (f: Fabric) => <>
    {piece('M63 62 Q80 52 97 62 L98 69 Q80 60 62 69 Z', f)}
    {piece('M62 64 L74 70 L76 206 L62 206 Z', f)}
    {piece('M98 64 L86 70 L84 206 L98 206 Z', f)}
    {piece('M62 196 L76 196 L76 206 L62 206 Z', dark(f, 0.25), false)}
    {piece('M84 196 L98 196 L98 206 L84 206 Z', dark(f, 0.25), false)}
    {folds(['M68 80 L69 190', 'M92 80 L91 190'], 0.9)}
  </>;

  let body: ReactNode;
  if (kind === 'w') {
    const shoes = (
      <g fill={SHOE}>
        <path d="M63 329 Q62 336 71 336.5 Q78 336.5 77.5 331 Z" />
        <path d="M97 329 Q98 336 89 336.5 Q82 336.5 82.5 331 Z" />
        <ellipse cx="68" cy="332.5" rx="2.6" ry="1" fill="rgba(255,255,255,.25)" />
        <ellipse cx="92" cy="332.5" rx="2.6" ry="1" fill="rgba(255,255,255,.25)" />
      </g>
    );
    let dress: ReactNode;
    if (o.toga) {
      const t = o.toga;
      dress = <>
        {shoes}
        {head}
        {piece('M60 64 Q80 57 100 64 L106 120 L118 326 Q99 332 80 329 Q61 332 42 326 L54 120 Z', t)}
        {t.c2 && <g fill={paint({ c: t.c2, metal: /c0c4cc|c9a23a/.test(t.c2) })}>
          <path d="M70 62 L76 61 L77 330 L69 330.5 Z" /><path d="M84 61 L90 62 L91 330.5 L83 330 Z" />
        </g>}
        {piece('M73 60 Q80 63 87 60 L80 73 Z', dark(t, 0.3), false)}
        {folds(['M64 132 Q60 232 52 323', 'M72 150 Q71 245 67 327', 'M88 150 Q89 245 93 327', 'M96 132 Q100 232 108 323'])}
        {piece('M61 66 Q47 70 44 96 L30 184 Q43 191 58 184 L63 110 Z', t)}
        {piece('M99 66 Q113 70 116 96 L130 184 Q117 191 102 184 L97 110 Z', t)}
        {folds(['M52 96 L41 178', 'M58 118 L51 182', 'M108 96 L119 178', 'M102 118 L109 182'], 1)}
        {hands(189, 44, 116)}
      </>;
    } else if (o.vestido) {
      const v = o.vestido;
      dress = <>
        {o.capa && <>
          {piece('M58 62 Q80 55 102 62 L124 214 Q80 225 36 214 Z', dark(v, 0.18))}
          {folds(['M60 90 L44 206', 'M100 90 L116 206'])}
        </>}
        {shoes}
        <g>
          <path d="M53 76 Q48 120 45 176 L53 178 Q56 124 61 86 Z" fill={SKIN} />
          <path d="M107 76 Q112 120 115 176 L107 178 Q104 124 99 86 Z" fill={SKIN} />
          <path d="M53 76 Q48 120 45 176 L53 178 Q56 124 61 86 Z" fill={vol} />
          <path d="M107 76 Q112 120 115 176 L107 178 Q104 124 99 86 Z" fill={vol} />
        </g>
        {hands(182, 49, 111)}
        {head}
        {piece('M63 139 L97 139 L117 326 Q99 332 80 329 Q61 332 43 326 Z', v)}
        {folds(['M70 152 Q66 240 56 324', 'M80 156 L80 328', 'M90 152 Q94 240 104 324'])}
        {piece('M61 64 Q80 58 99 64 L101 92 Q98 116 97 140 L63 140 Q62 116 59 92 Z', v)}
        <path d="M70.5 61.5 Q80 74 89.5 61.5 Q80 64.5 70.5 61.5 Z" fill={SKIN} />
        {piece('M63 134 L97 134 L97 141 L63 141 Z', dark(v, 0.28), false)}
        {piece('M61 64 Q50 68 49 88 L60 92 Z', v)}
        {piece('M99 64 Q110 68 111 88 L100 92 Z', v)}
      </>;
    } else {
      const blusa = o.blusa ?? { c: '#ffffff', metal: false };
      const falda = o.falda ?? { c: '#2b2b33', metal: false };
      const sleeve = o.saco ?? blusa;
      dress = <>
        {shoes}
        {head}
        {piece('M63 140 L97 140 L113 326 Q97 331 80 329 Q63 331 47 326 Z', falda)}
        {folds(['M70 152 Q67 240 59 324', 'M80 156 L80 328', 'M90 152 Q93 240 101 324'])}
        {piece('M61 64 Q80 58 99 64 L102 94 Q99 118 98 143 L62 143 Q61 118 58 94 Z', blusa)}
        {piece('M72 59 L80 68 L71 73 Z', blusa, false)}
        {piece('M88 59 L80 68 L89 73 Z', blusa, false)}
        {!o.saco && [82, 98, 114, 130].map(y => <g key={y}>{btn(80, y, mix(blusa.c, '#000000', 0.25), 1.1)}</g>)}
        {piece('M62 138 L98 138 L98 144 L62 144 Z', dark(falda, 0.2), false)}
        {o.saco && <>
          {piece('M57 66 L72 61 L80 112 L88 61 L103 66 L106 100 L104 166 Q80 170 56 166 L54 100 Z', o.saco)}
          {piece('M72 61 L80 112 L69 94 L64 77 L68 72 Z', dark(o.saco), false)}
          {piece('M88 61 L80 112 L91 94 L96 77 L92 72 Z', dark(o.saco), false)}
          {btn(80, 122, mix(o.saco.c, '#000000', 0.45), 1.6)}
          {btn(80, 140, mix(o.saco.c, '#000000', 0.45), 1.6)}
          {folds(['M59 150 L71 150', 'M89 150 L101 150', 'M66 122 Q70 135 68 160', 'M94 122 Q90 135 92 160'], 0.9)}
        </>}
        {piece('M60 67 Q49 71 47 94 L42 176 L52 178 L59 104 Z', sleeve)}
        {piece('M100 67 Q111 71 113 94 L118 176 L108 178 L101 104 Z', sleeve)}
        {piece('M42 172 L52 174 L52 178 L42 176 Z', dark(sleeve, 0.2), false)}
        {piece('M118 172 L108 174 L108 178 L118 176 Z', dark(sleeve, 0.2), false)}
        {folds(['M52 104 L47 168', 'M108 104 L113 168'], 0.9)}
        {hands(183, 47, 113)}
      </>;
    }
    const ch = o.chalina;
    body = <>
      {dress}
      {o.estola && stole(o.estola)}
      {ch && <>
        {/* Chalina sobre la cabeza: cubre el cabello y cae por los hombros */}
        {piece('M66 40 Q62 7 80 7 Q98 7 94 40 Q100 56 108 72 L106 116 Q100 120 94 116 L92 62 Q93 50 92 44 Q91 21 80 21 Q69 21 68 44 Q67 50 68 62 L66 116 Q60 120 54 116 L52 72 Q60 56 66 40 Z', ch)}
        {folds(['M63 46 Q58 70 59 112', 'M97 46 Q102 70 101 112', 'M70 12 Q80 9 90 12'], 1)}
      </>}
    </>;
  } else {
    const pant = o.pantalon ?? { c: '#2b2b33', metal: false };
    const shirt = o.camisa ?? { c: '#ffffff', metal: false };
    const jacket = o.saco;
    const sleeve = jacket ?? shirt;
    body = <>
      {piece('M61 148 L80 148 L79 330 L65 330 Z', pant)}
      {piece('M80 148 L99 148 L95 330 L81 330 Z', pant)}
      {folds(['M70.5 160 L72 326', 'M89.5 160 L88 326', 'M66 318 Q72 322 78 318', 'M82 318 Q88 322 94 318'], 1)}
      <g fill={SHOE}>
        <path d="M64 327 L79 327 L80 334 Q80 337.5 75 337.5 L60 337.5 Q56 337.5 58 333 Z" />
        <path d="M96 327 L81 327 L80 334 Q80 337.5 85 337.5 L100 337.5 Q104 337.5 102 333 Z" />
        <path d="M60 333.5 Q66 331.5 72 333" fill="none" stroke="rgba(255,255,255,.3)" strokeWidth="1" />
        <path d="M100 333.5 Q94 331.5 88 333" fill="none" stroke="rgba(255,255,255,.3)" strokeWidth="1" />
      </g>
      {head}
      {piece('M57 64 Q80 58 103 64 L105 96 L101 156 L59 156 L55 96 Z', shirt)}
      {!jacket && !o.corbata && [80, 96, 112, 128, 144].map(y => <g key={y}>{btn(80, y, mix(shirt.c, '#000000', 0.25), 1)}</g>)}
      {!jacket && <>
        {piece('M59 146 L101 146 L101 152 L59 152 Z', dark(pant, 0.3), false)}
        <rect x="76.5" y="146" width="7" height="6" rx="1" fill="none" stroke="#b9a46a" strokeWidth="1.2" />
      </>}
      {piece('M72 56 L80 65 L72 72 Z', { ...shirt, c: mix(shirt.c, '#ffffff', 0.1) }, false)}
      {piece('M88 56 L80 65 L88 72 Z', { ...shirt, c: mix(shirt.c, '#ffffff', 0.1) }, false)}
      {o.corbata && <>
        {piece('M77 63.5 L83 63.5 L82 71 L78 71 Z', o.corbata, false)}
        {piece('M78 71 L82 71 L86.5 132 L80 141 L73.5 132 Z', o.corbata)}
        <path d="M79.5 74 L78 128" stroke="rgba(255,255,255,.22)" strokeWidth="1" />
      </>}
      {jacket && <>
        {piece('M55 64 L73 58 L80 124 L87 58 L105 64 L107 100 L105 180 Q80 184 55 180 L53 100 Z', jacket)}
        {piece('M73 58 L80 124 L69 96 L63 77 L68 72 Z', dark(jacket), false)}
        {piece('M87 58 L80 124 L91 96 L97 77 L92 72 Z', dark(jacket), false)}
        <path d="M70 96 L80 124 L90 96" fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="0.8" />
        {btn(80, 134, mix(jacket.c, '#000000', 0.45), 1.7)}
        {btn(80, 154, mix(jacket.c, '#000000', 0.45), 1.7)}
        {folds(['M88 92 L98 91', 'M58 160 L73 160', 'M87 160 L102 160', 'M66 130 Q70 150 67 176', 'M94 130 Q90 150 93 176'], 0.9)}
      </>}
      {o.estola && stole(o.estola)}
      {piece('M58 66 Q47 70 45 94 L41 178 L52 180 L60 104 Z', sleeve)}
      {piece('M102 66 Q113 70 115 94 L119 178 L108 180 L100 104 Z', sleeve)}
      {jacket && <>
        {piece('M41 176 L52 178 L52 182 L41 180 Z', shirt, false)}
        {piece('M119 176 L108 178 L108 182 L119 180 Z', shirt, false)}
      </>}
      {folds(['M52 104 L47 170', 'M108 104 L113 170', 'M47 128 L53 132', 'M113 128 L107 132'], 0.9)}
      {hands(187, 46.5, 113.5)}
    </>;
  }

  return (
    <svg className="u-fig" viewBox="0 0 160 345" role="img" aria-label={label}>
      <defs>
        <linearGradient id={`${uid}v`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.24" />
          <stop offset="0.3" stopColor="#fff" stopOpacity="0.18" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.3" />
        </linearGradient>
        <linearGradient id={`${uid}l`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.1" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.14" />
        </linearGradient>
        <radialGradient id={`${uid}g`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#151a2d" stopOpacity="0.22" />
          <stop offset="1" stopColor="#151a2d" stopOpacity="0" />
        </radialGradient>
        {defs}
      </defs>
      <ellipse cx="80" cy="336" rx="50" ry="7" fill={`url(#${uid}g)`} />
      {body}
    </svg>
  );
}

// Solo se vuelve a dibujar si cambia el uniforme.
export default memo(UniformFigure, (a, b) => a.kind === b.kind && a.label === b.label && a.items.join('|') === b.items.join('|'));
