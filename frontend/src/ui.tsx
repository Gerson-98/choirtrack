import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  ChevronLeft, ChevronRight, ChevronDown, LogOut, CalendarDays, Star, ChartColumn, Hand, Users,
} from 'lucide-react';
import {
  VOICE_ORDER, VOICE_LABELS, SESSIONS, REQ, evaluate, groupByVoice, hasAnyPermission,
} from './constants';
import type { EligibilityItem, SessionType } from './constants';

// ── Cabecera índigo con banda tejida ──────────────────────

interface HeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  onBack?: () => void;
  actions?: ReactNode;
  aside?: ReactNode;
  children?: ReactNode;
}

export function Header({ title, subtitle, onBack, actions, aside, children }: HeaderProps) {
  return (
    <header className="hdr">
      <div className={`hdr-in${onBack ? ' has-back' : ''}`}>
        {onBack && (
          <button className="icon-btn" onClick={onBack} aria-label="Volver">
            <ChevronLeft size={26} />
          </button>
        )}
        <div className="hdr-text">
          <h1 className="hdr-title">{title}</h1>
          {subtitle && <p className="hdr-sub">{subtitle}</p>}
        </div>
        {aside}
        {actions && <div className="hdr-actions">{actions}</div>}
      </div>
      {children && <div className="hdr-extra">{children}</div>}
      <Weave />
    </header>
  );
}

export function Weave() {
  return <div className="weave" aria-hidden="true"><i /><i /><i /><i /></div>;
}

export function LogoutButton({ onLogout }: { onLogout: () => void }) {
  return (
    <button className="icon-btn" onClick={onLogout} aria-label="Cerrar sesión" title="Cerrar sesión">
      <LogOut size={20} />
    </button>
  );
}

export function WeekNav({ label, sub, onPrev, onNext, canNext }: {
  label: string; sub?: string; onPrev: () => void; onNext: () => void; canNext: boolean;
}) {
  return (
    <div className="weeknav">
      <button className="icon-btn" onClick={onPrev} aria-label="Semana anterior"><ChevronLeft size={22} /></button>
      <div className="label">{label}{sub && <small>{sub}</small>}</div>
      <button className="icon-btn" onClick={onNext} disabled={!canNext} aria-label="Semana siguiente"><ChevronRight size={22} /></button>
    </div>
  );
}

export function Thread({ pct, className }: { pct: number; className?: string }) {
  return (
    <div className={`thread ${className ?? ''}`} role="presentation">
      <i style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

// ── Carga (con aviso de servidor dormido en Render) ───────

export function Loading({ rows = 6, header }: { rows?: number; header?: ReactNode }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 3500);
    return () => clearTimeout(t);
  }, []);
  return (
    <>
      {header}
      <div className="page" aria-busy="true" aria-live="polite">
        {slow && <p className="loading-note">Despertando el servidor… la primera carga del día puede tardar hasta un minuto.</p>}
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="skel" style={{ height: i === 0 ? 72 : 54 }} />
        ))}
      </div>
    </>
  );
}

export function Toast({ kind = 'ok', children }: { kind?: 'ok' | 'error' | 'warn' | 'info'; children: ReactNode }) {
  return <div className={`toast alert ${kind}`} role="status">{children}</div>;
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      {icon}
      <b>{title}</b>
      {children && <span className="small">{children}</span>}
    </div>
  );
}

// ── Navegación inferior del director ──────────────────────

export type NavKey = 'semana' | 'elegibles' | 'reporte' | 'permisos' | 'usuarios';

