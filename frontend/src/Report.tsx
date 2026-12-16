import { useState, useEffect, useRef } from 'react';
import { format, startOfWeek, endOfWeek, addWeeks, subWeeks } from 'date-fns';
import { es } from 'date-fns/locale';
import { Search, TriangleAlert, Hand } from 'lucide-react';
import html2canvas from 'html2canvas';
import api from './api';
import { toLocalDateString } from './utils';
import { Header, LogoutButton, WeekNav, DirectorNav, Weave, Empty } from './ui';
import { WhatsAppButton, usePreparedImage } from './share';
import { VOICE_ORDER, VOICE_LABELS, groupByVoice, evaluate } from './constants';
import type { EligibilityItem } from './constants';

interface ReportData {
  weekStart: string;
  weekEnd: string;
  sessionCounts: { am_prayer: number; pm_prayer: number; morning_prayer: number; rehearsal: number };
  members: EligibilityItem[];
}
interface Props { onLogout: () => void }

function Cell({ value, met, perm }: { value: number; met: boolean; perm: boolean }) {
  const cls = perm ? 'perm' : met ? 'ok' : 'miss';
  return <td><span className={`rc ${cls}`}>{perm ? <Hand size={13} aria-label="Permiso" /> : value}</span></td>;
}

export default function Report({ onLogout }: Props) {
  const tableRef = useRef<HTMLDivElement>(null);
  const [weekRef, setWeekRef] = useState<Date>(new Date());
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [filterName, setFilterName] = useState('');
  const [filterVoice, setFilterVoice] = useState('');

  const weekStart = startOfWeek(weekRef, { weekStartsOn: 0 });
  const weekEnd = endOfWeek(weekRef, { weekStartsOn: 0 });
  const weekLabel = `${format(weekStart, 'd MMM', { locale: es })} – ${format(weekEnd, 'd MMM yyyy', { locale: es })}`;
  const dateStr = toLocalDateString(weekRef);
  const isCurrentWeek = weekStart.getTime() === startOfWeek(new Date(), { weekStartsOn: 0 }).getTime();

  useEffect(() => {
    setLoading(true);
    api.get(`/report/week?date=${dateStr}`)
      .then(res => setData(res.data))
      .catch(e => { console.error(e); setData(null); })
      .finally(() => setLoading(false));
  }, [dateStr]);

  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const filtered = (data?.members ?? []).filter(m =>
    (!filterName || norm(m.member.name).includes(norm(filterName))) &&
    (!filterVoice || m.member.voice === filterVoice));
  const groups = groupByVoice(filtered, m => m.member.voice);
  const totalEligible = filtered.filter(m => m.isEligible).length;
  const sc = data?.sessionCounts ?? { am_prayer: 0, pm_prayer: 0, morning_prayer: 0, rehearsal: 0 };

  const buildImage = async (): Promise<Blob | null> => {
    if (!tableRef.current) return null;
    const canvas = await html2canvas(tableRef.current, { backgroundColor: '#ffffff', scale: 2.5, useCORS: true, logging: false });
    return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  };
  const { blob, preparing } = usePreparedImage(buildImage, `${data?.weekStart}|${filterName}|${filterVoice}|${filtered.length}`, !loading && !!data && filtered.length > 0);
  const shareText = `💬 Reporte semanal del coro · ${weekLabel} · ${totalEligible} de ${filtered.length} suben`;

  return (
    <>
      <Header title="Reporte semanal" subtitle="Asistencia por miembro" actions={<LogoutButton onLogout={onLogout} />}>
        <WeekNav label={weekLabel} sub={isCurrentWeek ? 'Semana actual' : undefined}
          onPrev={() => setWeekRef(w => subWeeks(w, 1))}
          onNext={() => { if (!isCurrentWeek) setWeekRef(w => addWeeks(w, 1)); }} canNext={!isCurrentWeek} />
      </Header>

      <div className="page narrow with-nav">
        <div className="search">
          <Search size={18} />
          <input className="input" type="search" placeholder="Buscar por nombre" value={filterName} onChange={e => setFilterName(e.target.value)} aria-label="Buscar por nombre" />
        </div>
        <div className="chips" role="group" aria-label="Filtrar por voz">
          <button className="chip" aria-pressed={filterVoice === ''} onClick={() => setFilterVoice('')}>Todas</button>
          {VOICE_ORDER.map(v => (
            <button key={v} className="chip" aria-pressed={filterVoice === v} onClick={() => setFilterVoice(filterVoice === v ? '' : v)}>{VOICE_LABELS[v]}</button>
          ))}
        </div>

        <WhatsAppButton className="btn-block" blob={blob} preparing={preparing} filename={`coro-reporte-${data?.weekStart ?? 'semana'}.png`} text={shareText} />

        {loading ? (
          <div className="skel" style={{ height: 420 }} />
        ) : !data ? (
          <div className="alert error"><TriangleAlert size={18} />No se pudo cargar el reporte.</div>
        ) : (
          <div className="panel" style={{ overflow: 'hidden' }}>
            <div ref={tableRef} className="rep">
              <div className="rep-head">
                <b>Coro · Reporte semanal</b>
                <span>{weekLabel} · generado el {format(new Date(), "d MMM yyyy, HH:mm", { locale: es })}</span>
                <div className="rep-sessions">
                  {[['5am', sc.am_prayer], ['9am', sc.morning_prayer], ['6pm', sc.pm_prayer], ['Ensayos', sc.rehearsal]].map(([l, c]) => (
                    <span key={l as string} className="tag pending">{l}: {c} {c === 1 ? 'sesión' : 'sesiones'}</span>
                  ))}
                  <span className="tag ok">{totalEligible} de {filtered.length} suben</span>
                </div>
              </div>
              <Weave />
              {filtered.length === 0 ? (
                <Empty title="Nadie coincide con esos filtros" />
              ) : (
                <table className="rep-table">
                  <thead>
                    <tr><th scope="col">Miembro</th><th>5am</th><th>9am</th><th>6pm</th><th>Ens.</th><th><span className="sr-only">Estado</span></th></tr>
                  </thead>
                  {VOICE_ORDER.map(v => groups[v].length > 0 && (
                    <tbody key={v} className={`v-${v}`}>
                      <tr className="rep-voice"><th colSpan={6} scope="rowgroup">
                        <span className="vdot" />{VOICE_LABELS[v]} <span>· {groups[v].filter(m => m.isEligible).length} de {groups[v].length} suben</span>
                      </th></tr>
                      {groups[v].map(item => {
                        const r = evaluate(item);
                        const p = item.permissions;
                        return (
                          <tr key={item.member.id}>
                            <td className="nm">{item.member.name}</td>
                            <Cell value={item.counts.am} met={r.am.met} perm={!!p?.am_prayer} />
                            <Cell value={item.counts.morning} met={r.total.met} perm={!!p?.morning_prayer} />
                            <Cell value={item.counts.pm} met={r.total.met} perm={!!p?.pm_prayer} />
                            <Cell value={item.counts.rehearsal} met={r.rehearsal.met} perm={!!p?.rehearsal} />
                            <td className="st" role="img" aria-label={item.isEligible ? 'Sube' : 'No sube'}>{item.isEligible ? '✅' : '❌'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  ))}
                </table>
              )}
              <div className="rep-foot">
                <span><i className="rc ok" />Cumple</span>
                <span><i className="rc miss" />Falta</span>
                <span><i className="rc perm" />Permiso</span>
              </div>
            </div>
          </div>
        )}
      </div>
      <DirectorNav active="reporte" />
    </>
  );
}
