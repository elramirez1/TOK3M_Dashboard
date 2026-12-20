import React, { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import AppleEmoji from '../components/AppleEmoji';

const SERVER_URL = window.location.hostname.includes('railway.app')
  ? 'https://considerate-charm-production-d8f6.up.railway.app/api'
  : `http://${window.location.hostname}:8000/api`;

const api = axios.create({ baseURL: SERVER_URL });

const ANALYTICS_DEFAULT = [
  'resumen', 'calidad', 'pago', 'riesgo', 'emocional', 'ppm',
  'textmining', 'correlacion', 'cubo', 'auditoria_ia', 'operacion', 'bot_qa'
];

export default function Usuarios({ allModules = [], onPermissionsUpdated }) {
  const [usuarios, setUsuarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [toast, setToast] = useState({ msg: '', type: 'ok' });

  // Formulario nuevo usuario
  const [showCreate, setShowCreate] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('USER');
  const [newModulos, setNewModulos] = useState([...ANALYTICS_DEFAULT]);
  const [creating, setCreating] = useState(false);

  // Cambio de contraseña
  const [passTarget, setPassTarget] = useState(null);
  const [passValue, setPassValue] = useState('');

  const showToast = (msg, type = 'ok') => {
    setToast({ msg, type });
    setTimeout(() => setToast({ msg: '', type: 'ok' }), 3200);
  };

  const authHeaders = useCallback(() => {
    const token = localStorage.getItem('token') || '';
    const user = localStorage.getItem('user') || '';
    return {
      headers: {
        Authorization: `Bearer ${token}`,
        'x-tokem-user': user,
      },
    };
  }, []);

  const fetchUsuarios = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/usuarios', authHeaders());
      setUsuarios(res.data?.usuarios || []);
    } catch (e) {
      showToast(e.response?.data?.message || 'Error cargando usuarios', 'err');
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    fetchUsuarios();
  }, [fetchUsuarios]);

  const stats = useMemo(() => {
    const total = usuarios.length;
    const admins = usuarios.filter((u) => u.role === 'ADMIN').length;
    const std = usuarios.filter((u) => u.role !== 'ADMIN').length;
    const activos = usuarios.filter((u) => u.activo).length;
    return { total, admins, std, activos };
  }, [usuarios]);

  const toggleNewModule = (modId) => {
    setNewModulos((prev) =>
      prev.includes(modId) ? prev.filter((m) => m !== modId) : [...prev, modId]
    );
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    try {
      await api.post(
        '/usuarios',
        {
          username: newUsername.trim(),
          password: newPassword,
          role: newRole,
          modulos: newModulos,
        },
        authHeaders()
      );
      showToast(`Usuario "${newUsername.trim()}" creado correctamente`);
      setNewUsername('');
      setNewPassword('');
      setNewRole('USER');
      setNewModulos([...ANALYTICS_DEFAULT]);
      setShowCreate(false);
      await fetchUsuarios();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error al crear usuario', 'err');
    } finally {
      setCreating(false);
    }
  };

  const updateUser = async (u, patch, successMsg) => {
    setSavingId(u.id);
    try {
      const res = await api.put(`/usuarios/${u.id}`, patch, authHeaders());
      setUsuarios((prev) => prev.map((item) => (item.id === u.id ? res.data : item)));
      if (onPermissionsUpdated) onPermissionsUpdated();
      if (successMsg) showToast(successMsg);
    } catch (err) {
      showToast(err.response?.data?.message || 'Error actualizando usuario', 'err');
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleUserModule = (u, modId) => {
    const has = (u.modulos || []).includes(modId);
    const nextModulos = has
      ? u.modulos.filter((m) => m !== modId)
      : [...(u.modulos || []), modId];
    updateUser(u, { modulos: nextModulos }, `Permisos de "${u.username}" actualizados`);
  };

  const handleSavePassword = async (e) => {
    e.preventDefault();
    if (!passTarget || passValue.trim().length < 3) {
      showToast('La contraseña debe tener al menos 3 caracteres', 'err');
      return;
    }
    await updateUser(passTarget, { password: passValue.trim() }, `Clave de "${passTarget.username}" actualizada`);
    setPassTarget(null);
    setPassValue('');
  };

  const handleDeleteUser = async (u) => {
    if (!window.confirm(`¿Eliminar definitivamente al usuario "${u.username}"?`)) return;
    setSavingId(u.id);
    try {
      await api.delete(`/usuarios/${u.id}`, authHeaders());
      setUsuarios((prev) => prev.filter((item) => item.id !== u.id));
      showToast(`Usuario "${u.username}" eliminado`);
    } catch (err) {
      showToast(err.response?.data?.message || 'Error eliminando usuario', 'err');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6 font-['Montserrat'] text-white pb-10">
      {/* KPIs superiores */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#141d2f]/90 border border-white/10 rounded-3xl p-5 flex items-center justify-between shadow-xl">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Total Usuarios</p>
            <p className="text-3xl font-black font-mono text-white mt-1">{stats.total}</p>
          </div>
          <AppleEmoji emoji="👥" className="w-9 h-9" />
        </div>
        <div className="bg-[#141d2f]/90 border border-cyan-500/25 rounded-3xl p-5 flex items-center justify-between shadow-xl">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-cyan-300">Administradores</p>
            <p className="text-3xl font-black font-mono text-cyan-300 mt-1">{stats.admins}</p>
          </div>
          <AppleEmoji emoji="🛡️" className="w-9 h-9" />
        </div>
        <div className="bg-[#141d2f]/90 border border-purple-500/25 rounded-3xl p-5 flex items-center justify-between shadow-xl">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-purple-300">Usuarios Estándar</p>
            <p className="text-3xl font-black font-mono text-purple-300 mt-1">{stats.std}</p>
          </div>
          <AppleEmoji emoji="👤" className="w-9 h-9" />
        </div>
        <div className="bg-[#141d2f]/90 border border-emerald-500/25 rounded-3xl p-5 flex items-center justify-between shadow-xl">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-emerald-300">Cuentas Activas</p>
            <p className="text-3xl font-black font-mono text-emerald-300 mt-1">{stats.activos}</p>
          </div>
          <AppleEmoji emoji="✅" className="w-9 h-9" />
        </div>
      </div>

      {/* Barra de acción */}
      <div className="bg-[#141d2f]/90 border border-white/10 rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-xl">
        <div>
          <h3 className="text-base sm:text-lg font-black uppercase tracking-tight flex items-center gap-2">
            <AppleEmoji emoji="🔐" className="w-5 h-5" /> Control de Accesos por Módulo
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Activa o revoca módulos por usuario haciendo clic en cada chip. Los cambios aplican de inmediato.
          </p>
        </div>
        <button
          onClick={() => setShowCreate((v) => !v)}
          className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-cyan-500/20 transition-all cursor-pointer flex items-center gap-2"
        >
          <AppleEmoji emoji={showCreate ? '✕' : '➕'} className="w-4 h-4" />
          <span>{showCreate ? 'Cancelar' : 'Crear Usuario'}</span>
        </button>
      </div>

      {/* Formulario crear usuario */}
      {showCreate && (
        <form
          onSubmit={handleCreateUser}
          className="bg-[#141d2f]/95 border border-cyan-500/35 rounded-3xl p-6 space-y-5 shadow-2xl"
        >
          <h4 className="text-sm font-black uppercase tracking-wider text-cyan-300 flex items-center gap-2">
            <AppleEmoji emoji="✨" className="w-4 h-4" /> Nuevo Usuario del Sistema
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1.5">
                Nombre de Usuario
              </label>
              <input
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="ej. supervisor_qa"
                required
                className="w-full bg-[#0B0F19] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1.5">
                Contraseña Inicial
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mín. 3 caracteres"
                required
                className="w-full bg-[#0B0F19] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1.5">
                Rol
              </label>
              <select
                value={newRole}
                onChange={(e) => {
                  const r = e.target.value;
                  setNewRole(r);
                  if (r === 'ADMIN') setNewModulos(allModules.map((m) => m.id));
                }}
                className="w-full bg-[#0B0F19] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 outline-none"
              >
                <option value="USER">USER (Estándar)</option>
                <option value="ADMIN">ADMIN (Administrador)</option>
              </select>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Módulos Permitidos ({newModulos.length})
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setNewModulos(allModules.map((m) => m.id))}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-cyan-300 cursor-pointer"
                >
                  Todos
                </button>
                <button
                  type="button"
                  onClick={() => setNewModulos([...ANALYTICS_DEFAULT])}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-emerald-300 cursor-pointer"
                >
                  Solo Analítica
                </button>
                <button
                  type="button"
                  onClick={() => setNewModulos(['resumen', 'calidad', 'riesgo', 'pago'])}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-amber-300 cursor-pointer"
                >
                  Calidad &amp; Riesgo
                </button>
                <button
                  type="button"
                  onClick={() => setNewModulos([])}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-rose-300 cursor-pointer"
                >
                  Limpiar
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {allModules.map((m) => {
                const active = newModulos.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleNewModule(m.id)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                      active
                        ? 'bg-cyan-500/20 text-white border-cyan-400/60 shadow-[0_0_12px_rgba(34,211,238,0.18)]'
                        : 'bg-[#0B0F19] text-slate-500 border-white/10 hover:text-slate-300'
                    }`}
                  >
                    <AppleEmoji emoji={m.icon} className="w-3.5 h-3.5" />
                    <span>{m.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-black uppercase tracking-wider text-white cursor-pointer disabled:opacity-50"
            >
              {creating ? 'Creando...' : 'Guardar Usuario'}
            </button>
          </div>
        </form>
      )}

      {/* Lista de usuarios */}
      {loading ? (
        <div className="py-16 text-center text-xs text-cyan-300 font-black uppercase tracking-widest animate-pulse">
          Cargando usuarios y matriz de permisos...
        </div>
      ) : (
        <div className="space-y-4">
          {usuarios.map((u) => {
            const isMainAdmin = u.username.toLowerCase() === 'admin';
            const isBusy = savingId === u.id;
            return (
              <div
                key={u.id}
                className={`bg-[#141d2f]/90 border rounded-3xl p-5 sm:p-6 space-y-4 transition-all ${
                  u.activo ? 'border-white/10 hover:border-white/25' : 'border-rose-500/30 opacity-75'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-[#0B0F19] border border-white/10 flex items-center justify-center">
                      <AppleEmoji emoji={u.role === 'ADMIN' ? '🛡️' : '👤'} className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-base font-black text-white">{u.username}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${
                            u.role === 'ADMIN'
                              ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40'
                              : 'bg-purple-500/20 text-purple-300 border-purple-400/40'
                          }`}
                        >
                          {u.role}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${
                            u.activo
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                              : 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                          }`}
                        >
                          {u.activo ? 'Activo' : 'Desactivado'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {(u.modulos || []).length} de {allModules.length} módulos habilitados
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isMainAdmin && (
                      <select
                        value={u.role}
                        disabled={isBusy}
                        onChange={(e) => updateUser(u, { role: e.target.value }, `Rol de "${u.username}" cambiado`)}
                        className="bg-[#0B0F19] border border-white/15 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-white outline-none cursor-pointer"
                      >
                        <option value="USER">USER</option>
                        <option value="ADMIN">ADMIN</option>
                      </select>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => updateUser(u, { modulos: allModules.map((m) => m.id) }, `Todos los módulos asignados a "${u.username}"`)}
                      className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-cyan-300 cursor-pointer"
                    >
                      Dar Todos
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => { setPassTarget(u); setPassValue(''); }}
                      className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-[10px] font-bold text-amber-200 cursor-pointer"
                    >
                      🔑 Clave
                    </button>

                    {!isMainAdmin && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => updateUser(u, { activo: !u.activo }, `Estado de "${u.username}" actualizado`)}
                          className={`px-3 py-1.5 rounded-xl border text-[10px] font-bold cursor-pointer ${
                            u.activo
                              ? 'bg-slate-800 hover:bg-slate-700 border-white/10 text-slate-300'
                              : 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-500/40 text-emerald-200'
                          }`}
                        >
                          {u.activo ? 'Desactivar' : 'Activar'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteUser(u)}
                          className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-[10px] font-bold text-rose-300 cursor-pointer"
                        >
                          Eliminar
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Matriz de módulos por usuario */}
                <div className="pt-3 border-t border-white/10 flex flex-wrap gap-2">
                  {allModules.map((m) => {
                    const active = (u.modulos || []).includes(m.id);
                    const lockedAdminUsers = isMainAdmin && m.id === 'usuarios';
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={isBusy || lockedAdminUsers}
                        onClick={() => handleToggleUserModule(u, m.id)}
                        title={active ? `Quitar acceso a ${m.name}` : `Dar acceso a ${m.name}`}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all flex items-center gap-1.5 ${
                          lockedAdminUsers ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
                        } ${
                          active
                            ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/45 hover:bg-rose-500/15 hover:text-rose-200 hover:border-rose-400/45'
                            : 'bg-[#0B0F19]/80 text-slate-500 border-white/10 hover:text-white hover:border-cyan-400/45'
                        }`}
                      >
                        <AppleEmoji emoji={m.icon} className="w-3.5 h-3.5" />
                        <span>{m.name}</span>
                        <span className="text-[9px] font-black uppercase ml-1">
                          {active ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal cambio de contraseña */}
      {passTarget && (
        <div className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePassword}
            className="bg-[#141d2f] border border-white/15 rounded-3xl p-6 w-full max-w-sm space-y-4 shadow-2xl"
          >
            <h4 className="text-sm font-black uppercase tracking-wider text-white">
              Cambiar clave: <span className="text-cyan-300">{passTarget.username}</span>
            </h4>
            <input
              type="password"
              value={passValue}
              onChange={(e) => setPassValue(e.target.value)}
              placeholder="Nueva contraseña (mín. 3 caracteres)"
              autoFocus
              required
              className="w-full bg-[#0B0F19] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPassTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-xs font-black uppercase text-white cursor-pointer"
              >
                Actualizar Clave
              </button>
            </div>
          </form>
        </div>
      )}

      {toast.msg && (
        <div
          className={`fixed bottom-6 right-6 z-[130] px-4 py-2.5 rounded-xl shadow-2xl font-black text-xs flex items-center gap-2 ${
            toast.type === 'err' ? 'bg-rose-600 text-white' : 'bg-emerald-500 text-white'
          }`}
        >
          <AppleEmoji emoji={toast.type === 'err' ? '⚠️' : '✅'} className="w-4 h-4" />
          <span>{toast.msg}</span>
        </div>
      )}
    </div>
  );
}

