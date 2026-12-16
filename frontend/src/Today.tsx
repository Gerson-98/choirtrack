import { useState, useEffect, useRef } from 'react';
import { format, addDays, subDays, startOfDay } from 'date-fns';
import { es } from 'date-fns/locale';
import { Check, ChevronDown, ChevronLeft, ChevronRight, CalendarDays, Hand, Star, CircleCheck, TriangleAlert, House, Pencil } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from './api';
import { toLocalDateString, toGuatemalaTime } from './utils';
import { Header, LogoutButton, Loading, Thread, Toast, DirectorNav } from './ui';
import { SESSIONS, VOICE_ORDER, VOICE_LABELS, groupByVoice, evaluate, tokenField, isDirector } from './constants';
import type { SessionType, EligibilityItem } from './constants';

interface Member {
  id: number;
  name: string;
  gender: string;
  voice: string;
}

interface EligSummary {
  eligible: string[];
  atRisk: string[];
}

interface Props {
  role: string;
  onLogout: () => void;
  onBack?: () => void;
}

function getWeekDays(referenceDate: Date): Date[] {
  const sunday = subDays(referenceDate, referenceDate.getDay());
  return Array.from({ length: 7 }, (_, i) => addDays(sunday, i));
}

function getAllowedDays(role: string, weekDays: Date[]): Date[] {
  if (role === 'rehearsal') return weekDays.filter(d => [1, 3, 6].includes(d.getDay()));
  return weekDays;
}

type Screen = 'list' | 'confirm' | 'success';

