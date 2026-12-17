import { BrowserRouter as Router, Routes, Route, Navigate, useParams, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import Login from './Login';
import Today from './Today';
import SessionPicker from './SessionPicker';
import Eligibility from './Eligibility';
import Dashboard from './Dashboard';
import Presentacion from './Presentacion';
import Users from './Users';
import Permissions from './Permissions';
import Report from './Report';
import Uniforms, { UniformsUnlock } from './Uniforms';

const VALID_ROLES = ['director', 'oraciones', 'repasos'];

function TodayWrapper({ onLogout, userRole }: { onLogout: () => void; userRole: string }) {
  const { sessionType } = useParams<{ sessionType: string }>();
  const navigate = useNavigate();
  // oraciones y director tienen pantalla anterior (SessionPicker o Dashboard); repasos no
  const onBack = userRole !== 'repasos' ? () => navigate('/') : undefined;
  return <Today role={sessionType ?? 'am_prayer'} onLogout={onLogout} onBack={onBack} />;
}

function App() {
  // Leer la sesión guardada en el primer render, para que recargar una
  // pantalla interna no redirija al login ni al inicio.
  const [role, setRole] = useState(() => {
    const token = localStorage.getItem('token');
    const saved = localStorage.getItem('role') ?? '';
    if (token && VALID_ROLES.includes(saved)) return saved;
    localStorage.removeItem('token');
    localStorage.removeItem('role');
    return '';
  });
  const [isAuthenticated, setIsAuthenticated] = useState(() => role !== '');

  const handleLogin = (token: string, userRole: string) => {
    localStorage.setItem('token', token);
    localStorage.setItem('role', userRole);
    setIsAuthenticated(true);
    setRole(userRole);
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('role');
    setIsAuthenticated(false);
    setRole('');
  };

  const HomeComponent = () => {
    if (!isAuthenticated) return <Navigate to="/login" />;
    if (role === 'director') return <Dashboard onLogout={handleLogout} />;
    if (role === 'oraciones') return <SessionPicker onLogout={handleLogout} />;
    if (role === 'repasos') return <Today role="rehearsal" onLogout={handleLogout} />;
    return <Navigate to="/login" />;
  };

  return (
    <Router>
      <Routes>
        {/* Público: el coro consulta los uniformes sin iniciar sesión */}
        <Route path="/uniformes" element={<Uniforms />} />
        <Route path="/uniformes/editar" element={<UniformsUnlock />} />
        <Route
          path="/login"
          element={!isAuthenticated ? <Login onLogin={handleLogin} /> : <Navigate to="/" />}
        />
        <Route path="/" element={<HomeComponent />} />
        <Route
          path="/session/:sessionType"
          element={
            isAuthenticated
              ? <TodayWrapper onLogout={handleLogout} userRole={role} />
              : <Navigate to="/login" />
          }
        />
        <Route
          path="/eligibility"
          element={isAuthenticated ? <Eligibility onLogout={handleLogout} /> : <Navigate to="/login" />}
        />
        <Route
          path="/presentacion"
          element={isAuthenticated ? <Presentacion /> : <Navigate to="/login" />}
        />
        <Route
          path="/users"
          element={
            isAuthenticated && role === 'director'
              ? <Users onLogout={handleLogout} />
              : <Navigate to="/" />
          }
        />
        {/* TAREA 2: Permisos — accesible a todos los roles autenticados */}
        <Route
          path="/permissions"
          element={
            isAuthenticated
              ? <Permissions onLogout={handleLogout} />
              : <Navigate to="/login" />
          }
        />
        {/* TAREA 3: Reporte — solo director */}
        <Route
          path="/report"
          element={
            isAuthenticated && role === 'director'
              ? <Report onLogout={handleLogout} />
              : <Navigate to="/" />
          }
        />
      </Routes>
    </Router>
  );
}

export default App;
