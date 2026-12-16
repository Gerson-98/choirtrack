import { useState, useEffect } from 'react';
import { format, startOfWeek, endOfWeek } from 'date-fns';
import { es } from 'date-fns/locale';
import { useNavigate } from 'react-router-dom';
import { TriangleAlert } from 'lucide-react';
import api from './api';
import { toLocalDateString } from './utils';
import { Header, LogoutButton, Loading, EligibilitySummary, EligibilityList, RequirementsNote } from './ui';
import type { EligibilityItem } from './constants';

interface Props {
  onLogout: () => void;
}

export default function Eligibility({ onLogout }: Props) {
  const [data, setData] = useState<EligibilityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const navigate = useNavigate();

  const today = new Date();
  const weekLabel = `${format(startOfWeek(today), 'd MMM', { locale: es })} – ${format(endOfWeek(today), 'd MMM', { locale: es })}`;

  useEffect(() => {
    api.get(`/eligibility/${toLocalDateString(new Date())}`)
      .then(res => setData(res.data))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  const header = (
    <Header title="Elegibles" subtitle={`Semana ${weekLabel}`} onBack={() => navigate(-1)}
      actions={<LogoutButton onLogout={onLogout} />} />
  );

  if (loading) return <Loading header={header} />;

  return (
    <>
      {header}
      <div className="page">
        {error
          ? <div className="alert error"><TriangleAlert size={18} />No se pudo cargar la elegibilidad.</div>
          : <>
            <EligibilitySummary data={data} />
            <RequirementsNote />
            <EligibilityList data={data} />
          </>}
      </div>
    </>
  );
}
