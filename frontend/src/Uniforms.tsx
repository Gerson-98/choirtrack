import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft, ChevronRight, Pencil, Check, X, TriangleAlert, Lock, LogOut, CalendarDays, ArrowLeftRight,
} from 'lucide-react';
import api from './api';
import { Toast } from './ui';
import { WhatsAppIcon } from './share';

interface Uniform { date: string; women: string[]; men: string[]; note: string | null }
type Who = 'todos' | 'hermanas' | 'hermanos';

const PIN_KEY = 'uniform-pin';
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MONTHS_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

// Fecha de hoy en Guatemala, como yyyy-mm-dd
function todayGT() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guatemala' }).format(new Date());
}
function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}
function parts(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return { y, m: m - 1, d };
}
const longDate = (date: string) => `${parts(date).d} de ${MONTHS[parts(date).m]}`;

// Todos los domingos de un año, como yyyy-mm-dd
function sundaysOf(year: number) {
  const out: string[] = [];
  const d = new Date(Date.UTC(year, 0, 1));
  while (d.getUTCDay() !== 0) d.setUTCDate(d.getUTCDate() + 1);
  while (d.getUTCFullYear() === year) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 7);
  }
  return out;
}

function relative(date: string, today: string) {
  const n = daysBetween(today, date);
  if (n === 0) return '¡Es hoy!';
  if (n === 1) return 'Es mañana';
  if (n < 0) return n === -1 ? 'Fue ayer' : `Fue hace ${-n} días`;
  if (n <= 6) return 'Este domingo';
  if (n <= 13) return 'El próximo domingo';
  return `Faltan ${n} días`;
}

