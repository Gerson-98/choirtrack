import { useId } from 'react';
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
const SKIN = '#e2b893';
const HAIR = '#2a1d17';
const SHOE = '#1d1d22';

export default function UniformFigure({ items, kind, label }: { items: string[]; kind: 'w' | 'm'; label: string }) {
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
        <stop offset="0" stopColor={mix(f.c, '#000000', 0.25)} />
        <stop offset="0.38" stopColor={mix(f.c, '#ffffff', 0.55)} />
        <stop offset="0.6" stopColor={f.c} />
        <stop offset="1" stopColor={mix(f.c, '#000000', 0.3)} />
      </linearGradient>,
    );
    return `url(#${id})`;
  };
  const vol = `url(#${uid}v)`;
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

  // Una pieza con volumen: color + sombreado + contorno suave.
  const piece = (d: string, f: Fabric | string, shade = true) => {
    const fill = typeof f === 'string' ? f : paint(f);
    const tul = typeof f === 'string' ? null : tulId(f);
    return (
      <g>
        <path d={d} fill={fill} stroke="rgba(20,22,35,.28)" strokeWidth="0.8" strokeLinejoin="round" />
        {tul && <path d={d} fill={tul} />}
        {shade && <path d={d} fill={vol} />}
      </g>
    );
  };

  const head = (
    <g>
      <rect x="74" y="42" width="12" height="24" rx="4" fill={SKIN} />
      <ellipse cx="80" cy="30" rx="14" ry="16" fill={SKIN} />
      <ellipse cx="80" cy="30" rx="14" ry="16" fill={vol} />
      {kind === 'w'
        ? <>{!o.chalina && <circle cx="80" cy="11" r="8" fill={HAIR} />}<path d="M65.5 32 Q63 12 80 12.5 Q97 12 94.5 32 Q93 21 80 20 Q67 21 65.5 32Z" fill={HAIR} /></>
        : <path d="M66 28 Q65 12 80 12.5 Q95 12 94 28 Q91 19.5 80 19.5 Q69 19.5 66 28Z" fill={HAIR} />}
    </g>
  );
  const hands = (y: number, lx: number, rx: number) => (
    <g fill={SKIN}><circle cx={lx} cy={y} r="5.5" /><circle cx={rx} cy={y} r="5.5" /></g>
  );
  // Estola: sobre los hombros, con las dos puntas cayendo al frente.
  const stole = (f: Fabric) => <>
    {piece("M64 62 Q80 53 96 62 L97 68 Q80 60 63 68 Z", f)}
    {piece("M63 64 L74 70 L76 208 L63 208 Z", f)}
    {piece("M97 64 L86 70 L84 208 L97 208 Z", f)}
  </>;
  const shoes = (
    <g fill={SHOE}><ellipse cx="71" cy="333" rx="8.5" ry="4" /><ellipse cx="89" cy="333" rx="8.5" ry="4" /></g>
  );

  let body: ReactNode;
  if (kind === 'w') {
    let dress: ReactNode;
    if (o.toga) {
      const t = o.toga;
      dress = <>
        {shoes}
        {head}
        {piece("M58 66 Q80 59 102 66 L110 140 L121 328 Q80 335 39 328 L50 140 Z", t)}
        {t.c2 && <g fill={paint({ c: t.c2, metal: /c0c4cc|c9a23a/.test(t.c2) })}>
          <rect x="70" y="66" width="6" height="264" /><rect x="84" y="66" width="6" height="264" />
        </g>}
        {piece("M60 68 Q45 74 43 100 L29 180 Q42 187 56 181 L63 110 Z", t)}
        {piece("M100 68 Q115 74 117 100 L131 180 Q118 187 104 181 L97 110 Z", t)}
        {hands(187, 42, 118)}
      </>;
    } else if (o.vestido) {
      const v = o.vestido;
      dress = <>
        {o.capa && piece("M58 64 Q80 57 102 64 L123 212 Q80 222 37 212 Z", { ...v, c: mix(v.c, '#000000', 0.18) })}
        {shoes}
        <g fill={SKIN}><path d="M51 86 L44 178 L52 180 L60 96 Z" /><path d="M109 86 L116 178 L108 180 L100 96 Z" /></g>
        {hands(183, 48, 112)}
        {head}
        {piece("M60 66 Q80 59 100 66 L102 92 Q98 116 98 140 L62 140 Q62 116 58 92 Z", v)}
        {piece("M62 138 L98 138 L116 327 Q80 334 44 327 Z", v)}
        {piece("M60 66 Q49 70 49 90 L60 94 Z", v)}
        {piece("M100 66 Q111 70 111 90 L100 94 Z", v)}
      </>;
    } else {
      const blusa = o.blusa ?? { c: '#ffffff', metal: false };
      const falda = o.falda ?? { c: '#2b2b33', metal: false };
      const top = o.saco ?? blusa;
      dress = <>
        {shoes}
        {head}
        {piece("M62 140 L98 140 L112 327 Q80 333 48 327 Z", falda)}
        {piece("M60 66 Q80 59 100 66 L103 94 Q99 118 98 142 L62 142 Q61 118 57 94 Z", blusa)}
        {o.saco && <>
          {piece("M57 66 L72 62 L80 114 L88 62 L103 66 L106 100 L104 168 L56 168 L54 100 Z", o.saco)}
          {piece("M72 62 L80 114 L70 94 L66 76 Z", { ...o.saco, c: mix(o.saco.c, '#000000', 0.2) }, false)}
          {piece("M88 62 L80 114 L90 94 L94 76 Z", { ...o.saco, c: mix(o.saco.c, '#000000', 0.2) }, false)}
        </>}
        {piece("M60 67 Q49 71 47 94 L41 177 L52 179 L60 104 Z", top)}
        {piece("M100 67 Q111 71 113 94 L119 177 L108 179 L100 104 Z", top)}
        {hands(183, 46, 114)}
      </>;
    }
    const ch = o.chalina;
    body = <>
      {dress}
      {o.estola && stole(o.estola)}
      {ch && <>
        {/* Chalina sobre la cabeza: cubre el cabello y cae por los hombros */}
        {piece("M66 40 Q62 7 80 7 Q98 7 94 40 Q100 56 108 72 L106 116 Q100 120 94 116 L92 62 Q93 50 92 44 Q91 21 80 21 Q69 21 68 44 Q67 50 68 62 L66 116 Q60 120 54 116 L52 72 Q60 56 66 40 Z", ch)}
      </>}
    </>;
  } else {
    const pant = o.pantalon ?? { c: '#2b2b33', metal: false };
    const shirt = o.camisa ?? { c: '#ffffff', metal: false };
    const jacket = o.saco;
    body = <>
      {piece("M61 148 L80 148 L79 331 L66 331 Z", pant)}
      {piece("M80 148 L99 148 L94 331 L81 331 Z", pant)}
      {shoes}
      {head}
      {piece("M58 64 Q80 58 102 64 L104 96 L100 158 L60 158 L56 96 Z", shirt)}
      {piece("M72 57 L80 66 L73 72 Z", { ...shirt, c: mix(shirt.c, '#ffffff', 0.1) }, false)}
      {piece("M88 57 L80 66 L87 72 Z", { ...shirt, c: mix(shirt.c, '#ffffff', 0.1) }, false)}
      {o.corbata && <>
        {piece("M77 64 L83 64 L82 71 L78 71 Z", o.corbata, false)}
        {piece("M78 71 L82 71 L86.5 132 L80 141 L73.5 132 Z", o.corbata)}
      </>}
      {jacket && <>
        {piece("M56 64 L73 59 L80 128 L87 59 L104 64 L106 100 L104 178 L56 178 L54 100 Z", jacket)}
        {piece("M73 59 L80 128 L70 96 L65 79 Z", { ...jacket, c: mix(jacket.c, '#000000', 0.22) }, false)}
        {piece("M87 59 L80 128 L90 96 L95 79 Z", { ...jacket, c: mix(jacket.c, '#000000', 0.22) }, false)}
        <circle cx="80" cy="138" r="1.8" fill={mix(jacket.c, '#000000', 0.45)} />
      </>}
      {o.estola && stole(o.estola)}
      {piece("M58 66 Q47 70 45 94 L41 178 L52 180 L60 104 Z", jacket ?? shirt)}
      {piece("M102 66 Q113 70 115 94 L119 178 L108 180 L100 104 Z", jacket ?? shirt)}
      {hands(184, 46, 114)}
    </>;
  }

  return (
    <svg className="u-fig" viewBox="0 0 160 345" role="img" aria-label={label}>
      <defs>
        <linearGradient id={`${uid}v`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.22" />
          <stop offset="0.32" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.26" />
        </linearGradient>
        {defs}
      </defs>
      <ellipse cx="80" cy="336" rx="44" ry="6" fill="rgba(21,26,45,.12)" />
      {body}
    </svg>
  );
}
