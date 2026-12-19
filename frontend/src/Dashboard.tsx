import { useState, useEffect } from 'react';
import { format, startOfWeek, endOfWeek, parseISO, addWeeks } from 'date-fns';
import { es } from 'date-fns/locale';
import { RefreshCw, MonitorPlay, ChevronRight, TriangleAlert, History, Shirt } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from './api';
import { toLocalDateString, toGuatemalaTime } from './utils';
import { WhatsAppButton, usePreparedImage } from './share';
import {
  Header, LogoutButton, Loading, WeekNav, Thread, DirectorNav, Empty,
  EligibilitySummary, EligibilityList, RequirementsNote,
} from './ui';
import { SESSIONS, SESSION_ORDER, REHEARSAL_DAYS, VOICE_ORDER, VOICE_LABELS, VOICE_HEX, REQ, groupByVoice, evaluate } from './constants';
import type { SessionType, EligibilityItem } from './constants';

interface SessionSummary { type: string; sessionId: number | null; count: number; total: number }
interface WeekDay {
  date: string; dayOfWeek: number;
  am_prayer: number | null; pm_prayer: number | null; morning_prayer: number | null; rehearsal: number | null | 'N/A';
}
interface WeekData { days: WeekDay[]; total: number }
interface AuditEntry { date: string; type: string; presentCount: number; lastSavedBy: string | null; updatedAt: string | null }

interface Props { onLogout: () => void }

/** Densidad de índigo según % de asistencia: el tejido de la semana */
function loomColor(ratio: number) {
  const a = [0x6b, 0x76, 0xa8], b = [0x1f, 0x2a, 0x56];
  const t = Math.max(0, Math.min(1, ratio));
  const c = a.map((x, i) => Math.round(x + (b[i] - x) * t));
  return `rgb(${c.join(',')})`;
}

function LoomCell({ value, total }: { value: number | null | 'N/A'; total: number }) {
  if (value === 'N/A') return <td className="c na" aria-label="No aplica" />;
  if (value === null) return <td className="c pend" aria-label="Sin registro">·</td>;
  if (value === 0) return <td className="c zero">0</td>;
  return <td className="c done" style={{ background: loomColor(total ? value / total : 0) }}>{value}</td>;
}

