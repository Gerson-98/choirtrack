import { useState, useEffect } from 'react';
import { format, startOfWeek, endOfWeek, addWeeks, subWeeks } from 'date-fns';
import { es } from 'date-fns/locale';
import { Trash2, Plus, Hand, TriangleAlert, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from './api';
import { toLocalDateString } from './utils';
import { Header, LogoutButton, WeekNav, DirectorNav, Empty } from './ui';
import { SESSIONS, SESSION_ORDER, VOICE_ORDER, VOICE_LABELS, normVoice, isDirector } from './constants';
import type { SessionType } from './constants';

interface Member { id: number; name: string; voice: string }
interface Permission {
  id: number; memberId: number; member: { id: number; name: string; voice: string };
  sessionType: string; weekStart: string; reason: string | null; grantedBy: string; createdAt: string;
}
interface Props { onLogout: () => void }

export default function Permissions({ onLogout }: Props) {
  const navigate = useNavigate();
  const director = isDirector();

  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [weekRef, setWeekRef] = useState<Date>(new Date());

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<{ memberId: number; sessionType: SessionType; reason: string }>({ memberId: 0, sessionType: 'rehearsal', reason: '' });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const weekStart = startOfWeek(weekRef, { weekStartsOn: 0 });
  const weekEnd = endOfWeek(weekRef, { weekStartsOn: 0 });
  const weekStartStr = toLocalDateString(weekStart);
  const weekLabel = `${format(weekStart, 'd MMM', { locale: es })} – ${format(weekEnd, 'd MMM yyyy', { locale: es })}`;
  const isCurrentOrFuture = weekStart.getTime() >= startOfWeek(new Date(), { weekStartsOn: 0 }).getTime();

  async function loadData() {
    setLoading(true);
    setLoadError(false);
    try {
      const [permsRes, membersRes] = await Promise.all([
        api.get(`/permissions?weekStart=${weekStartStr}`),
        api.get('/members'),
      ]);
      setPermissions(permsRes.data);
      setMembers(membersRes.data);
    } catch (e) {
      console.error(e);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadData(); }, [weekStartStr]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.memberId) { setFormError('Elige a quién le das el permiso.'); return; }
    setSubmitting(true);
    setFormError(null);
    try {
      await api.post('/permissions', {
        memberId: form.memberId,
        sessionType: form.sessionType,
        weekStart: weekStartStr,
        reason: form.reason.trim() || undefined,
      });
      setShowForm(false);
      setForm({ memberId: 0, sessionType: 'rehearsal', reason: '' });
      await loadData();
    } catch (e: any) {
      setFormError(e?.response?.data?.message ?? 'No se pudo guardar el permiso.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    try {
      await api.delete(`/permissions/${id}`);
      setPermissions(prev => prev.filter(p => p.id !== id));
      setConfirmId(null);
    } catch (e) {
      console.error(e);
    } finally {
      setDeletingId(null);
    }
  };

  const sortedMembers = [...members].sort((a, b) => {
    const vi = VOICE_ORDER.indexOf(normVoice(a.voice));
    const vj = VOICE_ORDER.indexOf(normVoice(b.voice));
    return vi !== vj ? vi - vj : a.name.localeCompare(b.name, 'es');
  });

  return (
    <>
      <Header
        title="Permisos de ausencia"
        subtitle="Cubren un requisito de la semana"
        onBack={director ? undefined : () => navigate(-1)}
        actions={<LogoutButton onLogout={onLogout} />}
      >
        <WeekNav label={weekLabel} sub={isCurrentOrFuture ? 'Semana actual' : undefined}
          onPrev={() => setWeekRef(w => subWeeks(w, 1))}
          onNext={() => { if (!isCurrentOrFuture) setWeekRef(w => addWeeks(w, 1)); }}
          canNext={!isCurrentOrFuture} />
      </Header>

      <div className={`page narrow${director ? ' with-nav' : ''}`}>
        {!showForm ? (
          <button className="btn btn-primary btn-block" onClick={() => { setShowForm(true); setFormError(null); }}>
            <Plus size={20} />Dar permiso
          </button>
        ) : (
          <form onSubmit={handleSubmit} className="panel pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <h2 className="h2" style={{ flex: 1 }}>Nuevo permiso <span className="small muted" style={{ fontWeight: 500 }}>· semana del {format(weekStart, 'd MMM', { locale: es })}</span></h2>
              <button type="button" className="icon-btn" onClick={() => setShowForm(false)} aria-label="Cancelar"><X size={20} /></button>
            </div>
            <div className="field">
              <label htmlFor="pm">Miembro</label>
              <select id="pm" className="select" value={form.memberId}
                onChange={e => setForm(f => ({ ...f, memberId: Number(e.target.value) }))}>
                <option value={0} disabled>Elegir miembro…</option>
                {VOICE_ORDER.map(v => {
                  const list = sortedMembers.filter(m => normVoice(m.voice) === v);
                  return list.length > 0 && (
                    <optgroup key={v} label={VOICE_LABELS[v]}>
                      {list.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                    </optgroup>
                  );
                })}
              </select>
            </div>
            <div className="field">
              <span className="label">Sesión que cubre</span>
              <div className="chips" role="group" aria-label="Sesión que cubre">
                {SESSION_ORDER.map(t => {
                  const Icon = SESSIONS[t].icon;
                  return (
                    <button type="button" key={t} className="chip" aria-pressed={form.sessionType === t}
                      onClick={() => setForm(f => ({ ...f, sessionType: t }))}>
                      <Icon size={16} />{SESSIONS[t].label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="field">
              <label htmlFor="pr">Motivo (opcional)</label>
              <input id="pr" className="input" value={form.reason} placeholder="Viaje, enfermedad, trabajo…"
                onChange={e => setForm(f => ({ ...f, reason: e.target.value }))} />
            </div>
            {formError && <div className="alert error"><TriangleAlert size={18} />{formError}</div>}
            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? 'Guardando…' : 'Guardar permiso'}
            </button>
          </form>
        )}

        {loading ? (
          <div className="skel" style={{ height: 140 }} />
        ) : loadError ? (
          <div className="alert error"><TriangleAlert size={18} />No se pudieron cargar los permisos.</div>
        ) : permissions.length === 0 ? (
          <div className="panel">
            <Empty icon={<Hand size={28} />} title="Sin permisos esta semana">
              Un permiso de 5am o ensayo cuenta como requisito cumplido; uno de 9am o 6pm suma 1 a oraciones.
            </Empty>
          </div>
        ) : (
          <>
            <div className="section-title"><h2 className="h2">Permisos dados</h2><span>{permissions.length}</span></div>
            <div className="list">
              {permissions.map(p => {
                const meta = SESSIONS[p.sessionType as SessionType];
                const Icon = meta?.icon ?? Hand;
                return (
                  <div key={p.id} className={`user v-${normVoice(p.member.voice)}`}>
                    <div className="user-top">
                      <span className="vdot" />
                      <div className="tx">
                        <b>{p.member.name}</b>
                        <span className="small muted">{p.reason ? `${p.reason} · ` : ''}dado por {p.grantedBy}</span>
                      </div>
                      <span className="tag perm"><Icon size={14} />{meta?.short ?? p.sessionType}</span>
                      {confirmId !== p.id && (
                        <button className="tool danger" onClick={() => setConfirmId(p.id)} aria-label={`Eliminar permiso de ${p.member.name}`}>
                          <Trash2 size={18} />
                        </button>
                      )}
                    </div>
                    {confirmId === p.id && (
                      <div className="row">
                        <button className="btn btn-secondary btn-sm grow" onClick={() => setConfirmId(null)}>Cancelar</button>
                        <button className="btn btn-danger btn-sm grow" onClick={() => handleDelete(p.id)} disabled={deletingId === p.id}>
                          {deletingId === p.id ? 'Eliminando…' : 'Eliminar permiso'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
      {director && <DirectorNav active="permisos" />}
    </>
  );
}
