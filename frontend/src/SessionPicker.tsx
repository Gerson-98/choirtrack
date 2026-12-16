import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { ChevronRight, Hand, Star } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from './api';
import { Header, LogoutButton, Thread } from './ui';
import { SESSIONS } from './constants';
import type { SessionType } from './constants';

interface Props {
  onLogout: () => void;
}

const PRAYERS: { type: SessionType; hint: string }[] = [
  { type: 'am_prayer', hint: 'Cuenta para el requisito de 5am (mínimo 2) y para el total' },
  { type: 'morning_prayer', hint: 'Cuenta para el total de oraciones (mínimo 6)' },
  { type: 'pm_prayer', hint: 'Cuenta para el total de oraciones (mínimo 6)' },
];

export default function SessionPicker({ onLogout }: Props) {
  const navigate = useNavigate();
  const fechaHoy = format(new Date(), "EEEE d 'de' MMMM", { locale: es });
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    api.get('/director/today')
      .then(res => {
        const map: Record<string, number> = {};
        for (const s of res.data.sessions as { type: string; count: number; total: number }[]) {
          map[s.type] = s.count;
          setTotal(s.total);
        }
        setCounts(map);
      })
      .catch(() => setError(true));
  }, []);

  return (
    <>
      <Header title="Oraciones" subtitle={fechaHoy} actions={<LogoutButton onLogout={onLogout} />} />
      <div className="page narrow">
        <h2 className="h2">¿Qué oración vas a registrar?</h2>
        <div className="list">
          {PRAYERS.map(({ type, hint }) => {
            const meta = SESSIONS[type];
            const Icon = meta.icon;
            const count = counts?.[type] ?? 0;
            const done = count > 0;
            return (
              <button key={type} className="sess" onClick={() => navigate(`/session/${type}`)}>
                <span className={`ico${done ? ' done' : ''}`}><Icon size={22} /></span>
                <span className="tx">
                  <b>{meta.label}</b>
                  <span>{hint}</span>
                  <span style={{ display: 'block', marginTop: 6 }}>
                    {counts === null && !error
                      ? <span className="tag pending">Verificando…</span>
                      : done
                        ? <span className="tag ok">Registrada · {count} presentes</span>
                        : <span className="tag pending">Sin registro hoy</span>}
                  </span>
                  {done && total > 0 && <Thread pct={(count / total) * 100} />}
                </span>
                <ChevronRight size={20} className="muted" />
              </button>
            );
          })}
        </div>
        <div className="row">
          <button className="btn btn-secondary grow" onClick={() => navigate('/eligibility')}><Star size={18} />Elegibles</button>
          <button className="btn btn-secondary grow" onClick={() => navigate('/permissions')}><Hand size={18} />Permisos</button>
        </div>
      </div>
    </>
  );
}
