import React, { useState } from 'react';
import axios from 'axios';
import { SERVER_URL } from '../utils/apiUrl';
import { useTheme } from '../context/ThemeContext';

const Login = ({ onLogin }) => {
  const { isLight, toggleTheme } = useTheme();
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const handleCopyEmail = () => {
    navigator.clipboard.writeText('info@tok3m.com');
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 2500);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(false);
    setErrorMessage('');
    setLoading(true);

    try {
      const cleanPayload = {
        username: String(form.username).trim(),
        password: form.password,
      };

      const res = await axios.post(`${SERVER_URL}/auth/login`, cleanPayload);

      localStorage.setItem('token', res.data.token);
      localStorage.setItem('user', res.data.username || res.data.user || cleanPayload.username);
      localStorage.setItem('role', res.data.role || 'USER');
      localStorage.setItem('modulos', JSON.stringify(res.data.modulos || []));
      onLogin(res.data);
    } catch (err) {
      setError(true);
      if (err.response?.status === 502 || err.response?.status === 503) {
        setErrorMessage('El servidor de producción se está iniciando o no responde (Error 502). Reintenta en unos instantes.');
      } else if (err.response?.data?.message || err.response?.data?.error) {
        setErrorMessage(err.response.data.message || err.response.data.error);
      } else {
        setErrorMessage('Credenciales incorrectas o usuario inactivo');
      }
      console.error('Error en login:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-screen w-screen flex items-center justify-center bg-black p-6 relative overflow-hidden font-['Montserrat'] text-white">

      {/* SELECTOR DÍA / NOCHE */}
      <button
        type="button"
        onClick={toggleTheme}
        title={isLight ? 'Cambiar a Modo Noche' : 'Cambiar a Modo Día'}
        aria-label={isLight ? 'Cambiar a Modo Noche' : 'Cambiar a Modo Día'}
        className="fixed top-5 right-5 z-50 w-10 h-10 flex items-center justify-center rounded-xl bg-[#111827]/90 border border-amber-500/30 hover:border-amber-500/60 hover:scale-105 text-lg shadow-lg transition-all cursor-pointer"
      >
        <span>{isLight ? '🌙' : '☀️'}</span>
      </button>

      {/* --- MARCAS DE AGUA TIPO HUB --- */}
      <div className="fixed -right-[300px] md:-right-[400px] top-1/2 -translate-y-1/2 w-[700px] md:w-[900px] h-auto pointer-events-none opacity-[0.07] z-0 select-none rotate-6">
        <img
          src="/icons/tokem_logo_agua.png"
          alt=""
          className="w-full h-full object-contain"
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
      </div>

      <div className="hidden lg:block fixed -left-[300px] md:-left-[400px] top-1/2 -translate-y-1/2 w-[700px] md:w-[900px] h-auto pointer-events-none opacity-[0.07] z-0 select-none -rotate-6">
        <img
          src="/icons/tokem_logo_agua.png"
          alt=""
          className="w-full h-full object-contain"
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
      </div>

      {/* LOGO DE EMPRESA (Fondo Superior Centro, solo visible en escritorio) */}
      <div className="hidden lg:block absolute top-10 left-1/2 -translate-x-1/2 w-[600px] pointer-events-none opacity-[0.07] z-0 select-none">
        <img
          src={isLight ? '/Logo_BRAIN_LIGHT.png' : '/LogoTok3m.png'}
          alt=""
          className="w-full h-auto object-contain"
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
      </div>

      <div className="w-full max-w-md relative z-10 flex flex-col items-center">

        {/* CONTENEDOR DE LOGO SUPERIOR (h-32 fijos para estabilidad) */}
        <div className="relative h-32 w-full flex justify-center mb-6">
          <img
            src={isLight ? '/Logo_QA_LIGHT.png' : '/Logo_QA.png'}
            alt="TOK3M QA"
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[45%] h-[200px] w-auto object-contain brightness-110 drop-shadow-[0_0_20px_rgba(59,130,246,0.3)] z-20"
            onError={(e) => { e.currentTarget.src = '/Logo_agente.png'; }}
          />
        </div>

        {/* --- TARJETA DE LOGIN --- */}
        <div className="w-full bg-[#111827]/90 backdrop-blur-md p-10 rounded-[3.5rem] border border-gray-800 shadow-2xl relative overflow-hidden z-10">

          <form onSubmit={handleSubmit} className="space-y-6 relative z-10">

            {/* CAMPO USUARIO */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-gray-400 uppercase tracking-tight ml-2 block">
                Nombre de Usuario
              </label>
              <input
                type="text"
                placeholder="Ingrese su usuario"
                value={form.username}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck="false"
                className="w-full bg-[#0B0F19] border border-gray-800 p-5 rounded-2xl outline-none focus:border-blue-500 transition-all font-bold text-white tracking-tight"
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                required
              />
            </div>

            {/* CAMPO PASSWORD CON BOTÓN VER/OCULTAR */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-gray-400 uppercase tracking-tight ml-2 block">
                Contraseña
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={form.password}
                  className="w-full bg-[#0B0F19] border border-gray-800 p-5 pr-14 rounded-2xl outline-none focus:border-blue-500 transition-all font-bold text-white tracking-tight"
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 hover:text-blue-400 transition-colors p-2 focus:outline-none cursor-pointer"
                  title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                >
                  {showPassword ? (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="bg-red-500/10 border border-red-500/20 p-4 rounded-xl animate-pulse text-center">
                <p className="text-red-500 text-[10px] font-bold uppercase tracking-widest leading-relaxed">
                  {errorMessage || 'Credenciales incorrectas'}
                </p>
              </div>
            )}

            {/* BOTÓN Y ENLACES */}
            <div className="pt-2 flex flex-col gap-4">
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-blue-600 p-5 rounded-2xl font-bold uppercase hover:bg-blue-500 disabled:opacity-60 transition-all shadow-xl shadow-blue-500/20 text-white text-lg tracking-tight cursor-pointer"
              >
                {loading ? 'Verificando...' : 'Iniciar Sesión'}
              </button>
              <button
                type="button"
                onClick={() => setShowForgotModal(true)}
                className="text-[10px] font-bold text-gray-500 uppercase tracking-tight hover:text-white transition-colors cursor-pointer"
              >
                ¿Olvidaste tu contraseña?
              </button>
            </div>
          </form>

          {/* Decoración sutil de fondo del card */}
          <div className="absolute -right-10 -bottom-10 w-40 h-40 bg-blue-600/5 rounded-full blur-3xl pointer-events-none" />
        </div>

        <p className="text-center mt-8 text-[9px] font-bold text-gray-800 uppercase tracking-widest">
          TOK3M QA Security Protocol v3.0
        </p>
      </div>

      {/* MODAL DE RECUPERACIÓN DE CONTRASEÑA */}
      {showForgotModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-[#111827] border border-gray-800 rounded-[2.5rem] p-8 max-w-sm w-full text-center relative shadow-2xl space-y-6">

            <div className="w-16 h-16 mx-auto bg-blue-600/10 border border-blue-500/20 rounded-2xl flex items-center justify-center text-3xl">
              🔐
            </div>

            <div className="space-y-2">
              <h3 className="text-lg font-black text-white uppercase tracking-tight">Recuperación de Contraseña</h3>
              <p className="text-xs text-gray-400 leading-relaxed">
                Por protocolo de seguridad de <span className="text-blue-400 font-bold">TOK3M</span>, el restablecimiento de contraseñas es gestionado de manera centralizada por el Administrador.
              </p>
            </div>

            <div className="bg-[#0B0F19] border border-gray-800 p-4 rounded-2xl text-left space-y-2">
              <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">Contacto Administrador</span>
              <p className="text-xs font-mono font-bold text-white break-all">
                info@tok3m.com
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={handleCopyEmail}
                className="w-full bg-blue-600/10 hover:bg-blue-600 hover:text-white text-blue-400 border border-blue-500/20 py-3 rounded-xl font-bold uppercase text-xs tracking-tight transition-all cursor-pointer"
              >
                {copiedEmail ? '✓ Correo Copiado al Portapapeles' : 'Copiar Correo'}
              </button>
              <a
                href="mailto:info@tok3m.com?subject=Solicitud%20de%20restablecimiento%20de%20contrase%C3%B1a%20-%20TOK3M%20QA"
                className="w-full bg-gray-800 hover:bg-gray-700 text-gray-300 py-3 rounded-xl font-bold uppercase text-xs tracking-tight transition-all text-center"
              >
                Abrir Correo
              </a>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="text-[11px] font-bold text-gray-500 hover:text-white uppercase tracking-wider pt-2 transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>

          </div>
        </div>
      )}
    </div>
  );
};

export default Login;
