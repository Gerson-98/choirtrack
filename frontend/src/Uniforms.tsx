import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Pencil, Check, X, TriangleAlert, Undo2, Lock, LogOut, CalendarDays } from 'lucide-react';
import api from './api';
import { Toast, Weave } from './ui';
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
const shortDate = (date: string) => `${parts(date).d} ${MONTHS_SHORT[parts(date).m].toLowerCase()}`;

function relative(date: string, today: string) {
  const n = daysBetween(today, date);
  if (n === 0) return '¡Es hoy!';
  if (n === 1) return 'Es mañana';
  if (n < 0) return n === -1 ? 'Fue ayer' : `Fue hace ${-n} días`;
  if (n <= 6) return 'Este domingo';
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

// «Toga Azul Rey con plata» → prenda «Toga», detalle «Azul Rey con plata»
function split(piece: string) {
  const m = piece.match(/^(Blusa y Saco|Camisa y Saco|Toga|Falda|Blusa|Vestido|Chalina|Pantalón|Camisa|Corbata|Traje|Saco)\s+(.*)$/i);
  return m ? { garment: m[1], detail: m[2] } : { garment: '', detail: piece };
}

function Piece({ text }: { text: string }) {
  const sw = swatches(text);
  const { garment, detail } = split(text);
  return (
    <li className="piece">
      <span className="sw" aria-hidden="true">
        {sw.length ? sw.map((h, i) => <i key={i} style={{ background: h }} />) : <i className="none" />}
      </span>
      <span className="pt">
        {garment && <small>{garment}</small>}
        <b>{detail}</b>
      </span>
    </li>
  );
}

function Look({ title, items, kind }: { title: string; items: string[]; kind: 'w' | 'm' }) {
  return (
    <section className={`look look-${kind}`}>
      <h3>{title}</h3>
      {items.length ? <ul>{items.map((p, i) => <Piece key={i} text={p} />)}</ul> : <p className="small muted">Sin indicar</p>}
    </section>
  );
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
    } catch (e: any) {
      if (e?.response?.status === 403) { onBadPin(); return; }
      setError('No se pudo guardar. Revisa tu internet e intenta de nuevo.');
      setSaving(false);
    }
  };

  return (
    <div className="uedit panel pad">
      <h3 className="h2">Editar domingo {longDate(u.date)}</h3>
      <p className="small muted">Escribe una prenda por renglón.</p>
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
        <button className="btn btn-primary grow" onClick={save} disabled={saving || (!lines(women).length && !lines(men).length)}>
          <Check size={18} />{saving ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </div>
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
      <div className="uni-top compact">
        <div className="uni-top-in">
          <span className="eyebrow">Coro El Cerinal</span>
          <h1>Editar uniformes</h1>
        </div>
      </div>
      <Weave />
      <form className="page narrow unlock" onSubmit={submit}>
        <div className="panel pad stack">
          <div className="lock-mark"><Lock size={22} /></div>
          <div className="field">
            <label htmlFor="pin">Clave de editor</label>
            <input id="pin" className="input" type="password" inputMode="numeric" autoComplete="off" autoFocus
              value={pin} onChange={e => setPin(e.target.value)} />
          </div>
          {error && <div className="alert error" role="alert"><TriangleAlert size={18} />{error}</div>}
          <button className="btn btn-primary btn-lg btn-block" disabled={busy || !pin.trim()}>
            {busy ? 'Comprobando…' : 'Entrar al modo editor'}
          </button>
        </div>
        <button type="button" className="btn btn-ghost" onClick={() => navigate('/uniformes')}>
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
  const [month, setMonth] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [toast, setToast] = useState('');
  const [who, setWho] = useState<Who>(() => (localStorage.getItem('uniform-who') as Who) || 'todos');
  const topRef = useRef<HTMLDivElement>(null);

  const load = () => {
    setFailed(false);
    const y = Number(today.slice(0, 4));
    Promise.all([y, y + 1].map(year => api.get<Uniform[]>('/uniforms', { params: { year } })))
      .then(res => setList(res.flatMap(r => r.data)))
      .catch(() => setFailed(true));
  };
  useEffect(() => {
    load();
    const t = setTimeout(() => setSlow(true), 3500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { localStorage.setItem('uniform-who', who); }, [who]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2500); return () => clearTimeout(t); }, [toast]);

  const nextDate = useMemo(() => {
    if (!list?.length) return null;
    return (list.find(u => u.date >= today) ?? list[list.length - 1]).date;
  }, [list, today]);

  const current = list?.find(u => u.date === (sel ?? nextDate)) ?? null;
  const idx = current && list ? list.indexOf(current) : -1;
  const prev = list && idx > 0 ? list[idx - 1] : null;
  const next = list && idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
  const isNext = current?.date === nextDate;

  const year = current ? parts(current.date).y : Number(today.slice(0, 4));
  const ofYear = useMemo(() => (list ?? []).filter(u => parts(u.date).y === year), [list, year]);
  const shownMonth = month ?? (current ? parts(current.date).m : 0);
  const monthItems = ofYear.filter(u => parts(u.date).m === shownMonth);

  const show = (date: string | null, scroll = false) => {
    setSel(date); setEditing(false);
    if (scroll) topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const exitEditor = () => { localStorage.removeItem(PIN_KEY); setPin(''); setEditing(false); };

  const shareText = current
    ? `👔 Uniforme del domingo ${longDate(current.date)}\n\n` +
      `*Hermanas:* ${current.women.join(', ')}\n*Hermanos:* ${current.men.join(', ')}` +
      (current.note ? `\n\n📌 ${current.note}` : '') +
      `\n\nVer todos: ${window.location.origin}/uniformes`
    : '';

  return (
    <div className="uni">
      <div className="uni-top" ref={topRef}>
        <div className="uni-top-in">
          <span className="eyebrow">Coro El Cerinal · Uniformes {year}</span>
          {current ? (
            <>
              <span className={`when${isNext ? ' next' : ''}`}>{relative(current.date, today)}</span>
              <h1>Domingo {longDate(current.date)}</h1>
            </>
          ) : <h1>Uniformes</h1>}
        </div>
      </div>
      <Weave />

      <main className="page narrow">
        {admin && (
          <div className="alert info editor-bar">
            <Pencil size={18} />
            <span className="grow">Modo editor: puedes cambiar cualquier domingo.</span>
            <button className="btn btn-sm btn-ghost" onClick={exitEditor}><LogOut size={16} />Salir</button>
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
            <div className="skel" style={{ height: 320 }} />
            {slow && <p className="loading-note">Cargando… la primera vez del día puede tardar hasta un minuto.</p>}
          </>
        )}

        {list && !current && (
          <div className="panel pad empty"><CalendarDays size={28} /><b>Todavía no hay uniformes cargados</b></div>
        )}

        {current && (
          <>
            <div className="seg light" role="tablist" aria-label="Mostrar uniforme de">
              {(['todos', 'hermanas', 'hermanos'] as Who[]).map(w => (
                <button key={w} role="tab" aria-selected={who === w} onClick={() => setWho(w)}>
                  {w === 'todos' ? 'Todos' : w === 'hermanas' ? 'Hermanas' : 'Hermanos'}
                </button>
              ))}
            </div>

            {current.note && !editing && <div className="alert warn unote">📌 {current.note}</div>}

            {editing ? (
              <Editor u={current} pin={pin}
                onCancel={() => setEditing(false)}
                onBadPin={() => { exitEditor(); setToast('La clave cambió. Vuelve a entrar al modo editor.'); }}
                onSaved={u => {
                  setList(l => l!.map(x => (x.date === u.date ? u : x)));
                  setEditing(false); setToast('Uniforme guardado');
                }} />
            ) : (
              <div className={`outfit${who === 'todos' ? ' both' : ''}`}>
                {who !== 'hermanos' && <Look title="Hermanas" items={current.women} kind="w" />}
                {who !== 'hermanas' && <Look title="Hermanos" items={current.men} kind="m" />}
              </div>
            )}

            {!editing && (
              <>
                <div className="stepper">
                  <button className="btn btn-secondary" onClick={() => prev && show(prev.date)} disabled={!prev} aria-label="Domingo anterior">
                    <ChevronLeft size={18} />{prev ? shortDate(prev.date) : ''}
                  </button>
                  {!isNext && (
                    <button className="btn btn-ghost" onClick={() => { show(null); setMonth(null); }}>
                      <Undo2 size={16} />Próximo
                    </button>
                  )}
                  <button className="btn btn-secondary" onClick={() => next && show(next.date)} disabled={!next} aria-label="Domingo siguiente">
                    {next ? shortDate(next.date) : ''}<ChevronRight size={18} />
                  </button>
                </div>
                <div className="row wrap">
                  <a className="btn btn-wa grow" href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noreferrer">
                    <WhatsAppIcon />Compartir por WhatsApp
                  </a>
                  {admin && (
                    <button className="btn btn-primary grow" onClick={() => setEditing(true)}>
                      <Pencil size={18} />Editar este domingo
                    </button>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {list && ofYear.length > 0 && (
          <section className="ucal">
            <div className="section-title"><h2 className="h2">Buscar otro domingo</h2></div>
            <div className="months" role="tablist" aria-label="Mes">
              {MONTHS_SHORT.map((m, i) => {
                const has = ofYear.some(u => parts(u.date).m === i);
                return (
                  <button key={m} role="tab" aria-selected={shownMonth === i} disabled={!has} onClick={() => setMonth(i)}>{m}</button>
                );
              })}
            </div>
            <div className="sundays">
              {monthItems.map(u => {
                const on = u.date === current?.date;
                return (
                  <button key={u.date} className={`sunday${on ? ' on' : ''}${u.date < today ? ' past' : ''}`}
                    onClick={() => show(u.date, true)} aria-current={on ? 'true' : undefined}>
                    <span className="sd"><b>{parts(u.date).d}</b><small>{MONTHS_SHORT[parts(u.date).m]}</small></span>
                    <span className="ss">
                      {who !== 'hermanos' && <span><em>Hermanas</em>{u.women.join(' · ')}</span>}
                      {who !== 'hermanas' && <span><em>Hermanos</em>{u.men.join(' · ')}</span>}
                    </span>
                    {u.date === nextDate && <span className="tag ok">Próximo</span>}
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </main>
      {toast && <Toast>{toast}</Toast>}
    </div>
  );
}
