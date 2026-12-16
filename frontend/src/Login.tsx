import { useState } from 'react';
import { LogIn, Music, TriangleAlert } from 'lucide-react';
import api from './api';
import { Weave } from './ui';

interface Props {
  onLogin: (token: string, role: string) => void;
}

export default function Login({ onLogin }: Props) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/auth/login', { username: username.trim(), password });
      onLogin(res.data.access_token, res.data.role);
    } catch (err: any) {
      setError(err?.response?.status === 401
        ? 'Usuario o contraseña incorrectos.'
        : 'No se pudo conectar con el servidor. Revisa tu internet e intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login">
      <div className="login-top">
        <div className="mark"><Music size={28} /></div>
        <h1>Coro</h1>
        <p>Control de asistencia a oraciones y ensayos</p>
      </div>
      <Weave />
      <form onSubmit={handleSubmit} noValidate>
        {error && <div className="alert error" role="alert"><TriangleAlert size={18} />{error}</div>}
        <div className="field">
          <label htmlFor="u">Usuario</label>
          <input id="u" className="input" value={username} onChange={e => setUsername(e.target.value)}
            autoCapitalize="none" autoCorrect="off" autoComplete="username" required />
        </div>
        <div className="field">
          <label htmlFor="p">Contraseña</label>
          <input id="p" className="input" type="password" value={password} onChange={e => setPassword(e.target.value)}
            autoComplete="current-password" required />
        </div>
        <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={loading || !username || !password}>
          <LogIn size={20} />
          {loading ? 'Entrando…' : 'Entrar'}
        </button>
        {loading && <p className="loading-note">Si el servidor estaba dormido, puede tardar hasta un minuto.</p>}
      </form>
    </div>
  );
}