export function DirectorNav({ active }: { active: NavKey }) {
  const items: { key: NavKey; to: string; label: string; icon: ReactNode }[] = [
    { key: 'semana', to: '/', label: 'Semana', icon: <CalendarDays size={22} /> },
    { key: 'elegibles', to: '/?tab=elegibles', label: 'Elegibles', icon: <Star size={22} /> },
    { key: 'reporte', to: '/report', label: 'Reporte', icon: <ChartColumn size={22} /> },
    { key: 'permisos', to: '/permissions', label: 'Permisos', icon: <Hand size={22} /> },
    { key: 'usuarios', to: '/users', label: 'Usuarios', icon: <Users size={22} /> },
  ];
  return (
    <nav className="bnav" aria-label="Secciones">
      {items.map(it => (
        <Link key={it.key} to={it.to} replace aria-current={active === it.key ? 'page' : undefined}>
          {it.icon}
          {it.label}
        </Link>
      ))}
    </nav>
  );
}


// ── Elegibilidad (compartida por Dashboard y la pantalla Elegibles) ──

function Req({ label, icon, value, goal, met, perm, open, onClick, controls }: {
  label: string; icon: ReactNode; value: number; goal?: number; met?: boolean; perm?: boolean;
  open: boolean; onClick: () => void; controls: string;
}) {
  const showPerm = !!perm && (goal === undefined || value < goal);
  const cls = showPerm ? 'perm' : goal === undefined ? 'plain' : met ? 'ok' : '';
  return (
    <button type="button" className={`req ${cls}`} aria-expanded={open} aria-controls={controls} onClick={onClick}>
      <span className="rl">{icon}{label}</span>
      <span className="rv">
        {showPerm ? <>Permiso</> : <>{value}{goal !== undefined && <small> / {goal}</small>}</>}
      </span>
      {goal !== undefined && <span className="rt"><i style={{ width: `${Math.min(100, (value / goal) * 100)}%` }} /></span>}
    </button>
  );
}

const DETAIL_TYPES: { type: SessionType; goal?: number }[] = [
  { type: 'am_prayer', goal: REQ.am },
  { type: 'morning_prayer' },
  { type: 'pm_prayer' },
  { type: 'rehearsal', goal: REQ.rehearsal },
];

function EligRow({ item }: { item: EligibilityItem }) {
  const [sel, setSel] = useState<SessionType | null>(null);
  const r = evaluate(item);
  const perm = hasAnyPermission(item);
  const perms = item.permissions;
  const detailId = `det-${item.member.id}`;
  const valueOf = (t: SessionType) =>
    t === 'am_prayer' ? item.counts.am : t === 'morning_prayer' ? item.counts.morning
      : t === 'pm_prayer' ? item.counts.pm : item.counts.rehearsal;
  const metOf = (t: SessionType) => (t === 'am_prayer' ? r.am.met : t === 'rehearsal' ? r.rehearsal.met : undefined);
  const permOf = (t: SessionType) => !!perms?.[t];
  const days = sel ? (item.days?.[sel] ?? []) : [];
  const totalCls = r.total.met ? 'ok' : '';
  return (
    <div className="elig">
      <div className="elig-top">
        <span className="nm">{item.member.name}</span>
        {perm && <span className="tag perm" title="Tiene permiso de ausencia esta semana"><Hand size={13} />Permiso</span>}
        {item.isEligible
          ? <span className="st" role="img" aria-label="Sube">✅</span>
          : r.oneAway
            ? <span className="tag warn">Le falta 1</span>
            : <span className="st" role="img" aria-label="No sube">❌</span>}
      </div>
      <div className="reqs">
        {DETAIL_TYPES.map(({ type, goal }) => {
          const S = SESSIONS[type];
          const Icon = S.icon;
          return (
            <Req key={type} label={S.short} icon={<Icon size={12} />} value={valueOf(type)} goal={goal}
              met={metOf(type)} perm={permOf(type)} open={sel === type} controls={detailId}
              onClick={() => setSel(sel === type ? null : type)} />
          );
        })}
      </div>
      <div className={`tot ${totalCls}`}>
        <span>Oraciones (5am + 9am + 6pm)</span>
        <b className="num">{r.total.value} / {REQ.total}</b>
        <span className="rt"><i style={{ width: `${Math.min(100, (r.total.value / REQ.total) * 100)}%` }} /></span>
      </div>
      <div id={detailId} className="days" hidden={!sel}>
        {sel && (
          <>
            <div className="days-h">{SESSIONS[sel].label} · esta semana</div>
            {days.length > 0
              ? <div className="days-l">{days.map(d => (
                <span key={d} className="day-chip">{format(parseISO(d), 'EEE d MMM', { locale: es })}</span>
              ))}</div>
              : <div className="small muted">{permOf(sel) ? 'No asistió, pero tiene permiso.' : 'No ha asistido esta semana.'}</div>}
            {days.length > 0 && permOf(sel) && <div className="small muted">Además tiene permiso.</div>}
          </>
        )}
      </div>
    </div>
  );
}

