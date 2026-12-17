import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { WhatsAppIcon } from './WhatsAppSupport';
import {
  Share2,
  Copy,
  Check,
  QrCode,
  Send,
  Mail,
  Linkedin,
  Twitter,
  Globe,
  Sparkles,
  X,
} from 'lucide-react';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({ isOpen, onClose }) => {
  const { language, t } = useLanguage();
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);

  if (!isOpen) return null;

  const appUrl = typeof window !== 'undefined' ? window.location.origin : 'https://finflow.app';

  // Localized share messages
  const shareMessages = {
    pt: {
      title: 'Compartilhar & Divulgar o FinFlow',
      subtitle: 'Divulgue para amigos, clientes e grupos dentro e fora do Brasil',
      text: `🚀 Conheça o FinFlow: Sistema inteligente de gestão de contas bancárias, cartões de crédito e investimentos com leitor de extratos por IA!\n\nAcesse agora gratuitamente:\n${appUrl}`,
      copiedText: 'Link copiado com sucesso!',
      ctaWhatsApp: 'Compartilhar no WhatsApp',
      ctaTelegram: 'Enviar no Telegram',
      ctaTwitter: 'Postar no X (Twitter)',
      ctaLinkedin: 'Compartilhar no LinkedIn',
      ctaEmail: 'Enviar por E-mail',
      copyLink: 'Copiar Link',
      qrTitle: 'QR Code para Celular',
      qrSubtitle: 'Aponte a câmera do seu smartphone para abrir o app',
    },
    en: {
      title: 'Share & Promote FinFlow',
      subtitle: 'Share with friends, clients and communities worldwide',
      text: `🚀 Check out FinFlow: Smart financial management for bank accounts, credit cards & investments with AI statement reader!\n\nTry it now for free:\n${appUrl}`,
      copiedText: 'Link copied to clipboard!',
      ctaWhatsApp: 'Share on WhatsApp',
      ctaTelegram: 'Share on Telegram',
      ctaTwitter: 'Post on X (Twitter)',
      ctaLinkedin: 'Share on LinkedIn',
      ctaEmail: 'Send via Email',
      copyLink: 'Copy Link',
      qrTitle: 'Mobile QR Code',
      qrSubtitle: 'Point your phone camera to open the app instantly',
    },
    es: {
      title: 'Compartir y Difundir FinFlow',
      subtitle: 'Comparte con amigos, clientes y grupos en cualquier país',
      text: `🚀 ¡Descubre FinFlow: Gestión financiera inteligente de cuentas bancarias, tarjetas e inversiones con lector de extractos por IA!\n\nPruébalo gratis aquí:\n${appUrl}`,
      copiedText: '¡Enlace copiado al portapapeles!',
      ctaWhatsApp: 'Compartir en WhatsApp',
      ctaTelegram: 'Enviar por Telegram',
      ctaTwitter: 'Publicar en X (Twitter)',
      ctaLinkedin: 'Compartir en LinkedIn',
      ctaEmail: 'Enviar por Correo',
      copyLink: 'Copiar Enlace',
      qrTitle: 'Código QR para Móvil',
      qrSubtitle: 'Apunta la cámara de tu smartphone para abrir la app',
    },
  };

  const currentMsg = shareMessages[language] || shareMessages.pt;

  const handleCopy = () => {
    navigator.clipboard.writeText(appUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleWhatsApp = () => {
    const url = `https://wa.me/?text=${encodeURIComponent(currentMsg.text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleTelegram = () => {
    const url = `https://t.me/share/url?url=${encodeURIComponent(appUrl)}&text=${encodeURIComponent(currentMsg.text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleTwitter = () => {
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(currentMsg.text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleLinkedin = () => {
    const url = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(appUrl)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleEmail = () => {
    const subject = encodeURIComponent(
      language === 'en'
        ? 'FinFlow - Smart Financial Management with AI'
        : language === 'es'
        ? 'FinFlow - Gestión Financiera Inteligente con IA'
        : 'FinFlow - Gestão Financeira Inteligente com IA'
    );
    const body = encodeURIComponent(currentMsg.text);
    window.open(`mailto:?subject=${subject}&body=${body}`, '_blank');
  };

  // Google Charts QR Code API for instant, clean QR code rendering
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(appUrl)}&bgcolor=0f172a&color=38bdf8`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-700/80 rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl text-slate-100 relative space-y-5">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 text-sm cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 via-teal-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-emerald-950/50">
            <Share2 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/30">
                Divulgação Global
              </span>
              <span className="text-[10px] text-slate-400 flex items-center gap-1">
                <Globe className="w-3 h-3 text-indigo-400" />
                <span>PT / EN / ES</span>
              </span>
            </div>
            <h3 className="text-lg font-black text-white mt-0.5">{currentMsg.title}</h3>
            <p className="text-xs text-slate-400">{currentMsg.subtitle}</p>
          </div>
        </div>

        {/* Link Copy Box */}
        <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3 sm:p-4 space-y-2">
          <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Link Direto do Applet:
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={appUrl}
              className="bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-xl px-3 py-2.5 flex-1 focus:outline-none select-all"
            />
            <button
              onClick={handleCopy}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                copied
                  ? 'bg-emerald-600 text-white'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md'
              }`}
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copiado!' : currentMsg.copyLink}</span>
            </button>
          </div>
        </div>

        {/* Share Action Grid */}
        <div className="space-y-2">
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            Escolha onde divulgar com 1 clique:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* WhatsApp (Primary) */}
            <button
              onClick={handleWhatsApp}
              className="w-full flex items-center justify-between p-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-950/40 border border-emerald-400/40 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer sm:col-span-2"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-700/60 flex items-center justify-center">
                  <WhatsAppIcon className="w-4 h-4 text-emerald-100" />
                </div>
                <div className="text-left">
                  <div className="font-extrabold text-sm">{currentMsg.ctaWhatsApp}</div>
                  <div className="text-[10px] text-emerald-100 font-medium opacity-90">
                    Grupos, contatos & status (Brasil e Exterior)
                  </div>
                </div>
              </div>
              <span className="text-[10px] bg-emerald-700/80 px-2 py-1 rounded-lg">Popular</span>
            </button>

            {/* Telegram */}
            <button
              onClick={handleTelegram}
              className="flex items-center gap-2.5 p-2.5 rounded-xl bg-sky-950/40 hover:bg-sky-900/50 text-sky-300 border border-sky-500/30 text-xs font-bold transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              <Send className="w-4 h-4 text-sky-400" />
              <span>{currentMsg.ctaTelegram}</span>
            </button>

            {/* X / Twitter */}
            <button
              onClick={handleTwitter}
              className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-xs font-bold transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              <Twitter className="w-4 h-4 text-slate-300" />
              <span>{currentMsg.ctaTwitter}</span>
            </button>

            {/* LinkedIn */}
            <button
              onClick={handleLinkedin}
              className="flex items-center gap-2.5 p-2.5 rounded-xl bg-blue-950/40 hover:bg-blue-900/50 text-blue-300 border border-blue-500/30 text-xs font-bold transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              <Linkedin className="w-4 h-4 text-blue-400" />
              <span>{currentMsg.ctaLinkedin}</span>
            </button>

            {/* Email */}
            <button
              onClick={handleEmail}
              className="flex items-center gap-2.5 p-2.5 rounded-xl bg-purple-950/40 hover:bg-purple-900/50 text-purple-300 border border-purple-500/30 text-xs font-bold transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              <Mail className="w-4 h-4 text-purple-400" />
              <span>{currentMsg.ctaEmail}</span>
            </button>
          </div>
        </div>

        {/* QR Code Toggle */}
        <div className="pt-2 border-t border-slate-800">
          <button
            onClick={() => setShowQr(!showQr)}
            className="w-full flex items-center justify-between text-xs font-bold text-slate-400 hover:text-white transition-colors cursor-pointer p-1"
          >
            <div className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-indigo-400" />
              <span>{showQr ? 'Ocultar QR Code' : 'Gerar QR Code para celular'}</span>
            </div>
            <span className="text-[11px] text-indigo-400">
              {showQr ? '▲ Fechar' : '▼ Exibir'}
            </span>
          </button>

          {showQr && (
            <div className="mt-3 p-4 bg-slate-950 rounded-2xl border border-slate-800 flex flex-col items-center text-center animate-in fade-in duration-150">
              <img
                src={qrCodeUrl}
                alt="QR Code FinFlow"
                className="w-40 h-40 rounded-xl border border-slate-700 p-2 bg-slate-900"
              />
              <p className="text-xs font-bold text-slate-200 mt-2">{currentMsg.qrTitle}</p>
              <p className="text-[11px] text-slate-400 mt-0.5">{currentMsg.qrSubtitle}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