// Muestras de color: se buscan nombres de colores dentro de cada prenda.
const COLORS: [RegExp, string][] = [
  [/azul rey/i, '#1f4fbf'], [/azul marino/i, '#1b2a4e'], [/azul centenario|centenario/i, '#2f4a6d'],
  [/celeste/i, '#8cc8ec'], [/gris claro/i, '#cfd2d8'], [/gris oscuro/i, '#4a4f57'], [/gris/i, '#8d939b'],
  [/verde cemento/i, '#8f9d8a'], [/verde/i, '#2e7d4f'], [/corinto/i, '#7b1e2d'], [/roj[oa]/i, '#c62828'],
  [/rosa pastel/i, '#f6c9d4'], [/rosa/i, '#e889a8'], [/lila/i, '#b9a2d8'], [/morad[oa]/i, '#6a3d9a'],
  [/pitaya/i, '#d81b78'], [/café/i, '#6b4226'], [/terracota/i, '#c0603a'], [/durazno/i, '#f6b58f'],
  [/beige/i, '#e3d3b4'], [/dorad[oa]/i, '#c9a23a'], [/plata/i, '#c0c4cc'],
  [/negr[oa]/i, '#141414'], [/blanc[oa]/i, '#ffffff'],
];
function swatches(piece: string) {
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
// Paleta del domingo: los colores distintos de todas las prendas visibles
function palette(pieces: string[]) {
  return [...new Set(pieces.flatMap(swatches))];
}

// «Toga Azul Rey con plata» → prenda «Toga», detalle «Azul Rey con plata»
function split(piece: string) {
  const m = piece.match(/^(Blusa y Saco|Camisa y Saco|Toga|Falda|Blusa|Vestido|Chalina|Pantalón|Camisa|Corbata|Traje|Saco)\s+(.*)$/i);
  return m ? { garment: m[1], detail: m[2] } : { garment: '', detail: piece };
}

function Piece({ text }: { text: string }) {
  const sw = swatches(text);
  const { garment, detail } = split(text);
  return (
    <li className="u-piece">
      <span className="u-sw" aria-hidden="true">
        {sw.length ? sw.map((h, i) => <i key={i} style={{ background: h }} />) : <i className="none" />}
      </span>
      <span className="u-pt">
        {garment && <small>{garment}</small>}
        <b>{detail}</b>
      </span>
    </li>
  );
}

function Look({ title, items, kind }: { title: string; items: string[]; kind: 'w' | 'm' }) {
  return (
    <section className={`u-look u-look-${kind}`}>
      <h3>{title}</h3>
      {items.length ? <ul>{items.map((p, i) => <Piece key={i} text={p} />)}</ul> : <p className="u-none">Sin indicar</p>}
    </section>
  );
}

function errorText(e: any) {
  return e?.response?.status === 403 ? 'bad-pin' : 'No se pudo guardar. Revisa tu internet e intenta de nuevo.';
}

function Editor({ u, pin, onCancel, onSaved, onBadPin }: {
  u: Uniform; pin: string; onCancel: () => void; onSaved: (u: Uniform) => void; onBadPin: () => void;
}) {
  const [women, setWomen] = useState(u.women.join('\n'));
  const [men, setMen] = useState(u.men.join('\n'));
  const [note, setNote] = useState(u.note ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const lines = (s: string) => s.split('\n').map(l => l.trim()).filter(Boolean);

  const save = async () => {
    setSaving(true); setError('');
    try {
      const res = await api.put(`/uniforms/${u.date}`, { women: lines(women), men: lines(men), note },
        { headers: { 'x-uniform-pin': pin } });
      onSaved(res.data);
    } catch (e) {
      const t = errorText(e);
      if (t === 'bad-pin') { onBadPin(); return; }
      setError(t); setSaving(false);
    }
  };

  return (
    <div className="u-sheet">
      <h3>Editar el domingo {longDate(u.date)}</h3>
      <p className="u-help">Escribe una prenda por renglón.</p>
      <div className="field">
        <label htmlFor="ew">Hermanas</label>
        <textarea id="ew" className="input area" rows={4} value={women} onChange={e => setWomen(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="em">Hermanos</label>
        <textarea id="em" className="input area" rows={4} value={men} onChange={e => setMen(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="en">Aviso (opcional)</label>
        <input id="en" className="input" value={note} maxLength={200} placeholder="Ej.: Santa Cena, llegar 7:30"
          onChange={e => setNote(e.target.value)} />
      </div>
      {error && <div className="alert error" role="alert"><TriangleAlert size={18} />{error}</div>}
      <div className="row">
        <button className="btn btn-secondary grow" onClick={onCancel} disabled={saving}><X size={18} />Cancelar</button>
        <button className="btn u-btn-ink grow" onClick={save} disabled={saving || (!lines(women).length && !lines(men).length)}>
          <Check size={18} />{saving ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </div>
  );
}

// Pasar el uniforme de un domingo a otro (si el otro ya tenía, se intercambian)
function Mover({ u, list, pin, onCancel, onDone, onBadPin }: {
  u: Uniform; list: Uniform[]; pin: string;
  onCancel: () => void; onDone: (from: Uniform | null, to: Uniform) => void; onBadPin: () => void;
}) {
  const year = parts(u.date).y;
  const options = sundaysOf(year).filter(d => d !== u.date);
  const byDate = new Map(list.map(x => [x.date, x]));
  const [to, setTo] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const target = to ? byDate.get(to) : undefined;

  const move = async () => {
    setSaving(true); setError('');
    try {
      const res = await api.post('/uniforms/swap', { from: u.date, to }, { headers: { 'x-uniform-pin': pin } });
      onDone(res.data.from, res.data.to);
    } catch (e) {
      const t = errorText(e);
      if (t === 'bad-pin') { onBadPin(); return; }
      setError(t); setSaving(false);
    }
  };

  return (
    <div className="u-sheet">
      <h3>Mover el uniforme del {longDate(u.date)}</h3>
      <div className="field">
        <label htmlFor="mto">¿A qué domingo lo pasas?</label>
        <select id="mto" className="select" value={to} onChange={e => setTo(e.target.value)}>
          <option value="">Elige un domingo…</option>
          {options.map(d => {
            const x = byDate.get(d);
            return (
              <option key={d} value={d}>
                {longDate(d)}{x ? ` · ${x.women[0] ?? ''}` : ' · (libre)'}
              </option>
            );
          })}
        </select>
      </div>
      {to && (
        <div className="u-swap">
          <div><span>{longDate(u.date)}</span><ArrowLeftRight size={16} /><span>{longDate(to)}</span></div>
          <p>
            {target
              ? <>Los dos domingos <b>se intercambian</b>: el {longDate(to)} tendrá «{u.women[0]}» y el {longDate(u.date)} tendrá «{target.women[0]}».</>
              : <>El uniforme pasa al {longDate(to)} y el {longDate(u.date)} queda libre.</>}
          </p>
        </div>
      )}
      {error && <div className="alert error" role="alert"><TriangleAlert size={18} />{error}</div>}
      <div className="row">
        <button className="btn btn-secondary grow" onClick={onCancel} disabled={saving}><X size={18} />Cancelar</button>
        <button className="btn u-btn-ink grow" onClick={move} disabled={saving || !to}>
          <ArrowLeftRight size={18} />{saving ? 'Moviendo…' : target ? 'Intercambiar' : 'Mover'}
        </button>
      </div>
    </div>
  );
}

function Masthead({ year, sub }: { year: number | string; sub?: string }) {
  return (
    <header className="u-mast">
      <div className="u-mast-in">
        {sub && <p className="u-kicker">{sub}</p>}
        <h1>Uniforme<span>El Cerinal</span><em>{year}</em></h1>
      </div>
    </header>
  );
}

// ── Entrada al modo editor: /uniformes/editar ──────────────
export function UniformsUnlock() {
  const navigate = useNavigate();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await api.post('/uniforms/pin', { pin: pin.trim() });
      localStorage.setItem(PIN_KEY, pin.trim());
      navigate('/uniformes', { replace: true });
    } catch (err: any) {
      setError(err?.response?.status === 403 ? 'Clave incorrecta.' : 'No se pudo conectar. Si el servidor estaba dormido, espera un minuto e intenta de nuevo.');
      setBusy(false);
    }
  };

  return (
    <div className="uni">
      <Masthead year={2027} sub="Modo editor" />
      <form className="u-main u-unlock" onSubmit={submit}>
        <div className="u-sheet">
          <div className="u-lock"><Lock size={22} /></div>
          <div className="field">
            <label htmlFor="pin">Clave de editor</label>
            <input id="pin" className="input" type="password" inputMode="numeric" autoComplete="off" autoFocus
              value={pin} onChange={e => setPin(e.target.value)} />
          </div>
          {error && <div className="alert error" role="alert"><TriangleAlert size={18} />{error}</div>}
          <button className="btn u-btn-ink btn-lg btn-block" disabled={busy || !pin.trim()}>
            {busy ? 'Comprobando…' : 'Entrar al modo editor'}
          </button>
        </div>
        <button type="button" className="btn btn-ghost u-ghost" onClick={() => navigate('/uniformes')}>
          <ChevronLeft size={18} />Ver uniformes sin editar
        </button>
      </form>
    </div>
  );
}

// ── Página pública: /uniformes ─────────────────────────────
export default function Uniforms() {
  const today = todayGT();
  const [pin, setPin] = useState(() => localStorage.getItem(PIN_KEY) ?? '');
  const admin = !!pin;
  const [list, setList] = useState<Uniform[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [slow, setSlow] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [mode, setMode] = useState<'view' | 'edit' | 'move'>('view');
  const [toast, setToast] = useState('');
  const [who, setWho] = useState<Who>(() => (localStorage.getItem('uniform-who') as Who) || 'todos');
  const stripRef = useRef<HTMLDivElement>(null);
  const touch = useRef<number | null>(null);

  const load = () => {
    setFailed(false);
    const y = Number(today.slice(0, 4));
    Promise.all([y, y + 1].map(year => api.get<Uniform[]>('/uniforms', { params: { year } })))
      .then(res => setList(res.flatMap(r => r.data).sort((a, b) => a.date.localeCompare(b.date))))
      .catch(() => setFailed(true));
  };
  useEffect(() => {
    load();
    const t = setTimeout(() => setSlow(true), 3500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { localStorage.setItem('uniform-who', who); }, [who]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2800); return () => clearTimeout(t); }, [toast]);

  const nextDate = useMemo(() => {
    if (!list?.length) return null;
    return (list.find(u => u.date >= today) ?? list[list.length - 1]).date;
  }, [list, today]);

  const current = list?.find(u => u.date === (sel ?? nextDate)) ?? null;
  const idx = current && list ? list.indexOf(current) : -1;
  const prev = list && idx > 0 ? list[idx - 1] : null;
  const next = list && idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
  const isNext = current?.date === nextDate;
  const year = current ? parts(current.date).y : 2027;

  // Mantener visible en la tira el domingo elegido
  useEffect(() => {
    const el = stripRef.current?.querySelector<HTMLElement>('[aria-current="true"]');
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [current?.date, list]);

  const show = (date: string | null) => { setSel(date); setMode('view'); };
  const exitEditor = () => { localStorage.removeItem(PIN_KEY); setPin(''); setMode('view'); };
  const badPin = () => { exitEditor(); setToast('La clave cambió. Vuelve a entrar al modo editor.'); };

  const visible = current
    ? [...(who !== 'hermanos' ? current.women : []), ...(who !== 'hermanas' ? current.men : [])]
    : [];
  const colors = palette(visible);

  const shareText = current
    ? `👔 *Uniforme El Cerinal* · Domingo ${longDate(current.date)}\n\n` +
      `*Hermanas:* ${current.women.join(', ')}\n*Hermanos:* ${current.men.join(', ')}` +
      (current.note ? `\n\n📌 ${current.note}` : '') +
      `\n\nVer todos: ${window.location.origin}/uniformes`
    : '';

  let lastMonth = -1;

  return (
    <div className="uni">
      <Masthead year={year} sub={admin ? 'Modo editor' : 'Programa de los domingos'} />

      {list && list.length > 0 && (
        <nav className="u-strip" aria-label="Domingos">
          <div className="u-strip-in" ref={stripRef}>
            {list.map(u => {
              const { m, d } = parts(u.date);
              const newMonth = m !== lastMonth;
              lastMonth = m;
              const on = u.date === current?.date;
              return (
                <button key={u.date} className={`u-day${on ? ' on' : ''}${u.date < today ? ' past' : ''}${newMonth ? ' first' : ''}`}
                  onClick={() => show(u.date)} aria-current={on ? 'true' : undefined}
                  aria-label={`Domingo ${longDate(u.date)}${u.date === nextDate ? ', el próximo' : ''}`}>
                  <small>{MONTHS_SHORT[m]}</small>
                  <b>{d}</b>
                  {u.date === nextDate && <i className="u-dot" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </nav>
      )}

      <main className="u-main">
        {admin && (
          <div className="u-editor-bar">
            <Pencil size={16} />
            <span>Modo editor</span>
            <button onClick={exitEditor}><LogOut size={15} />Salir</button>
          </div>
        )}

        {failed && (
          <div className="alert error" role="alert">
            <TriangleAlert size={18} />
            <span>No se pudo cargar el programa. <button className="link" onClick={load}>Intentar de nuevo</button></span>
          </div>
        )}

        {!list && !failed && (
          <>
            <div className="skel" style={{ height: 380, borderRadius: 20 }} />
            {slow && <p className="loading-note">Cargando… la primera vez del día puede tardar hasta un minuto.</p>}
          </>
        )}

        {list && !current && (
          <div className="u-sheet empty"><CalendarDays size={28} /><b>Todavía no hay uniformes cargados</b></div>
        )}

        {current && mode === 'edit' && (
          <Editor u={current} pin={pin} onCancel={() => setMode('view')} onBadPin={badPin}
            onSaved={u => { setList(l => l!.map(x => (x.date === u.date ? u : x))); setMode('view'); setToast('Uniforme guardado'); }} />
        )}

        {current && mode === 'move' && list && (
          <Mover u={current} list={list} pin={pin} onCancel={() => setMode('view')} onBadPin={badPin}
            onDone={(from, to) => {
              setList(l => {
                const rest = l!.filter(x => x.date !== to.date && x.date !== current.date);
                return [...rest, to, ...(from ? [from] : [])].sort((a, b) => a.date.localeCompare(b.date));
              });
              show(to.date);
              setToast(from ? 'Uniformes intercambiados' : 'Uniforme movido');
            }} />
        )}

        {current && mode === 'view' && (
          <>
            <article
              className={`u-card${isNext ? ' is-next' : ''}`}
              onTouchStart={e => { touch.current = e.touches[0].clientX; }}
              onTouchEnd={e => {
                if (touch.current === null) return;
                const dx = e.changedTouches[0].clientX - touch.current;
                touch.current = null;
                if (dx < -60 && next) show(next.date);
                if (dx > 60 && prev) show(prev.date);
              }}
            >
              <div className="u-card-head">
                <button className="u-arrow" onClick={() => prev && show(prev.date)} disabled={!prev} aria-label="Domingo anterior">
                  <ChevronLeft size={22} />
                </button>
                <div className="u-date">
                  <span className="u-when">{relative(current.date, today)}</span>
                  <h2>Domingo {longDate(current.date)}</h2>
                </div>
                <button className="u-arrow" onClick={() => next && show(next.date)} disabled={!next} aria-label="Domingo siguiente">
                  <ChevronRight size={22} />
                </button>
              </div>

              {colors.length > 0 && (
                <div className="u-palette" aria-hidden="true">
                  {colors.map(c => <i key={c} style={{ background: c }} />)}
                </div>
              )}

              {current.note && <div className="u-note">📌 {current.note}</div>}

              <div className="u-who" role="tablist" aria-label="Mostrar uniforme de">
                {(['todos', 'hermanas', 'hermanos'] as Who[]).map(w => (
                  <button key={w} role="tab" aria-selected={who === w} onClick={() => setWho(w)}>
                    {w === 'todos' ? 'Todos' : w === 'hermanas' ? 'Hermanas' : 'Hermanos'}
                  </button>
                ))}
              </div>

              <div className={`u-outfit${who === 'todos' ? ' both' : ''}`}>
                {who !== 'hermanos' && <Look title="Hermanas" items={current.women} kind="w" />}
                {who !== 'hermanas' && <Look title="Hermanos" items={current.men} kind="m" />}
              </div>

              {!isNext && (
                <button className="u-back" onClick={() => show(null)}>Volver al próximo domingo</button>
              )}
            </article>

            <p className="u-hint">Desliza la tarjeta o toca una fecha para ver otro domingo</p>

            <div className="u-actions">
              <a className="btn btn-wa btn-block" href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noreferrer">
                <WhatsAppIcon />Compartir por WhatsApp
              </a>
              {admin && (
                <div className="row">
                  <button className="btn u-btn-ink grow" onClick={() => setMode('edit')}><Pencil size={18} />Editar</button>
                  <button className="btn btn-secondary grow" onClick={() => setMode('move')}><ArrowLeftRight size={18} />Mover</button>
                </div>
              )}
            </div>
          </>
        )}
      </main>
      {toast && <Toast>{toast}</Toast>}
    </div>
  );
}