export default function Dashboard({ onLogout }: Props) {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'elegibles' ? 'elegibles' : 'semana';
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [eligibility, setEligibility] = useState<EligibilityItem[]>([]);
  const [weekData, setWeekData] = useState<WeekData | null>(null);
  const [auditData, setAuditData] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [weekOffset, setWeekOffset] = useState(0);
  const navigate = useNavigate();

  const today = new Date();
  const todayStr = toLocalDateString(today);
  const fechaHoy = format(today, "EEEE d 'de' MMMM", { locale: es });
  const baseDate = addWeeks(today, weekOffset);
  const baseDateStr = toLocalDateString(baseDate);
  const weekStart = startOfWeek(baseDate, { weekStartsOn: 0 });
  const weekEnd = endOfWeek(baseDate, { weekStartsOn: 0 });
  const weekLabel = `${format(weekStart, 'd MMM', { locale: es })} – ${format(weekEnd, 'd MMM', { locale: es })}`;

  const loadData = async (dateStr: string) => {
    setError(false);
    try {
      const [dirRes, eligRes, weekRes, auditRes] = await Promise.all([
        api.get('/director/today'),
        api.get(`/eligibility/${dateStr}`),
        api.get(`/director/week?date=${dateStr}`),
        api.get(`/audit/week?date=${dateStr}`).catch(() => ({ data: [] })),
      ]);
      setSessions(dirRes.data.sessions);
      setEligibility(eligRes.data);
      setWeekData(weekRes.data);
      setAuditData(auditRes.data);
    } catch (e) {
      console.error(e);
      setError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { loadData(baseDateStr); }, [weekOffset]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleRefresh = () => { setRefreshing(true); loadData(baseDateStr); };
  const setTab = (t: 'semana' | 'elegibles') => setParams(t === 'semana' ? {} : { tab: t }, { replace: true });

  // ── Alertas de sesiones sin registrar hoy ─────────────────
  const hour = today.getHours();
  const dow = today.getDay();
  const pendingToday: string[] = [];
  const cnt = (t: string) => sessions.find(s => s.type === t)?.count;
  if (cnt('am_prayer') === 0 && hour >= 6) pendingToday.push('Oración 5am');
  if (cnt('morning_prayer') === 0 && hour >= 10) pendingToday.push('Oración 9am');
  if (cnt('pm_prayer') === 0 && hour >= 19) pendingToday.push('Oración 6pm');
  if (cnt('rehearsal') === 0 && REHEARSAL_DAYS.includes(dow) && hour >= 21) pendingToday.push('Ensayo');

  // ── Exportar elegibilidad como PNG (para compartir) ───────
  const buildImage = async (): Promise<Blob | null> => {
    {
      const byVoice = groupByVoice(eligibility, i => i.member.voice);
      const W = 800, rowH = 54, voiceH = 52, headH = 168, footH = 40, scale = 3;
      const voices = VOICE_ORDER.filter(v => byVoice[v].length);
      const H = headH + voices.length * voiceH + eligibility.length * rowH + footH;
      const canvas = document.createElement('canvas');
      canvas.width = W * scale; canvas.height = H * scale;
      const ctx = canvas.getContext('2d')!;
      ctx.scale(scale, scale);
      const font = (w: number, s: number) => `${w} ${s}px system-ui, -apple-system, "Segoe UI", sans-serif`;

      ctx.fillStyle = '#f4f5f9'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#1f2a56'; ctx.fillRect(0, 0, W, 118);
      ['#b8336a', '#12808a', '#d99a0b', '#5b4bb7'].forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect((W / 4) * i, 118, W / 4, 8); });
      ctx.fillStyle = '#fff'; ctx.font = font(800, 32); ctx.fillText(`Semana ${weekLabel}`, 32, 54);
      ctx.fillStyle = '#b9c0e3'; ctx.font = font(500, 18);
      ctx.fillText(`Generado ${format(new Date(), "d MMM yyyy, HH:mm", { locale: es })}`, 32, 88);
      const yes = eligibility.filter(e => e.isEligible).length;
      ctx.fillStyle = '#1e7f4f'; ctx.font = font(700, 21); ctx.fillText(`✅ ${yes}`, 32, 152);
      ctx.fillStyle = '#b8322a'; ctx.fillText(`❌ ${eligibility.length - yes}`, 130, 152);

      let y = headH;
      for (const v of voices) {
        const list = byVoice[v];
        ctx.fillStyle = VOICE_HEX[v].v; ctx.beginPath(); ctx.arc(38, y + 30, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = VOICE_HEX[v].ink; ctx.font = font(800, 19);
        ctx.fillText(`${VOICE_LABELS[v]} · ✅ ${list.filter(i => i.isEligible).length} · ❌ ${list.filter(i => !i.isEligible).length}`, 54, y + 37);
        y += voiceH;
        for (const it of list) {
          const r = evaluate(it);
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(24, y + 3, W - 48, rowH - 6, 8); ctx.fill();
          ctx.fillStyle = '#151a33'; ctx.font = font(600, 19); ctx.fillText(it.member.name, 40, y + 34);
          const pills = [
            { t: `5am ${it.counts.am}`, ok: r.am.met, perm: r.am.perm && it.counts.am < REQ.am },
            { t: `9am ${it.counts.morning}` },
            { t: `6pm ${it.counts.pm}` },
            { t: `Ensayo ${it.counts.rehearsal}`, ok: r.rehearsal.met, perm: r.rehearsal.perm && it.counts.rehearsal < REQ.rehearsal },
          ];
          let px = 270;
          for (const p of pills) {
            const neutral = p.ok === undefined;
            ctx.fillStyle = neutral ? '#eceef5' : p.perm ? '#e8eaf8' : p.ok ? '#e5f4ec' : '#fbe9e7';
            ctx.beginPath(); ctx.roundRect(px, y + 12, 100, 28, 14); ctx.fill();
            ctx.fillStyle = neutral ? '#151a33' : p.perm ? '#3949ab' : p.ok ? '#1e7f4f' : '#b8322a';
            ctx.font = font(700, 15); ctx.textAlign = 'center';
            ctx.fillText(p.t, px + 50, y + 32); ctx.textAlign = 'left';
            px += 108;
          }
          ctx.font = font(400, 26);
          ctx.fillText(it.isEligible ? '✅' : '❌', W - 70, y + 36);
          y += rowH;
        }
      }
      return new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    }
  };
  const yesCount = eligibility.filter(e => e.isEligible).length;
  const { blob, preparing } = usePreparedImage(buildImage, `${weekStart.getTime()}|${eligibility.length}|${yesCount}`, tab === 'elegibles' && eligibility.length > 0);
  const shareText = `💬 Semana ${weekLabel} · ✅ ${yesCount} suben · ❌ ${eligibility.length - yesCount} no suben`;

  const header = (
    <Header
      title="Coro · Director"
      subtitle={fechaHoy}
      actions={<>
        <button className="icon-btn" onClick={() => navigate('/uniformes')} aria-label="Uniformes" title="Uniformes">
          <Shirt size={20} />
        </button>
        <button className="icon-btn" onClick={handleRefresh} aria-label="Actualizar" title="Actualizar">
          <RefreshCw size={20} className={refreshing ? 'spin' : ''} />
        </button>
        <LogoutButton onLogout={onLogout} />
      </>}
    >
      <div className="seg" role="tablist">
        <button role="tab" aria-selected={tab === 'semana'} onClick={() => setTab('semana')}>Semana</button>
        <button role="tab" aria-selected={tab === 'elegibles'} onClick={() => setTab('elegibles')}>Quién sube</button>
      </div>
      <div style={{ marginTop: 8 }}>
        <WeekNav label={weekLabel} sub={weekOffset === 0 ? 'Semana actual' : undefined}
          onPrev={() => setWeekOffset(o => o - 1)} onNext={() => setWeekOffset(o => o + 1)} canNext={weekOffset < 0} />
      </div>
    </Header>
  );

  if (loading) return <><Loading header={header} /><DirectorNav active={tab} /></>;

  const saved = auditData.filter(e => !!e.lastSavedBy);

  return (
    <>
      {header}
      <div className="page with-nav">
        {error && (
          <div className="alert error"><TriangleAlert size={18} />No se pudieron cargar los datos. Toca actualizar para reintentar.</div>
        )}

        {tab === 'semana' && (
          <>
            {weekOffset === 0 && pendingToday.length > 0 && (
              <div className="alert warn"><TriangleAlert size={18} />Sin registrar hoy: {pendingToday.join(', ')}</div>
            )}

            <div className="split">
            {weekOffset === 0 && (
              <div className="stack">
                <div className="section-title"><h2 className="h2">Hoy</h2><span>Toca para pasar lista</span></div>
                <div className="list">
                  {SESSION_ORDER.map(type => {
                    const s = sessions.find(x => x.type === type);
                    if (!s) return null;
                    if (type === 'rehearsal' && !REHEARSAL_DAYS.includes(dow) && s.count === 0) return null;
                    const meta = SESSIONS[type];
                    const Icon = meta.icon;
                    return (
                      <button key={type} className="sess" onClick={() => navigate(`/session/${type}`)}>
                        <span className={`ico${s.count > 0 ? ' done' : ''}`}><Icon size={22} /></span>
                        <span className="tx">
                          <b>{meta.label}</b>
                          <span>{s.count > 0 ? `${Math.round((s.count / s.total) * 100)}% del coro` : 'Sin registro'}</span>
                          {s.count > 0 && <Thread pct={(s.count / s.total) * 100} />}
                        </span>
                        <span className="n"><b>{s.count}</b><span> / {s.total}</span></span>
                        <ChevronRight size={18} className="muted" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {weekData && (
              <div className="stack">
                <div className="section-title"><h2 className="h2">La semana</h2><span>Presentes por sesión</span></div>
                <section className="panel" style={{ padding: '10px 8px 14px' }}>
                  <table className="loom">
                    <thead>
                      <tr>
                        <th />
                        {SESSION_ORDER.map(t => {
                          const Icon = SESSIONS[t].icon;
                          return <th key={t} scope="col"><Icon size={16} />{SESSIONS[t].short}</th>;
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {weekData.days.map(day => (
                        <tr key={day.date} className={day.date === todayStr ? 'today' : ''}>
                          <td className="dl">{format(parseISO(day.date), 'EEE', { locale: es }).replace('.', '')} <b>{format(parseISO(day.date), 'd')}</b></td>
                          <LoomCell value={day.am_prayer} total={weekData.total} />
                          <LoomCell value={day.morning_prayer} total={weekData.total} />
                          <LoomCell value={day.pm_prayer} total={weekData.total} />
                          <LoomCell value={day.rehearsal} total={weekData.total} />
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="legend" style={{ padding: '0 6px' }}>
                    <span><i style={{ background: loomColor(1) }} />Más asistencia</span>
                    <span><i style={{ background: loomColor(0.2) }} />Menos</span>
                    <span><i style={{ boxShadow: 'inset 0 0 0 1.5px var(--line)' }} />Sin registro</span>
                    <span><i style={{ background: 'repeating-linear-gradient(135deg, var(--surface-2) 0 3px, transparent 3px 6px)' }} />No hay ensayo</span>
                  </div>
                </section>
              </div>
            )}
            </div>

            <div className="section-title"><h2 className="h2">Quién registró</h2><span>{saved.length} sesiones</span></div>
            {saved.length === 0 ? (
              <div className="panel"><Empty icon={<History size={28} />} title="Sin registros esta semana" /></div>
            ) : (
              <div className="list">
                {saved.map((e, idx) => {
                  const meta = SESSIONS[e.type as SessionType];
                  const Icon = meta?.icon ?? History;
                  const d = parseISO(String(e.date).slice(0, 10));
                  return (
                    <div key={idx} className="sess" style={{ cursor: 'default' }}>
                      <span className="ico"><Icon size={20} /></span>
                      <span className="tx">
                        <b>{meta?.label ?? e.type} · <span className="muted" style={{ fontWeight: 500, textTransform: 'capitalize' }}>{format(d, 'EEE d MMM', { locale: es })}</span></b>
                        <span>Por <b style={{ display: 'inline', color: 'var(--indigo)' }}>{e.lastSavedBy}</b>{e.updatedAt ? ` a las ${toGuatemalaTime(e.updatedAt)}` : ''}</span>
                      </span>
                      <span className="n"><b>{e.presentCount}</b></span>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {tab === 'elegibles' && (
          <>
            <EligibilitySummary data={eligibility} />
            <div className="row wrap">
              <WhatsAppButton className="grow" blob={blob} preparing={preparing} filename={`coro-elegibles-${format(weekStart, 'yyyy-MM-dd')}.png`} text={shareText} />
              <button className="btn btn-secondary grow" onClick={() => navigate('/presentacion')}>
                <MonitorPlay size={18} />Presentar
              </button>
            </div>
            <RequirementsNote />
            <EligibilityList data={eligibility} />
          </>
        )}
      </div>
      <DirectorNav active={tab} />
    </>
  );
}