function EligGroup({ title, tone, items, open, onToggle, empty }: {
  title: string; tone: 'ok' | 'miss'; items: EligibilityItem[]; open: boolean; onToggle: () => void; empty: string;
}) {
  const byVoice = groupByVoice(items, i => i.member.voice);
  return (
    <section className="list">
      <button className="acc-head" aria-expanded={open} onClick={onToggle}>
        <span className={`badge tag ${tone}`}>{items.length}</span>
        {title}
        <ChevronDown className="chev" size={20} />
      </button>
      {open && (items.length === 0
        ? <Empty title={empty} />
        : VOICE_ORDER.map(v => byVoice[v].length > 0 && (
          <div key={v} className={`v-${v}`}>
            <div className="group-label"><span className="vdot" />{VOICE_LABELS[v]} <span>· {byVoice[v].length}</span></div>
            {byVoice[v].map(it => <EligRow key={it.member.id} item={it} />)}
          </div>
        )))}
    </section>
  );
}

export function EligibilitySummary({ data }: { data: EligibilityItem[] }) {
  const yes = data.filter(d => d.isEligible).length;
  const close = data.filter(d => !d.isEligible && evaluate(d).oneAway).length;
  const pct = data.length ? (yes / data.length) * 100 : 0;
  return (
    <div className="stats">
      <div className="stat ok">
        <b>{yes}<span className="muted" style={{ fontSize: '1rem', fontWeight: 600 }}> / {data.length}</span></b>
        <span>Suben el domingo</span>
        <Thread pct={pct} className="v-segunda" />
      </div>
      <div className="stat">
        <b style={{ color: 'var(--warn)' }}>{close}</b>
        <span>Les falta 1 asistencia</span>
      </div>
    </div>
  );
}

export function RequirementsNote() {
  return (
    <p className="small muted" style={{ padding: '0 4px' }}>
      Para subir: <b className="num">5am ≥ {REQ.am}</b>, <b className="num">oraciones (5am + 9am + 6pm) ≥ {REQ.total}</b> y <b className="num">ensayos ≥ {REQ.rehearsal}</b>. Un permiso cubre el requisito de 5am o de ensayo, y suma 1 a oraciones si es de 9am o 6pm.
    </p>
  );
}

export function EligibilityList({ data }: { data: EligibilityItem[] }) {
  const [openYes, setOpenYes] = useState(true);
  const [openNo, setOpenNo] = useState(true);
  const yes = data.filter(d => d.isEligible);
  // Primero los que están a un paso
  const no = data.filter(d => !d.isEligible)
    .sort((a, b) => Number(evaluate(b).oneAway) - Number(evaluate(a).oneAway));
  return (
    <div className="split top">
      <EligGroup title="Suben" tone="ok" items={yes} open={openYes} onToggle={() => setOpenYes(o => !o)} empty="Nadie cumple todos los requisitos todavía." />
      <EligGroup title="Faltan requisitos" tone="miss" items={no} open={openNo} onToggle={() => setOpenNo(o => !o)} empty="¡Todos cumplen los requisitos!" />
    </div>
  );
}
