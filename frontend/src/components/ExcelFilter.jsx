import React, { useState, useEffect, useRef } from 'react';

const ExcelFilter = ({ label, options = [], selected = [], onChange, onToggle, onClear, align = 'left' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const dropdownRef = useRef(null);

  // Cerrar al hacer clic fuera del dropdown de forma confiable
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
        setSearchTerm('');
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Manejador unificado de selección individual compatible con onChange y onToggle
  const handleToggle = (opt) => {
    if (onToggle) {
      onToggle(opt);
    } else if (onChange) {
      if (selected.includes(opt)) {
        onChange(selected.filter(item => item !== opt));
      } else {
        onChange([...selected, opt]);
      }
    }
  };

  // Manejador unificado de limpiar selección
  const handleClear = () => {
    if (onClear) {
      onClear();
    } else if (onChange) {
      onChange([]);
    }
  };

  // Filtrar opciones según búsqueda
  const safeOptions = Array.isArray(options) ? options : [];
  const safeSelected = Array.isArray(selected) ? selected : [];

  const filteredOptions = safeOptions.filter(opt => 
    opt && opt.toString().toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Seleccionar o deseleccionar todos los elementos filtrados
  const handleToggleAllVisible = () => {
    if (!onChange) return;
    const allFilteredSelected = filteredOptions.length > 0 && filteredOptions.every(opt => safeSelected.includes(opt));
    if (allFilteredSelected) {
      onChange(safeSelected.filter(item => !filteredOptions.includes(item)));
    } else {
      const newSel = Array.from(new Set([...safeSelected, ...filteredOptions]));
      onChange(newSel);
    }
  };

  return (
    <div 
      className={`relative inline-block text-left w-full transition-all ${isOpen ? 'z-[70]' : 'z-20'}`} 
      ref={dropdownRef}
    >
      <div>
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`w-full px-3.5 h-10 rounded-xl text-[10px] sm:text-[11px] font-bold border transition-all cursor-pointer flex items-center justify-between gap-2 shadow-sm ${
            safeSelected.length > 0 
            ? 'bg-cyan-600/90 border-cyan-400 text-white shadow-[0_0_16px_rgba(34,211,238,0.22)]' 
            : 'bg-[#0B0F19] border-white/10 text-gray-300 hover:border-cyan-400/50 hover:text-white'
          }`}
          title={`${label}: ${safeSelected.length > 0 ? safeSelected.join(', ') : 'Todos'}`}
        >
          <span className="truncate">
            {label} {safeSelected.length > 0 && `(${safeSelected.length})`}
          </span>
          <span className="text-[8px] opacity-70 shrink-0 ml-1">{isOpen ? '▲' : '▼'}</span>
        </button>
      </div>

      {isOpen && (
        <div 
          className={`absolute top-full z-[100] mt-2 w-72 sm:w-80 bg-[#141d2f]/95 backdrop-blur-xl border border-white/15 rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.85)] overflow-hidden animate-in fade-in zoom-in-95 duration-150 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {/* CABECERA CON BOTONES SELECCIONAR / LIMPIAR */}
          <div className="p-3 border-b border-white/10 flex justify-between items-center bg-[#0B0F19]/90">
            <span className="text-[9px] font-black text-gray-400 uppercase px-2 tracking-wider truncate">
              {label} {safeSelected.length > 0 && `(${safeSelected.length}/${safeOptions.length})`}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {filteredOptions.length > 0 && onChange && (
                <button 
                  type="button"
                  onClick={handleToggleAllVisible}
                  className="text-[9px] font-black text-blue-400 hover:text-blue-300 px-2 py-1 rounded bg-blue-500/10 hover:bg-blue-500/20 cursor-pointer transition-colors"
                >
                  {filteredOptions.every(opt => safeSelected.includes(opt)) ? 'DESELECCIONAR' : 'TODOS'}
                </button>
              )}
              {safeSelected.length > 0 && (
                <button 
                  type="button"
                  onClick={(e) => { e.stopPropagation(); handleClear(); }}
                  className="text-[9px] font-black text-red-400 hover:text-red-300 px-2 py-1 rounded bg-red-500/10 hover:bg-red-500/20 cursor-pointer transition-colors"
                >
                  LIMPIAR
                </button>
              )}
            </div>
          </div>

          {/* BARRA DE BÚSQUEDA TIPO EXCEL */}
          <div className="p-2.5 bg-[#0B0F19]/60 border-b border-white/10">
            <input
              type="text"
              placeholder={`Buscar ${label.toLowerCase()}...`}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-[#0B0F19] border border-white/10 rounded-xl px-3 py-2 text-[11px] text-white placeholder-gray-500 focus:outline-none focus:border-cyan-400 transition-colors"
              autoFocus
            />
          </div>

          {/* LISTA DE OPCIONES FILTRADAS */}
          <div className="max-h-64 overflow-y-auto custom-scrollbar bg-[#141d2f] divide-y divide-white/5">
            {filteredOptions.length > 0 ? (
              filteredOptions.map((opt) => {
                const isChecked = safeSelected.includes(opt);
                return (
                  <label
                    key={opt}
                    className={`flex items-center px-4 py-2.5 hover:bg-white/5 transition-colors cursor-pointer group ${
                      isChecked ? 'bg-cyan-500/10' : ''
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => handleToggle(opt)}
                      className="hidden"
                    />
                    <div className={`w-4 h-4 rounded border flex items-center justify-center mr-3 shrink-0 transition-all ${
                      isChecked 
                        ? 'bg-blue-500 border-blue-400 shadow-[0_0_8px_rgba(59,130,246,0.5)]' 
                        : 'border-gray-600 group-hover:border-gray-400 bg-[#0B0F19]'
                    }`}>
                      {isChecked && <span className="text-[10px] text-white font-black leading-none">✓</span>}
                    </div>
                    <span className={`text-[11px] font-bold whitespace-normal break-words leading-snug ${
                      isChecked ? 'text-white' : 'text-gray-300 group-hover:text-white'
                    }`}>
                      {opt}
                    </span>
                  </label>
                );
              })
            ) : (
              <div className="px-4 py-6 text-center text-gray-500 text-[10px] font-bold uppercase tracking-wider">
                No se encontraron resultados
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ExcelFilter;
