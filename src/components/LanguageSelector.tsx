import React, { useState, useRef, useEffect } from 'react';
import { useLanguage, SupportedLanguage } from '../context/LanguageContext';
import { Globe, Check, ChevronDown } from 'lucide-react';

interface LanguageSelectorProps {
  variant?: 'navbar' | 'compact' | 'full';
  className?: string;
}

const languagesList: {
  code: SupportedLanguage;
  label: string;
  nativeLabel: string;
  flag: string;
}[] = [
  { code: 'pt', label: 'Português', nativeLabel: 'Português (Brasil)', flag: '🇧🇷' },
  { code: 'en', label: 'English', nativeLabel: 'English (US)', flag: '🇺🇸' },
  { code: 'es', label: 'Español', nativeLabel: 'Español', flag: '🇪🇸' },
];

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  variant = 'navbar',
  className = '',
}) => {
  const { language, setLanguage, isAutoDetected } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentOption = languagesList.find((l) => l.code === language) || languagesList[0];

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (variant === 'compact') {
    return (
      <div className={`flex items-center gap-1 bg-slate-900/90 p-1 rounded-xl border border-slate-800 shadow-lg ${className}`}>
        {languagesList.map((item) => (
          <button
            key={item.code}
            type="button"
            onClick={() => setLanguage(item.code)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              language === item.code
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            title={item.nativeLabel}
          >
            <span>{item.flag}</span>
            <span className="uppercase text-[11px]">{item.code}</span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3 sm:py-2 bg-slate-800/90 hover:bg-slate-700/90 text-slate-200 hover:text-white rounded-xl text-xs font-bold border border-slate-700/80 transition-all shadow-xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
        title={`Idioma: ${currentOption.nativeLabel} ${isAutoDetected ? '(Detectado automaticamente)' : ''}`}
      >
        <span className="text-sm">{currentOption.flag}</span>
        <span className="uppercase tracking-wider text-[11px] font-extrabold text-slate-100">
          {currentOption.code}
        </span>
        <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-48 bg-slate-800 border border-slate-700 rounded-2xl shadow-2xl p-1.5 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="px-2.5 py-1.5 mb-1 border-b border-slate-700/70">
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              <Globe className="w-3 h-3 text-indigo-400" />
              <span>Idioma / Language</span>
            </div>
            {isAutoDetected && (
              <p className="text-[9px] text-emerald-400 mt-0.5">
                ● Detectado automaticamente
              </p>
            )}
          </div>

          <div className="space-y-0.5">
            {languagesList.map((item) => {
              const isSelected = language === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => {
                    setLanguage(item.code);
                    setIsOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-slate-700/70'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base">{item.flag}</span>
                    <span className="font-medium">{item.nativeLabel}</span>
                  </div>
                  {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
