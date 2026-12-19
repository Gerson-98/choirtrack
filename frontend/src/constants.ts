import { Sunrise, Sun, Moon, Music } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export type SessionType = 'am_prayer' | 'morning_prayer' | 'pm_prayer' | 'rehearsal';

export const SESSIONS: Record<SessionType, { label: string; short: string; icon: LucideIcon }> = {
  am_prayer: { label: 'Oración 5am', short: '5am', icon: Sunrise },
  morning_prayer: { label: 'Oración 9am', short: '9am', icon: Sun },
  pm_prayer: { label: 'Oración 6pm', short: '6pm', icon: Moon },
  rehearsal: { label: 'Ensayo', short: 'Ensayo', icon: Music },
};

/** Orden cronológico del día */
export const SESSION_ORDER: SessionType[] = ['am_prayer', 'morning_prayer', 'pm_prayer', 'rehearsal'];

export const REHEARSAL_DAYS = [1, 3, 6]; // lun, mié, sáb

export const VOICE_ORDER = ['soprano', 'segunda', 'tenor', 'bajo'] as const;
export type Voice = (typeof VOICE_ORDER)[number];

export const VOICE_LABELS: Record<string, string> = {
  soprano: 'Sopranos',
  segunda: 'Segundas',
  tenor: 'Tenores',
  tenores: 'Tenores',
  bajo: 'Bajos',
};

/** Colores sólidos (para canvas/exportes, donde no hay variables CSS) */
export const VOICE_HEX: Record<string, { v: string; ink: string }> = {
  soprano: { v: '#b8336a', ink: '#a12a5b' },
  segunda: { v: '#12808a', ink: '#0e6b74' },
  tenor: { v: '#d99a0b', ink: '#8a5f00' },
  bajo: { v: '#5b4bb7', ink: '#4e3fa6' },
};

export function normVoice(v: string): Voice {
  if (v === 'tenores') return 'tenor';
  return (VOICE_ORDER as readonly string[]).includes(v) ? (v as Voice) : 'soprano';
}

export function groupByVoice<T>(items: T[], getVoice: (t: T) => string): Record<Voice, T[]> {
  const map = { soprano: [], segunda: [], tenor: [], bajo: [] } as Record<Voice, T[]>;
  for (const it of items) map[normVoice(getVoice(it))].push(it);
  return map;
}

export const ROLE_LABELS: Record<string, string> = {
  director: 'Director',
  oraciones: 'Oraciones',
  repasos: 'Repasos',
};

// ── Elegibilidad ──────────────────────────────────────────
// Misma regla que el backend (app.service.ts → getEligibility)

export const REQ = { am: 2, total: 6, rehearsal: 2 };

export interface EligibilityItem {
  member: { id: number; name: string; voice: string; gender?: string };
  counts: { am: number; pm: number; morning: number; rehearsal: number; total?: number };
  /** Fechas (YYYY-MM-DD) en que asistió, por tipo de sesión */
  days?: Partial<Record<SessionType, string[]>>;
  permissions?: { am_prayer: boolean; pm_prayer: boolean; morning_prayer: boolean; rehearsal: boolean };
  isEligible: boolean;
}

export interface Requirements {
  am: { value: number; met: boolean; perm: boolean };
  total: { value: number; met: boolean; perm: boolean };
  rehearsal: { value: number; met: boolean; perm: boolean };
  /** Le falta exactamente una asistencia para ser elegible */
  oneAway: boolean;
}

export function evaluate(item: EligibilityItem): Requirements {
  const { counts } = item;
  const p = item.permissions ?? { am_prayer: false, pm_prayer: false, morning_prayer: false, rehearsal: false };
  const total = (counts.total ?? counts.am + counts.pm + counts.morning)
    + (p.pm_prayer ? 1 : 0) + (p.morning_prayer ? 1 : 0);

  const am = { value: counts.am, perm: p.am_prayer, met: p.am_prayer || counts.am >= REQ.am };
  const tot = { value: total, perm: p.pm_prayer || p.morning_prayer, met: total >= REQ.total };
  const reh = { value: counts.rehearsal, perm: p.rehearsal, met: p.rehearsal || counts.rehearsal >= REQ.rehearsal };

  let oneAway = false;
  if (!item.isEligible) {
    const missing = [am, tot, reh].filter(r => !r.met);
    if (missing.length === 1) {
      if (!am.met) oneAway = am.value >= REQ.am - 1;
      else if (!tot.met) oneAway = tot.value >= REQ.total - 1;
      else oneAway = reh.value >= REQ.rehearsal - 1;
    }
  }
  return { am, total: tot, rehearsal: reh, oneAway };
}

export function hasAnyPermission(item: EligibilityItem): boolean {
  const p = item.permissions;
  return !!p && (p.am_prayer || p.pm_prayer || p.morning_prayer || p.rehearsal);
}

/** Lee un campo del JWT guardado (sin verificar firma) */
export function tokenField<T = unknown>(field: string): T | null {
  const token = localStorage.getItem('token');
  if (!token) return null;
  try {
    const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(b64));
    return (payload[field] ?? null) as T | null;
  } catch {
    return null;
  }
}

export function isDirector() {
  return localStorage.getItem('role') === 'director';
}
