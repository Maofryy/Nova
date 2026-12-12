import {
  BookOpen,
  ChevronLeft,
  Clapperboard,
  FlaskConical,
  Flame,
  FileText,
  Puzzle,
  Settings as SettingsIcon,
  X,
} from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useId, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { ModuleType } from '../db/types';
import { useStore } from '../hooks/store';

// ---------- Logo ----------

export function LogoMark({ size = 26 }: { size?: number }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3df0a6" />
          <stop offset="0.5" stopColor="#2cd3e0" />
          <stop offset="1" stopColor="#7b8cff" />
        </linearGradient>
      </defs>
      <path d="M32 4 56 18v28L32 60 8 46V18z" fill="none" stroke={`url(#${id})`} strokeWidth="5" strokeLinejoin="round" />
      <path d="M32 16l4.5 11.5L48 32l-11.5 4.5L32 48l-4.5-11.5L16 32l11.5-4.5z" fill={`url(#${id})`} />
    </svg>
  );
}

// ---------- Top bar ----------

export function TopBar({ title, back }: { title?: string; back?: boolean | string }) {
  const { streak, level } = useStore();
  const navigate = useNavigate();
  return (
    <header className="topbar">
      {back ? (
        <button
          className="icon-btn"
          aria-label="Retour"
          onClick={() => (typeof back === 'string' ? navigate(back) : navigate(-1))}
        >
          <ChevronLeft size={20} />
        </button>
      ) : title ? null : (
        <div className="logo">
          <span className="logo-mark">
            <LogoMark />
          </span>
          Nova
        </div>
      )}
      {title && <h2 className="ellipsis grow">{title}</h2>}
      {!title && <div className="spacer" />}
      <span className="hud-stat flame" title="Série">
        <Flame size={16} strokeWidth={2.4} /> {streak.current}
      </span>
      <span className="hud-stat xp" title={`Niveau ${level.level} · ${level.name}`}>
        NV {level.level}
      </span>
      {!back && (
        <Link to="/reglages" className="icon-btn" aria-label="Référentiel et réglages">
          <SettingsIcon size={18} />
        </Link>
      )}
    </header>
  );
}

// ---------- Progress ----------

export function Bar({
  value,
  variant,
  size,
  segmented,
}: {
  value: number;
  variant?: 'xp' | 'flame';
  size?: 'thin' | 'thick';
  segmented?: boolean;
}) {
  const w = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div
      className={['bar', variant, size, segmented ? 'segmented' : ''].filter(Boolean).join(' ')}
      role="progressbar"
      aria-valuenow={Math.round(w)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span style={{ width: `${w}%` }} />
    </div>
  );
}

const RING_GRADIENTS = {
  primary: ['#3df0a6', '#2cd3e0', '#4fa3ff'],
  xp: ['#4f8bff', '#8b6cff', '#b06cff'],
  flame: ['#ffb547', '#ff8a5c', '#ff6b8a'],
} as const;

const RING_GLOW = {
  primary: 'rgba(44,211,224,.65)',
  xp: 'rgba(124,108,255,.7)',
  flame: 'rgba(255,138,92,.65)',
} as const;

export function Ring({
  value,
  size = 64,
  stroke = 6,
  gradient = 'primary',
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  gradient?: keyof typeof RING_GRADIENTS;
  children?: ReactNode;
}) {
  const id = useId();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  const [a, b, d] = RING_GRADIENTS[gradient];
  return (
    <div className="ring-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)', overflow: 'visible' }} aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor={a} />
            <stop offset="0.5" stopColor={b} />
            <stop offset="1" stopColor={d} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,.12)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{
            transition: 'stroke-dashoffset 0.6s cubic-bezier(.2,.8,.2,1)',
            filter: v > 0 ? `drop-shadow(0 0 ${Math.max(4, stroke * 0.8)}px ${RING_GLOW[gradient]})` : undefined,
          }}
        />
      </svg>
      {children && <div className="ring-center">{children}</div>}
    </div>
  );
}

// ---------- Module type ----------

export const TYPE_LABEL: Record<ModuleType, string> = {
  cours: 'Cours',
  lab: 'Lab',
  doc: 'Documentation',
  video: 'Vidéo',
  autre: 'Autre',
};

export function TypeIcon({ type, size = 17 }: { type: ModuleType; size?: number }) {
  const Icon = { cours: BookOpen, lab: FlaskConical, doc: FileText, video: Clapperboard, autre: Puzzle }[type];
  return <Icon size={size} />;
}

// ---------- Sheet ----------

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" />
        {title && (
          <div className="sheet-head">
            <h2>{title}</h2>
            <button className="icon-btn sm" onClick={onClose} aria-label="Fermer">
              <X size={16} />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

// ---------- Toast ----------

interface ToastState {
  id: number;
  message: ReactNode;
}

const ToastContext = createContext<(message: ReactNode) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const show = useCallback((message: ReactNode) => {
    const id = Date.now();
    setToast({ id, message });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 3200);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <div className="toast-wrap" role="status" aria-live="polite">
          <div className="toast" key={toast.id}>
            {toast.message}
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

// ---------- Confetti ----------

export function Confetti({ count = 60 }: { count?: number }) {
  const colors = ['#3df0a6', '#2cd3e0', '#4fa3ff', '#8b6cff', '#ff6b8a', '#ffb547', '#ffffff'];
  return (
    <div className="confetti" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${(i * 37) % 100}%`,
            background: colors[i % colors.length],
            animationDelay: `${(i % 12) * 0.06}s`,
            animationDuration: `${1.4 + ((i * 7) % 10) / 10}s`,
            transform: `rotate(${(i * 47) % 360}deg)`,
          }}
        />
      ))}
    </div>
  );
}

// ---------- Field ----------

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="dim tiny">{hint}</small>}
    </label>
  );
}

export function Empty({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="empty">
      {icon}
      {children}
    </div>
  );
}
