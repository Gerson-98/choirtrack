import { useState, useEffect } from 'react';
import { Pencil, Trash2, KeyRound, UserPlus, TriangleAlert, X } from 'lucide-react';
import api from './api';
import { Header, LogoutButton, DirectorNav } from './ui';
import { ROLE_LABELS, tokenField } from './constants';

interface User { id: number; username: string; role: string }
interface Props { onLogout: () => void }

const VALID_ROLES = ['oraciones', 'repasos', 'director'];
const ROLE_HINT: Record<string, string> = {
  director: 'Ve todo y administra',
  oraciones: 'Pasa lista en oraciones',
  repasos: 'Pasa lista en ensayos',
};

type Mode = { kind: 'edit' | 'pwd' | 'delete'; id: number } | null;

function RolePicker({ value, onChange }: { value: string; onChange: (r: string) => void }) {
  return (
    <div className="seg light" role="tablist" aria-label="Rol">
      {VALID_ROLES.map(r => (
        <button type="button" key={r} role="tab" aria-selected={value === r} onClick={() => onChange(r)}>{ROLE_LABELS[r]}</button>
      ))}
    </div>
  );
}

export default function Users({ onLogout }: Props) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showNew, setShowNew] = useState(false);
  const [nu, setNu] = useState({ username: '', password: '', role: 'oraciones' });
  const [mode, setMode] = useState<Mode>(null);
  const [editUsername, setEditUsername] = useState('');
  const [editRole, setEditRole] = useState('');
  const [pwdValue, setPwdValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const currentUserId = tokenField<number>('sub');

  useEffect(() => { loadUsers(); }, []);

  async function loadUsers() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/users');
      setUsers(res.data);
    } catch {
      setError('No se pudo cargar la lista de usuarios.');
    } finally {
      setLoading(false);
    }
  }

  async function run(fn: () => Promise<unknown>, fallback: string, done?: string) {
    setBusy(true);
    setFormError(null);
    setNotice(null);
    try {
      await fn();
      setMode(null);
      setShowNew(false);
      if (done) setNotice(done);
      await loadUsers();
    } catch (e: any) {
      setFormError(e?.response?.data?.message ?? fallback);
    } finally {
      setBusy(false);
    }
  }

  const open = (m: Mode, u?: User) => {
    setMode(m); setFormError(null); setShowNew(false);
    if (u) { setEditUsername(u.username); setEditRole(u.role); }
    setPwdValue('');
  };

  return (
    <>
      <Header title="Usuarios" subtitle="Cuentas que pueden entrar a la app" actions={<LogoutButton onLogout={onLogout} />} />
      <div className="page narrow with-nav">
        {notice && <div className="alert ok" role="status">{notice}</div>}

        {!showNew ? (
          <button className="btn btn-primary btn-block" onClick={() => { setShowNew(true); setMode(null); setFormError(null); }}>
            <UserPlus size={20} />Nuevo usuario
          </button>
        ) : (
          <form className="panel pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
            onSubmit={e => {
              e.preventDefault();
              if (!nu.username.trim() || !nu.password) { setFormError('Escribe usuario y contraseña.'); return; }
              run(() => api.post('/users', { username: nu.username.trim(), password: nu.password, role: nu.role }), 'No se pudo crear el usuario.', `Usuario ${nu.username.trim()} creado.`)
                .then(() => setNu({ username: '', password: '', role: 'oraciones' }));
            }}>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <h2 className="h2" style={{ flex: 1 }}>Nuevo usuario</h2>
              <button type="button" className="icon-btn" onClick={() => setShowNew(false)} aria-label="Cancelar"><X size={20} /></button>
            </div>
            <div className="field"><label htmlFor="nu-u">Usuario</label>
              <input id="nu-u" className="input" autoCapitalize="none" autoComplete="off" value={nu.username} onChange={e => setNu(s => ({ ...s, username: e.target.value }))} autoFocus />
            </div>
            <div className="field"><label htmlFor="nu-p">Contraseña</label>
              <input id="nu-p" className="input" type="password" autoComplete="new-password" value={nu.password} onChange={e => setNu(s => ({ ...s, password: e.target.value }))} />
            </div>
            <div className="field"><span className="label">Rol · {ROLE_HINT[nu.role]}</span>
              <RolePicker value={nu.role} onChange={r => setNu(s => ({ ...s, role: r }))} />
            </div>
            {formError && <div className="alert error"><TriangleAlert size={18} />{formError}</div>}
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Creando…' : 'Crear usuario'}</button>
          </form>
        )}

        {loading && <div className="skel" style={{ height: 180 }} />}
        {error && <div className="alert error"><TriangleAlert size={18} />{error}</div>}

        {!loading && users.length > 0 && (
          <div className="list">
            {users.map(u => {
              const me = u.id === currentUserId;
              const m = mode?.id === u.id ? mode.kind : null;
              return (
                <div key={u.id} className="user">
                  <div className="user-top">
                    <span className="avatar">{u.username.slice(0, 1)}</span>
                    <div className="tx">
                      <b>{u.username}{me && <span className="tag pending" style={{ marginLeft: 8, height: 22 }}>tú</span>}</b>
                      <span className="small muted">{ROLE_LABELS[u.role] ?? u.role}</span>
                    </div>
                    {!m && <>
                      <button className="tool" onClick={() => open({ kind: 'edit', id: u.id }, u)} aria-label={`Editar ${u.username}`}><Pencil size={17} /></button>
                      <button className="tool" onClick={() => open({ kind: 'pwd', id: u.id })} aria-label={`Cambiar contraseña de ${u.username}`}><KeyRound size={17} /></button>
                      <button className="tool danger" onClick={() => open({ kind: 'delete', id: u.id })} disabled={me}
                        aria-label={me ? 'No puedes eliminar tu propio usuario' : `Eliminar ${u.username}`}><Trash2 size={17} /></button>
                    </>}
                  </div>

                  {m === 'edit' && (
                    <form style={{ display: 'flex', flexDirection: 'column', gap: 12 }} onSubmit={e => {
                      e.preventDefault();
                      if (!editUsername.trim()) { setFormError('El usuario no puede quedar vacío.'); return; }
                      run(() => api.patch(`/users/${u.id}`, { username: editUsername.trim(), role: editRole }), 'No se pudieron guardar los cambios.', 'Cambios guardados.');
                    }}>
                      <input className="input" value={editUsername} onChange={e => setEditUsername(e.target.value)} aria-label="Usuario" autoFocus />
                      <RolePicker value={editRole} onChange={setEditRole} />
                      {formError && <div className="alert error"><TriangleAlert size={18} />{formError}</div>}
                      <div className="row">
                        <button type="button" className="btn btn-secondary grow" onClick={() => setMode(null)}>Cancelar</button>
                        <button type="submit" className="btn btn-primary grow" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
                      </div>
                    </form>
                  )}

                  {m === 'pwd' && (
                    <form style={{ display: 'flex', flexDirection: 'column', gap: 12 }} onSubmit={e => {
                      e.preventDefault();
                      if (!pwdValue) { setFormError('Escribe la nueva contraseña.'); return; }
                      run(() => api.patch(`/users/${u.id}/password`, { newPassword: pwdValue }), 'No se pudo cambiar la contraseña.', `Contraseña de ${u.username} cambiada.`);
                    }}>
                      <input className="input" type="password" autoComplete="new-password" placeholder="Nueva contraseña" value={pwdValue} onChange={e => setPwdValue(e.target.value)} aria-label="Nueva contraseña" autoFocus />
                      {formError && <div className="alert error"><TriangleAlert size={18} />{formError}</div>}
                      <div className="row">
                        <button type="button" className="btn btn-secondary grow" onClick={() => setMode(null)}>Cancelar</button>
                        <button type="submit" className="btn btn-primary grow" disabled={busy}>{busy ? 'Cambiando…' : 'Cambiar contraseña'}</button>
                      </div>
                    </form>
                  )}

                  {m === 'delete' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      <div className="alert error"><TriangleAlert size={18} />¿Eliminar a {u.username}? No podrá volver a entrar y no se puede deshacer.</div>
                      {formError && <p className="small" style={{ color: 'var(--miss)' }}>{formError}</p>}
                      <div className="row">
                        <button className="btn btn-secondary grow" onClick={() => setMode(null)}>Cancelar</button>
                        <button className="btn btn-danger grow" disabled={busy}
                          onClick={() => run(() => api.delete(`/users/${u.id}`), 'No se pudo eliminar el usuario.', `Usuario ${u.username} eliminado.`)}>
                          {busy ? 'Eliminando…' : 'Eliminar'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      <DirectorNav active="usuarios" />
    </>
  );
}
