import { useState, useEffect } from 'react';
import { format, startOfWeek } from 'date-fns';
import { es } from 'date-fns/locale';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Check } from 'lucide-react';
import api from './api';
import { toLocalDateString } from './utils';
import { Weave } from './ui';
import { VOICE_ORDER, VOICE_LABELS, groupByVoice } from './constants';
import type { EligibilityItem, Voice } from './constants';

function Column({ title, groups, tone, count }: { title: string; groups: Record<Voice, EligibilityItem[]>; tone: 'ok' | 'miss'; count: number }) {
  return (
    <section className={`pres-col ${tone}`}>
      <h2>{tone === 'ok' && <Check size={30} strokeWidth={3} />}{title}<span>{count}</span></h2>
      {VOICE_ORDER.map(v => groups[v].length > 0 && (
        <div key={v} className={`pres-voice v-${v}`}>
          <h3><span className="vdot" />{VOICE_LABELS[v]}</h3>
          <ul>{groups[v].map(i => <li key={i.member.id}>{i.member.name}</li>)}</ul>
        </div>
      ))}
    </section>
  );
}

export default function Presentacion() {
  const [data, setData] = useState<EligibilityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const sunday = startOfWeek(new Date(), { weekStartsOn: 0 });
  const sundayLabel = format(sunday, "EEEE d 'de' MMMM", { locale: es });

  useEffect(() => {
    api.get(`/eligibility/${toLocalDateString(new Date())}`)
      .then(res => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  const yes = groupByVoice(data.filter(d => d.isEligible), d => d.member.voice);
  const no = groupByVoice(data.filter(d => !d.isEligible), d => d.member.voice);
  const nYes = data.filter(d => d.isEligible).length;

  return (
    <div className="pres">
      <header className="pres-top">
        <button className="icon-btn" onClick={() => navigate(-1)} aria-label="Salir de la presentación"><ChevronLeft size={28} /></button>
        <div>
          <h1>Escuela Dominical</h1>
          <p>{sundayLabel}</p>
        </div>
      </header>
      <Weave />
      {loading
        ? <p className="pres-loading">Cargando…</p>
        : <div className="pres-grid">
          <Column title="Suben" groups={yes} tone="ok" count={nYes} />
          <Column title="No suben" groups={no} tone="miss" count={data.length - nYes} />
        </div>}
    </div>
  );
}
