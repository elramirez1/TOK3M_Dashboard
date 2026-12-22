import React, { useState } from 'react';
import axios from 'axios';

// Detectamos la URL del servidor dinámicamente igual que en App.jsx
const SERVER_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://127.0.0.1:8000/api'
  : 'https://considerate-charm-production-d8f6.up.railway.app/api';

const Login = ({ onLogin }) => {
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await axios.post(`${SERVER_URL}/auth/login`, {
        username: user,
        password: pass
      });

      localStorage.setItem('token', res.data.token);
      localStorage.setItem('user', res.data.username || res.data.user || user);
      localStorage.setItem('role', res.data.role || 'USER');
      localStorage.setItem('modulos', JSON.stringify(res.data.modulos || []));
      onLogin(res.data);
    } catch (err) {
      console.error('Error en login:', err);
      setError('Credenciales inválidas o servidor no disponible');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0B0F19] p-6 relative overflow-hidden font-['Montserrat'] text-white">
      {/* Marcas de agua laterales estilo Brain TOK3M */}
      <div className="fixed -right-[320px] top-1/2 -translate-y-1/2 w-[780px] h-auto pointer-events-none opacity-[0.07] z-0 select-none rotate-6">
        <img src="/icons/tokem_logo_agua.png" alt="" className="w-full h-full object-contain" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
      </div>
      <div className="hidden lg:block fixed -left-[320px] top-1/2 -translate-y-1/2 w-[780px] h-auto pointer-events-none opacity-[0.07] z-0 select-none -rotate-6">
        <img src="/icons/tokem_logo_agua.png" alt="" className="w-full h-full object-contain" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
      </div>

      <div className="relative z-10 w-full max-w-md bg-[#141d2f]/90 backdrop-blur-md p-8 sm:p-10 rounded-3xl border border-white/10 shadow-[0_25px_60px_rgba(0,0,0,0.55)]">
        <div className="flex flex-col items-center mb-8">
          <img
            src="/Logo_QA.png"
            alt="TOK3M QA"
            className="h-24 w-auto object-contain mb-3 drop-shadow-[0_0_25px_rgba(34,211,238,0.2)]"
            onError={(e) => { e.currentTarget.src = '/Logo_agente.png'; }}
          />
          <span className="text-[10px] font-bold px-3 py-1 rounded-full bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 uppercase tracking-widest mb-2">
            TOK3M SUITE · QA INTELLIGENCE
          </span>
          <p className="text-gray-400 text-center text-xs uppercase tracking-widest font-semibold">
            Acceso al Panel de Auditoría
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="text-gray-400 text-[10px] font-bold uppercase tracking-widest ml-1 mb-1.5 block">
              Usuario
            </label>
            <input
              type="text"
              value={user}
              onChange={(e) => setUser(e.target.value)}
              className="w-full bg-[#0B0F19] border border-white/10 px-4 py-3.5 rounded-2xl text-sm font-semibold text-white focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/30 outline-none transition-all"
              placeholder="admin"
              required
            />
          </div>
          <div>
            <label className="text-gray-400 text-[10px] font-bold uppercase tracking-widest ml-1 mb-1.5 block">
              Contraseña
            </label>
            <input
              type="password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              className="w-full bg-[#0B0F19] border border-white/10 px-4 py-3.5 rounded-2xl text-sm font-semibold text-white focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/30 outline-none transition-all"
              placeholder="••••••••"
              required
            />
          </div>

          {error && (
            <p className="text-red-400 text-xs font-bold text-center bg-red-500/10 border border-red-500/25 py-2.5 px-3 rounded-xl">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:opacity-60 text-white font-black py-4 rounded-2xl transition-all uppercase tracking-widest text-xs shadow-[0_10px_25px_rgba(6,182,212,0.25)] active:scale-95 cursor-pointer"
          >
            {loading ? 'Verificando...' : 'Ingresar al HUB'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Login;