export default function Today({ role, onLogout, onBack }: Props) {
  const [members, setMembers] = useState<Member[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [initial, setInitial] = useState<Set<number>>(new Set());
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);
  const [screen, setScreen] = useState<Screen>('list');
  const [closedVoices, setClosedVoices] = useState<Set<string>>(new Set());
  const [selectedDate, setSelectedDate] = useState<Date>(startOfDay(new Date()));
  const [isEditing, setIsEditing] = useState(false);
  const [lastSavedBy, setLastSavedBy] = useState<string | null>(null);
  const [sessionUpdatedAt, setSessionUpdatedAt] = useState<string | null>(null);
  const [eligibilitySummary, setEligibilitySummary] = useState<EligSummary | null>(null);
  const dateInput = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const director = isDirector();
  const todayDate = startOfDay(new Date());
  const weekDays = getWeekDays(selectedDate);
  const allowedDays = getAllowedDays(role, weekDays);

  // ── Navegación de semanas ──────────────────────────────────
  const selectedDOW = selectedDate.getDay();
  const selectedWeekSunday = subDays(selectedDate, selectedDOW);
  const todayWeekSunday = subDays(todayDate, todayDate.getDay());
  const canGoNextWeek = selectedWeekSunday.getTime() < todayWeekSunday.getTime();

  const goPrevWeek = () => {
    const prevSunday = addDays(selectedWeekSunday, -7);
    const prevAllowed = getAllowedDays(role, getWeekDays(addDays(prevSunday, 3)));
    if (prevAllowed.length > 0) {
      const sameDOW = prevAllowed.find(d => d.getDay() === selectedDOW);
      setSelectedDate(sameDOW ?? prevAllowed[prevAllowed.length - 1]);
    }
  };

  const goNextWeek = () => {
    if (!canGoNextWeek) return;
    const nextSunday = addDays(selectedWeekSunday, 7);
    const nextAllowed = getAllowedDays(role, getWeekDays(addDays(nextSunday, 3)))
      .filter(d => d.getTime() <= todayDate.getTime());
    if (nextAllowed.length > 0) {
      const sameDOW = nextAllowed.find(d => d.getDay() === selectedDOW);
      setSelectedDate(sameDOW ?? nextAllowed[nextAllowed.length - 1]);
    }
  };

  // Selector de fecha directo — se ajusta al día permitido más cercano
  const handleDateInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.value) return;
    const [y, m, d] = e.target.value.split('-').map(Number);
    const picked = startOfDay(new Date(y, m - 1, d));
    if (picked.getTime() > todayDate.getTime()) return;
    const pickedAllowed = getAllowedDays(role, getWeekDays(picked)).filter(da => da.getTime() <= todayDate.getTime());
    if (pickedAllowed.length === 0) { setSelectedDate(picked); return; }
    const exact = pickedAllowed.find(da => da.getTime() === picked.getTime());
    if (exact) { setSelectedDate(exact); return; }
    let closest = pickedAllowed[0];
    let minDiff = Math.abs(closest.getTime() - picked.getTime());
    for (const da of pickedAllowed) {
      const diff = Math.abs(da.getTime() - picked.getTime());
      if (diff < minDiff) { minDiff = diff; closest = da; }
    }
    setSelectedDate(closest);
  };

  const openPicker = () => {
    const el = dateInput.current;
    if (!el) return;
    try { el.showPicker(); } catch { el.focus(); el.click(); }
  };

  useEffect(() => { loadData(selectedDate); }, [selectedDate]); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadData(date: Date) {
    setLoading(true);
    setLoadError(false);
    setScreen('list');
    setIsEditing(false);
    setSavedFlash(false);
    setLastSavedBy(null);
    setSessionUpdatedAt(null);
    setEligibilitySummary(null);
    try {
      const dateStr = toLocalDateString(date);
      const [membersRes, sessionRes] = await Promise.all([
        api.get('/members'),
        api.get(`/sessions/date/${dateStr}?type=${role}`),
      ]);
      setMembers(membersRes.data);
      setSessionId(sessionRes.data.id);
      const presentIds = new Set<number>(
        sessionRes.data.attendances.filter((a: any) => a.isPresent).map((a: any) => a.memberId as number),
      );
      setSelected(presentIds);
      setInitial(new Set(presentIds));
      if (sessionRes.data.lastSavedBy) {
        setIsEditing(true);
        setLastSavedBy(sessionRes.data.lastSavedBy);
      }
      if (sessionRes.data.updatedAt) setSessionUpdatedAt(sessionRes.data.updatedAt);
    } catch (e) {
      console.error(e);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }

  const toggleMember = (id: number) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const setVoiceAll = (list: Member[], on: boolean) => {
    setSelected(prev => {
      const next = new Set(prev);
      for (const m of list) { if (on) next.add(m.id); else next.delete(m.id); }
      return next;
    });
  };

  const toggleVoice = (voice: string) => {
    setClosedVoices(prev => {
      const next = new Set(prev);
      if (next.has(voice)) next.delete(voice); else next.add(voice);
      return next;
    });
  };

  const dirty = selected.size !== initial.size || [...selected].some(id => !initial.has(id));

  const handleSave = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      await api.post('/attendance/save', {
        sessionId: sessionId ?? undefined,
        date: toLocalDateString(selectedDate),
        role,
        presentMemberIds: Array.from(selected),
      });
      setLastSavedBy(tokenField<string>('username') ?? '');
      setSessionUpdatedAt(new Date().toISOString());
      setInitial(new Set(selected));
      const wasEditing = isEditing;
      setIsEditing(true);

      // Resumen de elegibilidad después de guardar
      try {
        const eligRes = await api.get(`/eligibility/${toLocalDateString(selectedDate)}`);
        const eligData = eligRes.data as EligibilityItem[];
        const eligible = eligData.filter(d => d.isEligible).map(d => d.member.name);
        const atRisk = eligData.filter(d => evaluate(d).oneAway).map(d => d.member.name);
        if (eligible.length > 0 || atRisk.length > 0) setEligibilitySummary({ eligible, atRisk });
      } catch {
        // No fallar el guardado si falla la elegibilidad
      }

      if (wasEditing) {
        setSavedFlash(true);
        setTimeout(() => { setSavedFlash(false); setScreen('success'); }, 1200);
      } else {
        setScreen('success');
      }
    } catch (e: any) {
      console.error(e);
      setSaveError(e?.response?.data?.message ?? 'No se pudo guardar. Revisa tu conexión e intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const byVoice = groupByVoice(members, m => m.voice);
  const meta = SESSIONS[role as SessionType];
  const roleName = meta?.label ?? role;
  const fechaDisplay = format(selectedDate, "EEEE d 'de' MMM", { locale: es });
  const presentCount = selected.size;
  const weekLabel = `${format(weekDays[0], 'd MMM', { locale: es })} – ${format(weekDays[6], 'd MMM', { locale: es })}`;

  const headerActions = (
    <>
      <button className="icon-btn" onClick={() => navigate('/permissions')} aria-label="Permisos de ausencia" title="Permisos de ausencia">
        <Hand size={20} />
      </button>
      {!director && <LogoutButton onLogout={onLogout} />}
    </>
  );

  if (loading) {
    return <Loading header={<Header title={roleName} subtitle={fechaDisplay} onBack={onBack} />} />;
  }

  if (loadError) {
    return (
      <>
        <Header title={roleName} subtitle={fechaDisplay} onBack={onBack} actions={headerActions} />
        <div className="page">
          <div className="alert error"><TriangleAlert size={18} />No se pudo cargar la lista. Revisa tu conexión.</div>
          <button className="btn btn-primary btn-block" onClick={() => loadData(selectedDate)}>Reintentar</button>
        </div>
      </>
    );
  }

  // ── CONFIRMACIÓN ──────────────────────────────────────────
  if (screen === 'confirm') {
    const present = groupByVoice(members.filter(m => selected.has(m.id)), m => m.voice);
    return (
      <>
        <Header title="Confirmar asistencia" subtitle={`${roleName} · ${fechaDisplay}`} onBack={() => setScreen('list')} />
        <div className="page with-bar">
          <div className="stats">
            <div className="stat ok"><b>{presentCount}</b><span>Presentes</span></div>
            <div className="stat"><b className="muted">{members.length - presentCount}</b><span>Quedan ausentes</span></div>
          </div>
          {presentCount === 0 && (
            <div className="alert warn"><TriangleAlert size={18} />No marcaste a nadie: todos quedarán como ausentes.</div>
          )}
          {VOICE_ORDER.map(v => present[v].length > 0 && (
            <section key={v} className={`list v-${v}`}>
              <div className="group-label"><span className="vdot" />{VOICE_LABELS[v]} <span>· {present[v].length}</span></div>
              <div className="names">
                {present[v].map(m => <span key={m.id} className="name-chip">{m.name}</span>)}
              </div>
            </section>
          ))}
        </div>
        {saveError && <Toast kind="error"><TriangleAlert size={18} />{saveError}</Toast>}
        <div className="bar">
          <button className="btn btn-secondary btn-lg" onClick={() => setScreen('list')}>Corregir</button>
          <button className="btn btn-primary btn-lg grow" style={{ flex: 1 }} onClick={handleSave} disabled={saving}>
            <Check size={20} />{saving ? 'Guardando…' : 'Sí, guardar'}
          </button>
        </div>
      </>
    );
  }

  // ── ÉXITO ─────────────────────────────────────────────────
  if (screen === 'success') {
    return (
      <>
        <Header title={roleName} subtitle={fechaDisplay} onBack={onBack} actions={headerActions} />
        <div className={`page${director ? ' with-nav' : ''}`}>
          <div className="done-hero">
            <div className="done-mark"><Check size={40} strokeWidth={3} /></div>
            <h2>Asistencia guardada</h2>
            <p className="muted"><b className="num">{presentCount}</b> presente{presentCount !== 1 ? 's' : ''} de {members.length}. Puedes volver a este día para corregir.</p>
          </div>

          {eligibilitySummary && (
            <section className="panel pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {eligibilitySummary.eligible.length > 0 && (
                <div>
                  <p className="small" style={{ marginBottom: 6 }}><span className="tag ok">{eligibilitySummary.eligible.length}</span> <b>ya suben el domingo</b></p>
                  <p className="small muted">{eligibilitySummary.eligible.join(', ')}</p>
                </div>
              )}
              {eligibilitySummary.atRisk.length > 0 && (
                <div>
                  <p className="small" style={{ marginBottom: 6 }}><span className="tag warn">{eligibilitySummary.atRisk.length}</span> <b>les falta 1 asistencia</b></p>
                  <p className="small muted">{eligibilitySummary.atRisk.join(', ')}</p>
                </div>
              )}
            </section>
          )}

          <div className="row">
            <button className="btn btn-primary btn-lg grow" onClick={() => { setScreen('list'); setEligibilitySummary(null); }}>
              <Pencil size={18} />Editar lista
            </button>
            <button className="btn btn-secondary btn-lg" onClick={() => navigate('/')} aria-label="Ir al inicio"><House size={20} /></button>
          </div>
          <button className="btn btn-ghost" onClick={() => navigate('/eligibility')}><Star size={18} />Ver quién sube esta semana</button>
        </div>
        {director && <DirectorNav active="semana" />}
      </>
    );
  }

  // ── LISTA ─────────────────────────────────────────────────
  return (
    <>
      <Header
        title={roleName}
        subtitle={fechaDisplay}
        onBack={onBack}
        actions={headerActions}
        aside={<div className="hdr-count num"><b>{presentCount}</b><span> / {members.length}</span></div>}
      >
        <div className="weeknav">
          <button className="icon-btn" onClick={goPrevWeek} aria-label="Semana anterior"><ChevronLeft size={22} /></button>
          <div className="label">{weekLabel}</div>
          <button className="icon-btn" onClick={openPicker} aria-label="Elegir fecha" title="Elegir fecha"><CalendarDays size={20} /></button>
          <button className="icon-btn" onClick={goNextWeek} disabled={!canGoNextWeek} aria-label="Semana siguiente"><ChevronRight size={22} /></button>
          <input ref={dateInput} type="date" className="sr-only" tabIndex={-1} aria-hidden="true"
            value={toLocalDateString(selectedDate)} max={toLocalDateString(todayDate)} onChange={handleDateInput} />
        </div>
        <div className="days">
          {allowedDays.map(d => {
            const isFuture = d.getTime() > todayDate.getTime();
            const cls = ['day', d.getTime() === selectedDate.getTime() && 'on', d.getTime() === todayDate.getTime() && 'today'].filter(Boolean).join(' ');
            return (
              <button key={d.toISOString()} className={cls} disabled={isFuture} onClick={() => setSelectedDate(d)}
                aria-pressed={d.getTime() === selectedDate.getTime()}>
                {format(d, 'EEE', { locale: es }).replace('.', '')}
                <b>{format(d, 'd')}</b>
              </button>
            );
          })}
        </div>
      </Header>

      <div className={`page with-bar${director ? ' with-nav' : ''}`}>
        {lastSavedBy && sessionUpdatedAt && (
          <div className="saved-by"><CircleCheck size={18} />Registrada por <b>{lastSavedBy}</b> a las {toGuatemalaTime(sessionUpdatedAt)}</div>
        )}

        <div className="voices">
        {VOICE_ORDER.map(v => {
          const list = byVoice[v];
          if (!list.length) return null;
          const open = !closedVoices.has(v);
          const present = list.filter(m => selected.has(m.id)).length;
          const allOn = present === list.length;
          return (
            <section key={v} className={`voice v-${v}`}>
              <button className="voice-head" aria-expanded={open} onClick={() => toggleVoice(v)}>
                <ChevronDown className="chev" size={18} />
                <span className="name">{VOICE_LABELS[v]}</span>
                <span className="cnt"><b>{present}</b> / {list.length}</span>
              </button>
              <Thread pct={(present / list.length) * 100} />
              {open && (
                <>
                  <div className="voice-tools">
                    <button className="btn btn-ghost btn-sm" onClick={() => setVoiceAll(list, !allOn)}>
                      {allOn ? 'Quitar a todos' : 'Marcar a todos'}
                    </button>
                  </div>
                  {list.map(m => (
                    <button key={m.id} className="member" aria-pressed={selected.has(m.id)} onClick={() => toggleMember(m.id)}>
                      {m.name}
                      <span className="mk"><Check size={16} strokeWidth={3} /></span>
                    </button>
                  ))}
                </>
              )}
            </section>
          );
        })}
        </div>
      </div>

      {savedFlash && <Toast kind="ok"><CircleCheck size={18} />Cambios guardados</Toast>}
      {saveError && <Toast kind="error"><TriangleAlert size={18} />{saveError}</Toast>}

      <div className={`bar${director ? ' with-nav-bar' : ''}`}>
        {isEditing ? (
          <button className="btn btn-primary btn-lg" style={{ flex: 1 }} onClick={handleSave} disabled={saving || savedFlash || !dirty}>
            {saving ? 'Guardando…' : dirty ? 'Guardar cambios' : 'Sin cambios'}
            {dirty && !saving && <span className="count-chip">{presentCount}</span>}
          </button>
        ) : (
          <button className="btn btn-primary btn-lg" style={{ flex: 1 }} onClick={() => setScreen('confirm')}>
            Guardar asistencia <span className="count-chip">{presentCount}</span>
          </button>
        )}
        <button className="btn btn-secondary btn-lg" onClick={() => navigate('/eligibility')} aria-label="Ver elegibles" title="Ver elegibles">
          <Star size={20} />
        </button>
      </div>
      {director && <DirectorNav active="semana" />}
    </>
  );
}
