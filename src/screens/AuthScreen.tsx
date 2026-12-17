import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Monitor,
  Moon,
  ShieldAlert,
  Sun,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import { isOfficialGmailAddress, normalizeEmailAddress } from '../core/emailPolicy';
import { isElectronRuntime } from '../core/platform';
import { useTheme } from '../core/theme';
import type { LanguageCode, ThemeMode } from '../core/types';
import { useI18n } from '../i18n';
import { SUPPORTED_LANGUAGES } from '../i18n/types';
import type { FirebaseConnectionStatus } from '../services/firebase/config';
import { BrandLogo } from '../components/BrandLogo';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useWindowTitlebarActive } from '../components/WindowTitlebar';
import { DesktopDownloadScreen } from './DesktopDownloadScreen';

export type AuthViewMode = 'signin' | 'signup' | 'reset';

interface AuthScreenProps {
  signingIn: boolean;
  authError: string | null;
  disabledAccount: boolean;
  connectionStatus: FirebaseConnectionStatus;
  isOnline: boolean;
  maintenanceActive?: boolean;
  onGoogleSignIn: () => void | Promise<void>;
  onCancelGoogleSignIn?: () => void;
  onEmailSignIn: (email: string, password: string) => Promise<boolean>;
  onEmailSignUp: (
    fullName: string,
    email: string,
    password: string
  ) => Promise<{ ok: boolean; verificationRequired?: boolean; email?: string }>;
  onResetPassword: (email: string) => Promise<boolean>;
  onClearAuthError: () => void;
}

interface PasswordStrengthResult {
  score: 1 | 2 | 3 | 4;
  labelKey: 'strengthWeak' | 'strengthFair' | 'strengthGood' | 'strengthStrong';
  barColor: string;
  textColor: string;
}

function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  let points = 0;
  if (password.length >= 6) points += 1;
  if (password.length >= 10) points += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points += 1;
  if (/[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password)) {
    points += 1;
  } else if (/[0-9]/.test(password) || /[^A-Za-z0-9]/.test(password)) {
    points += 0.5;
  }

  const rounded = Math.max(1, Math.min(4, Math.round(points))) as 1 | 2 | 3 | 4;
  if (rounded === 1) {
    return {
      score: 1,
      labelKey: 'strengthWeak',
      barColor: 'bg-rose-500',
      textColor: 'text-rose-600 dark:text-rose-400',
    };
  }
  if (rounded === 2) {
    return {
      score: 2,
      labelKey: 'strengthFair',
      barColor: 'bg-amber-500',
      textColor: 'text-amber-600 dark:text-amber-400',
    };
  }
  if (rounded === 3) {
    return {
      score: 3,
      labelKey: 'strengthGood',
      barColor: 'bg-sky-500',
      textColor: 'text-sky-600 dark:text-sky-400',
    };
  }
  return {
    score: 4,
    labelKey: 'strengthStrong',
    barColor: 'bg-emerald-500',
    textColor: 'text-emerald-600 dark:text-emerald-400',
  };
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.86Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.4v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.39 14.33a7.2 7.2 0 0 1 0-4.66V6.58H1.4a12 12 0 0 0 0 10.84l3.99-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.4 6.58l3.99 3.09A7.16 7.16 0 0 1 12 4.75Z"
      />
    </svg>
  );
}

interface InteractiveCursorBackdropProps {
  theme: ThemeMode;
  cardRef: React.RefObject<HTMLDivElement | null>;
  sheenRef: React.RefObject<HTMLDivElement | null>;
}

function InteractiveCursorBackdrop({ theme, cardRef, sheenRef }: InteractiveCursorBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const state = {
      targetX: width * 0.5,
      targetY: height * 0.44,
      currentX: width * 0.5,
      currentY: height * 0.44,
      lastPointerTime: 0,
      hasMovedPointer: false,
      activeStrength: 0.45,
      targetStrength: 0.45,
      rafId: 0,
      startTime: performance.now(),
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!state.hasMovedPointer) {
        state.targetX = width * 0.5;
        state.targetY = height * 0.44;
        state.currentX = width * 0.5;
        state.currentY = height * 0.44;
      }
    };

    resize();

    const handlePointerMove = (e: PointerEvent) => {
      state.targetX = e.clientX;
      state.targetY = e.clientY;
      state.hasMovedPointer = true;
      state.lastPointerTime = performance.now();
      state.targetStrength = 1;
    };

    const handlePointerLeave = () => {
      state.targetStrength = 0.45;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        state.targetX = e.touches[0].clientX;
        state.targetY = e.touches[0].clientY;
        state.hasMovedPointer = true;
        state.lastPointerTime = performance.now();
        state.targetStrength = 0.9;
      }
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave);
    window.addEventListener('touchmove', handleTouchMove, { passive: true });

    const drawStaticFrame = () => {
      ctx.clearRect(0, 0, width, height);
      const isDark = theme === 'dark';
      const spacing = width < 640 ? 32 : 38;
      const cx = width * 0.5;
      const cy = height * 0.42;
      const haloRadius = Math.max(width, height) * 0.45;

      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, haloRadius);
      if (isDark) {
        grad.addColorStop(0, 'rgba(245, 158, 11, 0.14)');
        grad.addColorStop(0.5, 'rgba(30, 41, 59, 0.14)');
        grad.addColorStop(1, 'rgba(9, 12, 18, 0)');
      } else {
        grad.addColorStop(0, 'rgba(245, 158, 11, 0.13)');
        grad.addColorStop(0.55, 'rgba(217, 119, 6, 0.04)');
        grad.addColorStop(1, 'rgba(250, 249, 246, 0)');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(100, 116, 139, 0.16)';
      for (let gx = (width % spacing) * 0.5; gx < width; gx += spacing) {
        for (let gy = (height % spacing) * 0.5; gy < height; gy += spacing) {
          ctx.beginPath();
          ctx.arc(gx, gy, 1.25, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    if (prefersReducedMotion) {
      drawStaticFrame();
      return () => {
        window.removeEventListener('resize', resize);
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerleave', handlePointerLeave);
        window.removeEventListener('touchmove', handleTouchMove);
      };
    }

    const renderFrame = (now: number) => {
      const elapsed = (now - state.startTime) * 0.001;

      // Ambient gentle orbital focus when idle or before first pointer move
      const idleDuration = now - state.lastPointerTime;
      if (!state.hasMovedPointer || idleDuration > 4500) {
        const orbitRadiusX = Math.min(width * 0.18, 180);
        const orbitRadiusY = Math.min(height * 0.12, 110);
        state.targetX = width * 0.5 + Math.cos(elapsed * 0.55) * orbitRadiusX;
        state.targetY = height * 0.45 + Math.sin(elapsed * 0.72) * orbitRadiusY;
        state.targetStrength = 0.62;
      }

      // Smooth exponential damping
      state.currentX += (state.targetX - state.currentX) * 0.12;
      state.currentY += (state.targetY - state.currentY) * 0.12;
      state.activeStrength += (state.targetStrength - state.activeStrength) * 0.08;

      // Update reactive card sheen via GPU transform without triggering React state updates
      if (cardRef.current && sheenRef.current) {
        const rect = cardRef.current.getBoundingClientRect();
        const relX = state.currentX - rect.left - 160;
        const relY = state.currentY - rect.top - 160;
        sheenRef.current.style.transform = `translate3d(${relX.toFixed(1)}px, ${relY.toFixed(1)}px, 0)`;
        sheenRef.current.style.opacity = String(Math.min(1, state.activeStrength * 0.9));
      }

      ctx.clearRect(0, 0, width, height);

      const isDark = theme === 'dark';
      const cx = state.currentX;
      const cy = state.currentY;
      const influenceRadius = width < 640 ? 190 : 255;
      const spotlightRadius = width < 640 ? 310 : 440;

      // Primary cursor-following spotlight gradient
      const spotGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, spotlightRadius);
      if (isDark) {
        spotGrad.addColorStop(0, `rgba(245, 158, 11, ${(0.22 * state.activeStrength).toFixed(3)})`);
        spotGrad.addColorStop(0.38, `rgba(56, 189, 248, ${(0.07 * state.activeStrength).toFixed(3)})`);
        spotGrad.addColorStop(1, 'rgba(9, 12, 18, 0)');
      } else {
        spotGrad.addColorStop(0, `rgba(245, 158, 11, ${(0.18 * state.activeStrength).toFixed(3)})`);
        spotGrad.addColorStop(0.42, `rgba(217, 119, 6, ${(0.06 * state.activeStrength).toFixed(3)})`);
        spotGrad.addColorStop(1, 'rgba(250, 249, 246, 0)');
      }
      ctx.fillStyle = spotGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle architectural counter-glow for depth
      const counterX = width - cx * 0.45;
      const counterY = height - cy * 0.45;
      const counterGrad = ctx.createRadialGradient(
        counterX,
        counterY,
        0,
        counterX,
        counterY,
        spotlightRadius * 0.8
      );
      if (isDark) {
        counterGrad.addColorStop(0, 'rgba(59, 130, 246, 0.08)');
        counterGrad.addColorStop(1, 'rgba(9, 12, 18, 0)');
      } else {
        counterGrad.addColorStop(0, 'rgba(15, 23, 42, 0.04)');
        counterGrad.addColorStop(1, 'rgba(250, 249, 246, 0)');
      }
      ctx.fillStyle = counterGrad;
      ctx.fillRect(0, 0, width, height);

      // Precision interactive geometric dot & magnetic vector lattice
      const spacing = width < 640 ? 34 : 40;
      const offsetX = (width % spacing) * 0.5;
      const offsetY = (height % spacing) * 0.5;
      const cols = Math.ceil(width / spacing) + 1;
      const rows = Math.ceil(height / spacing) + 1;

      const activeNodes: Array<{ x: number; y: number; prox: number; col: number; row: number }> = [];

      for (let r = 0; r < rows; r++) {
        const baseY = offsetY + r * spacing;
        for (let c = 0; c < cols; c++) {
          const baseX = offsetX + c * spacing;
          const dx = cx - baseX;
          const dy = cy - baseY;
          const dist = Math.hypot(dx, dy);

          if (dist < influenceRadius) {
            const prox = (1 - dist / influenceRadius) * state.activeStrength;
            const pull = Math.sin(prox * Math.PI * 0.5) * 11;
            const invDist = dist > 0.001 ? 1 / dist : 0;
            const px = baseX + dx * invDist * pull;
            const py = baseY + dy * invDist * pull;
            activeNodes.push({ x: px, y: py, prox, col: c, row: r });
          } else {
            // Crisp quiet grid dot
            ctx.fillStyle = isDark
              ? 'rgba(148, 163, 184, 0.14)'
              : 'rgba(100, 116, 139, 0.14)';
            ctx.beginPath();
            ctx.arc(baseX, baseY, 1.15, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Connect nearby illuminated grid neighbors with precision hairlines
      ctx.lineWidth = 1;
      for (let i = 0; i < activeNodes.length; i++) {
        const a = activeNodes[i];
        for (let j = i + 1; j < activeNodes.length; j++) {
          const b = activeNodes[j];
          const gridDist = Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
          if (gridDist === 1 || (Math.abs(a.col - b.col) === 1 && Math.abs(a.row - b.row) === 1)) {
            const alpha = Math.min(a.prox, b.prox) * (isDark ? 0.34 : 0.28);
            if (alpha > 0.02) {
              ctx.strokeStyle = isDark
                ? `rgba(245, 158, 11, ${alpha.toFixed(3)})`
                : `rgba(217, 119, 6, ${alpha.toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
          }
        }
      }

      // Draw illuminated magnetic nodes + faint vector rays toward cursor core
      for (let i = 0; i < activeNodes.length; i++) {
        const node = activeNodes[i];
        const radius = 1.2 + node.prox * 2.1;
        const alpha = 0.18 + node.prox * 0.72;
        ctx.fillStyle = isDark
          ? `rgba(251, 191, 36, ${alpha.toFixed(3)})`
          : `rgba(217, 119, 6, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(node.x, node.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle crosshair ring around the smoothed cursor focus
      if (state.hasMovedPointer && idleDuration < 4500) {
        ctx.strokeStyle = isDark
          ? `rgba(245, 158, 11, ${(0.22 * state.activeStrength).toFixed(3)})`
          : `rgba(217, 119, 6, ${(0.2 * state.activeStrength).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, 20, 0, Math.PI * 2);
        ctx.stroke();
      }

      state.rafId = window.requestAnimationFrame(renderFrame);
    };

    state.rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(state.rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('touchmove', handleTouchMove);
    };
  }, [cardRef, sheenRef, theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0"
    />
  );
}

export function AuthScreen({
  signingIn,
  authError,
  disabledAccount,
  connectionStatus,
  isOnline,
  maintenanceActive = false,
  onGoogleSignIn,
  onCancelGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onResetPassword,
  onClearAuthError,
}: AuthScreenProps) {
  const { t, language, setLanguage } = useI18n();
  const { theme, setTheme } = useTheme();

  const [mode, setMode] = useState<AuthViewMode>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetSentEmail, setResetSentEmail] = useState<string | null>(null);
  const [verificationSentEmail, setVerificationSentEmail] = useState<string | null>(null);
  const [shakeCount, setShakeCount] = useState(0);
  const [desktopModalOpen, setDesktopModalOpen] = useState(false);
  const isElectron = isElectronRuntime();
  const titlebarActive = useWindowTitlebarActive();

  useEffect(() => {
    if (!desktopModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDesktopModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [desktopModalOpen]);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const passwordsMatch =
    confirmPassword.length > 0 && password.length > 0 && password === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const displayedError = localError || authError;

  const triggerValidationError = (msg: string) => {
    setLocalError(msg);
    setShakeCount((c) => c + 1);
  };

  const switchMode = (next: AuthViewMode) => {
    setMode(next);
    setLocalError(null);
    setResetSentEmail(null);
    setVerificationSentEmail(null);
    onClearAuthError();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearAuthError();
    setResetSentEmail(null);
    setVerificationSentEmail(null);

    const trimmedEmail = normalizeEmailAddress(email);
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (mode === 'reset') {
      if (!emailPattern.test(trimmedEmail)) {
        triggerValidationError(t.auth.validationEmailInvalid);
        return;
      }
      if (!isOfficialGmailAddress(trimmedEmail)) {
        triggerValidationError(t.auth.validationGmailOnly);
        return;
      }
      const ok = await onResetPassword(trimmedEmail);
      if (ok) {
        setResetSentEmail(trimmedEmail);
      } else {
        setShakeCount((c) => c + 1);
      }
      return;
    }

    if (mode === 'signup') {
      if (fullName.trim().length < 2) {
        triggerValidationError(t.auth.validationNameRequired);
        return;
      }
      if (!emailPattern.test(trimmedEmail)) {
        triggerValidationError(t.auth.validationEmailInvalid);
        return;
      }
      if (!isOfficialGmailAddress(trimmedEmail)) {
        triggerValidationError(t.auth.validationGmailOnly);
        return;
      }
      if (password.length < 6) {
        triggerValidationError(t.auth.validationPasswordMin);
        return;
      }
      if (password !== confirmPassword) {
        triggerValidationError(t.auth.validationPasswordMismatch);
        return;
      }
      const res = await onEmailSignUp(fullName.trim(), trimmedEmail, password);
      if (!res.ok) {
        setShakeCount((c) => c + 1);
      } else if (res.verificationRequired) {
        setMode('signin');
        setPassword('');
        setConfirmPassword('');
        setVerificationSentEmail(res.email || trimmedEmail);
      }
      return;
    }

    // Sign In
    if (!emailPattern.test(trimmedEmail)) {
      triggerValidationError(t.auth.validationEmailInvalid);
      return;
    }
    if (!isOfficialGmailAddress(trimmedEmail)) {
      triggerValidationError(t.auth.validationGmailOnly);
      return;
    }
    if (password.length < 6) {
      triggerValidationError(t.auth.validationPasswordMin);
      return;
    }
    const ok = await onEmailSignIn(trimmedEmail, password);
    if (!ok) {
      setShakeCount((c) => c + 1);
    }
  };

  const headerTitle =
    mode === 'signup'
      ? t.auth.signUpTitle
      : mode === 'reset'
        ? t.auth.resetTitle
        : t.auth.title;
  const headerSubtitle =
    mode === 'signup'
      ? t.auth.signUpSubtitle
      : mode === 'reset'
        ? t.auth.resetSubtitle
        : t.auth.subtitle;

  return (
    <div className="relative min-h-[calc(100dvh-var(--window-header-height,0px))] flex flex-col overflow-x-clip bg-[#FAF9F6] dark:bg-[#090C12] text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <InteractiveCursorBackdrop theme={theme} cardRef={cardRef} sheenRef={sheenRef} />

      {/* Minimal Top Utility Bar */}
      <header className="relative z-20 h-14 sm:h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
        <div className="flex items-center min-w-0">
          <BrandLogo variant="wordmark" size="sm" />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isOnline && (
            <span
              title={t.app.offlineSavedLocally}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 rounded-lg border border-amber-200 dark:border-amber-800/80 bg-amber-50/90 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-xs font-medium whitespace-nowrap"
            >
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">{t.app.offlineModeLabel}</span>
            </span>
          )}

          {/* Language Selector */}
          <div className="relative inline-flex items-center">
            <Globe className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 absolute start-2.5 pointer-events-none" />
            <select
              aria-label={t.nav.languageLabel}
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="min-h-[36px] ps-7 pe-2.5 py-1 text-xs font-semibold uppercase rounded-lg border border-slate-200 dark:border-slate-700/90 bg-white/85 dark:bg-slate-900/85 backdrop-blur-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500 transition-colors"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.code.toUpperCase()}
                </option>
              ))}
            </select>
          </div>

          {!titlebarActive && (
            <>
              {/* Mobile Light/Dark Toggle */}
              <button
                type="button"
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                aria-label={theme === 'dark' ? t.settings.themeLight : t.settings.themeDark}
                className="sm:hidden min-h-[36px] min-w-[36px] p-2 rounded-lg border border-slate-200 dark:border-slate-700/90 bg-white/85 dark:bg-slate-900/85 backdrop-blur-sm text-slate-700 dark:text-amber-400 flex items-center justify-center transition-colors"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {/* Tablet / Laptop Segmented Light/Dark Switch */}
              <div className="hidden sm:inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700/90 bg-white/85 dark:bg-slate-900/85 backdrop-blur-sm p-0.5">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  aria-label={t.settings.themeLight}
                  aria-pressed={theme === 'light'}
                  className={`min-h-[30px] px-2 rounded-md flex items-center gap-1.5 text-xs font-medium transition-colors ${
                    theme === 'light'
                      ? 'bg-amber-500 text-slate-950 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden lg:inline">{t.settings.themeLight}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  aria-label={t.settings.themeDark}
                  aria-pressed={theme === 'dark'}
                  className={`min-h-[30px] px-2 rounded-md flex items-center gap-1.5 text-xs font-medium transition-colors ${
                    theme === 'dark'
                      ? 'bg-slate-800 text-amber-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden lg:inline">{t.settings.themeDark}</span>
                </button>
              </div>
            </>
          )}

          {!isElectron && (
            <button
              type="button"
              onClick={() => setDesktopModalOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 sm:px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700/90 bg-white/85 dark:bg-slate-900/85 backdrop-blur-sm hover:border-amber-400 text-slate-800 dark:text-slate-200 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Monitor className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span className="hidden sm:inline">{t.desktopDownload.authModalBtn}</span>
            </button>
          )}

          <PWAInstallButton compact />
        </div>
      </header>

      {/* Centered Login / Sign Up Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-6 sm:px-6 sm:py-10">
        <motion.div
          ref={cardRef}
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-[448px] rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white/92 dark:bg-[#111622]/92 backdrop-blur-xl shadow-[0_24px_64px_-24px_rgba(15,23,42,0.18)] dark:shadow-[0_28px_72px_-20px_rgba(0,0,0,0.65)] overflow-hidden"
        >
          {/* Reactive cursor sheen inside card */}
          <div
            ref={sheenRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 w-80 h-80 rounded-full bg-amber-500/10 dark:bg-amber-400/12 blur-3xl opacity-0 transition-opacity duration-300 will-change-transform"
          />

          {/* Top structural accent rule */}
          <div
            aria-hidden="true"
            className="h-1 w-full bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500"
          />

          <div className="relative p-5 sm:p-8 space-y-5">
            {/* Brand icon + Dynamic Title & Subtitle */}
            <div className="space-y-2.5 text-center">
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.06, duration: 0.28 }}
                className="flex justify-center"
              >
                <div className="w-11 h-11 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/90 flex items-center justify-center shadow-xs">
                  <BrandLogo variant="icon" size="sm" />
                </div>
              </motion.div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={mode}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-1"
                >
                  <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-slate-950 dark:text-white">
                    {headerTitle}
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-sm mx-auto">
                    {headerSubtitle}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Spring Tab Switcher (Sign In / Create Account) */}
            {mode !== 'reset' ? (
              <div
                role="tablist"
                aria-label={t.auth.title}
                className="relative grid grid-cols-2 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800"
              >
                {(['signin', 'signup'] as const).map((tab) => {
                  const isActive = mode === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => switchMode(tab)}
                      className={`relative z-10 min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
                        isActive
                          ? 'text-slate-950 dark:text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="auth-mode-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 -z-10 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700 shadow-xs"
                        />
                      )}
                      <span>{tab === 'signin' ? t.auth.signInTab : t.auth.signUpTab}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center justify-start">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180 shrink-0" />
                  <span>{t.auth.backToSignIn}</span>
                </button>
              </div>
            )}

            {/* Status / Error / Reset Banners */}
            <AnimatePresence initial={false}>
              {maintenanceActive && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/35 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5 text-start">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                    <div className="space-y-0.5">
                      <p className="font-semibold">{t.maintenance.kicker}</p>
                      <p>{t.maintenance.adminOnlyNote}</p>
                    </div>
                  </div>
                </motion.div>
              )}

              {disabledAccount && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5 text-start">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                    <div className="space-y-0.5">
                      <p className="font-semibold">{t.auth.disabledAccountTitle}</p>
                      <p>{t.auth.disabledAccountBody}</p>
                    </div>
                  </div>
                </motion.div>
              )}

              {(!isOnline || connectionStatus.offline) && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/35 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5 text-start">
                    <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                    <div className="space-y-0.5">
                      <p className="font-semibold">{t.auth.offlineFirstLoginTitle}</p>
                      <p>{t.auth.offlineFirstLoginBody}</p>
                    </div>
                  </div>
                </motion.div>
              )}

              {displayedError && (
                <motion.div
                  initial={{ opacity: 0, y: -4, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: 'auto' }}
                  exit={{ opacity: 0, y: -4, height: 0 }}
                  className="overflow-hidden"
                >
                  <div
                    role="alert"
                    className="p-3 rounded-xl border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5 text-start"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                    <div className="space-y-0.5">
                      <p className="font-semibold">{t.auth.authErrorTitle}</p>
                      <p>{displayedError}</p>
                    </div>
                  </div>
                </motion.div>
              )}

              {resetSentEmail && mode === 'reset' && (
                <motion.div
                  initial={{ opacity: 0, y: -4, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: 'auto' }}
                  exit={{ opacity: 0, y: -4, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2.5 text-start">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                    <div className="space-y-0.5">
                      <p className="font-semibold">{t.auth.resetSentTitle}</p>
                      <p>{t.auth.resetSentBody}</p>
                    </div>
                  </div>
                </motion.div>
              )}

              {verificationSentEmail && mode === 'signin' && (
                <motion.div
                  initial={{ opacity: 0, y: -4, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: 'auto' }}
                  exit={{ opacity: 0, y: -4, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2.5 text-start">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                    <div className="space-y-0.5">
                      <p className="font-semibold">{t.auth.verificationSentTitle}</p>
                      <p>
                        {t.auth.verificationSentBody}{' '}
                        <span className="font-mono font-semibold" dir="ltr">
                          {verificationSentEmail}
                        </span>
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Animated Interactive Form */}
            <motion.form
              key={`shake-${shakeCount}`}
              onSubmit={handleSubmit}
              noValidate
              animate={shakeCount > 0 ? { x: [0, -7, 7, -5, 5, -2, 2, 0] } : { x: 0 }}
              transition={{ duration: 0.36 }}
              className="space-y-4 text-start"
            >
              {/* Full Name (Sign Up only) */}
              <AnimatePresence initial={false}>
                {mode === 'signup' && (
                  <motion.div
                    key="field-fullname"
                    initial={{ opacity: 0, height: 0, y: -6 }}
                    animate={{ opacity: 1, height: 'auto', y: 0 }}
                    exit={{ opacity: 0, height: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="overflow-hidden"
                  >
                    <label
                      htmlFor="auth-fullname"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {t.auth.fullNameLabel}
                    </label>
                    <div className="relative group">
                      <User className="w-4 h-4 text-slate-400 group-focus-within:text-amber-500 transition-colors absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-fullname"
                        type="text"
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          if (localError) setLocalError(null);
                        }}
                        placeholder={t.auth.fullNamePlaceholder}
                        disabled={signingIn}
                        className="w-full min-h-[44px] ps-10 pe-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-slate-50/75 dark:bg-slate-900/75 text-slate-950 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Email Field (All Modes) */}
              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {t.auth.emailLabel}
                </label>
                <div className="relative group">
                  <Mail className="w-4 h-4 text-slate-400 group-focus-within:text-amber-500 transition-colors absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder={t.auth.emailPlaceholder}
                    disabled={signingIn}
                    className="w-full min-h-[44px] ps-10 pe-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-slate-50/75 dark:bg-slate-900/75 text-slate-950 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all text-start"
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {t.auth.gmailOnlyHint}
                </p>
              </div>

              {/* Password Field (Sign In & Sign Up) */}
              <AnimatePresence initial={false}>
                {mode !== 'reset' && (
                  <motion.div
                    key="field-password"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-2 overflow-hidden"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="auth-password"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        {t.auth.passwordLabel}
                      </label>
                      {mode === 'signin' && (
                        <button
                          type="button"
                          onClick={() => switchMode('reset')}
                          className="text-xs font-medium text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors"
                        >
                          {t.auth.forgotPassword}
                        </button>
                      )}
                    </div>

                    <div className="relative group">
                      <Lock className="w-4 h-4 text-slate-400 group-focus-within:text-amber-500 transition-colors absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (localError) setLocalError(null);
                        }}
                        placeholder={t.auth.passwordPlaceholder}
                        disabled={signingIn}
                        className="w-full min-h-[44px] ps-10 pe-11 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-slate-50/75 dark:bg-slate-900/75 text-slate-950 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? t.auth.hidePassword : t.auth.showPassword}
                        className="absolute end-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                      >
                        <AnimatePresence mode="wait" initial={false}>
                          <motion.span
                            key={showPassword ? 'hide' : 'show'}
                            initial={{ opacity: 0, scale: 0.8 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.8 }}
                            transition={{ duration: 0.14 }}
                          >
                            {showPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </motion.span>
                        </AnimatePresence>
                      </button>
                    </div>

                    {/* Live Password Strength Meter (Sign Up) */}
                    <AnimatePresence initial={false}>
                      {mode === 'signup' && password.length > 0 && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden pt-0.5 space-y-1.5"
                        >
                          <div className="flex items-center justify-between text-[11px] font-medium">
                            <span className="text-slate-500 dark:text-slate-400">
                              {t.auth.passwordStrengthLabel}
                            </span>
                            <span className={strength.textColor}>{t.auth[strength.labelKey]}</span>
                          </div>
                          <div className="grid grid-cols-4 gap-1.5">
                            {[1, 2, 3, 4].map((seg) => (
                              <div
                                key={seg}
                                className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
                              >
                                <motion.div
                                  initial={{ scaleX: 0 }}
                                  animate={{ scaleX: strength.score >= seg ? 1 : 0 }}
                                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                                  className={`h-full w-full origin-left ${
                                    strength.score >= seg ? strength.barColor : 'bg-transparent'
                                  }`}
                                />
                              </div>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Confirm Password (Sign Up only) */}
              <AnimatePresence initial={false}>
                {mode === 'signup' && (
                  <motion.div
                    key="field-confirm-password"
                    initial={{ opacity: 0, height: 0, y: -6 }}
                    animate={{ opacity: 1, height: 'auto', y: 0 }}
                    exit={{ opacity: 0, height: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="overflow-hidden space-y-1.5"
                  >
                    <label
                      htmlFor="auth-confirm-password"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      {t.auth.confirmPasswordLabel}
                    </label>
                    <div className="relative group">
                      <KeyRound className="w-4 h-4 text-slate-400 group-focus-within:text-amber-500 transition-colors absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          if (localError) setLocalError(null);
                        }}
                        placeholder={t.auth.confirmPasswordPlaceholder}
                        disabled={signingIn}
                        className="w-full min-h-[44px] ps-10 pe-11 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-slate-50/75 dark:bg-slate-900/75 text-slate-950 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((v) => !v)}
                        aria-label={
                          showConfirmPassword ? t.auth.hidePassword : t.auth.showPassword
                        }
                        className="absolute end-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    {confirmPassword.length > 0 && (
                      <p
                        className={`text-[11px] font-medium flex items-center gap-1.5 ${
                          passwordsMatch
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : passwordsMismatch
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500'
                        }`}
                      >
                        {passwordsMatch ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>{t.auth.passwordsMatch}</span>
                          </>
                        ) : (
                          <>
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{t.auth.passwordsMismatch}</span>
                          </>
                        )}
                      </p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Primary Submit Button */}
              <motion.button
                type="submit"
                disabled={signingIn || !isOnline}
                aria-busy={signingIn}
                whileTap={{ scale: 0.985 }}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 active:bg-amber-500 disabled:opacity-55 text-slate-950 font-semibold text-sm shadow-sm flex items-center justify-center gap-2 transition-colors"
              >
                {signingIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>
                      {mode === 'signup'
                        ? t.auth.creatingAccount
                        : mode === 'reset'
                          ? t.auth.sendingReset
                          : t.auth.signingIn}
                    </span>
                  </>
                ) : (
                  <>
                    <span>
                      {mode === 'signup'
                        ? t.auth.signUpButton
                        : mode === 'reset'
                          ? t.auth.sendResetButton
                          : t.auth.signInButton}
                    </span>
                    <ArrowRight className="w-4 h-4 rtl:rotate-180 shrink-0" />
                  </>
                )}
              </motion.button>
            </motion.form>

            {/* Google OAuth Divider & Button (Sign In & Sign Up) */}
            {mode !== 'reset' && (
              <>
                <div className="relative flex items-center py-0.5">
                  <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                  <span className="px-3 text-xs font-medium text-slate-400 dark:text-slate-500">
                    {t.auth.orDivider}
                  </span>
                  <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                </div>

                <motion.button
                  type="button"
                  disabled={signingIn || !isOnline}
                  aria-busy={signingIn}
                  whileTap={{ scale: 0.985 }}
                  onClick={() => {
                    setLocalError(null);
                    setVerificationSentEmail(null);
                    onClearAuthError();
                    void onGoogleSignIn();
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700/90 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/90 hover:border-slate-300 dark:hover:border-slate-600 disabled:opacity-55 text-slate-900 dark:text-slate-100 font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors"
                >
                  <GoogleMark />
                  <span>{signingIn ? t.auth.signingIn : t.auth.continueWithGoogle}</span>
                </motion.button>

                {signingIn && isElectron && onCancelGoogleSignIn && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                    <span className="truncate">{t.auth.desktopWaitingBrowserHint}</span>
                    <button
                      type="button"
                      onClick={onCancelGoogleSignIn}
                      className="font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 shrink-0"
                    >
                      {t.auth.cancelGoogleSignIn}
                    </button>
                  </div>
                )}
              </>
            )}

            {/* Quick Mode Footer Switch + Protected Workspace Notice */}
            <div className="pt-1 space-y-2.5 text-center border-t border-slate-100 dark:border-slate-800/80">
              {mode === 'signin' && (
                <p className="text-xs text-slate-600 dark:text-slate-400 pt-2">
                  {t.auth.noAccountPrompt}{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors"
                  >
                    {t.auth.signUpTab}
                  </button>
                </p>
              )}
              {mode === 'signup' && (
                <p className="text-xs text-slate-600 dark:text-slate-400 pt-2">
                  {t.auth.hasAccountPrompt}{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors"
                  >
                    {t.auth.signInTab}
                  </button>
                </p>
              )}

              <p className="text-[11px] text-slate-500 dark:text-slate-500 leading-relaxed">
                {t.auth.protectedNotice}
              </p>
            </div>
          </div>
        </motion.div>
      </main>

      {/* Web-Only Desktop App Downloads Overlay */}
      <AnimatePresence>
        {!isElectron && desktopModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.desktopDownload.title}
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setDesktopModalOpen(false)}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              aria-hidden="true"
            />
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full max-w-5xl max-h-[90dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#FAF9F6] dark:bg-[#090C12] shadow-2xl overflow-hidden"
            >
              <div className="h-14 px-4 sm:px-6 bg-white dark:bg-[#0D111A] border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Monitor className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <h2 className="font-display text-sm sm:text-base font-bold text-slate-950 dark:text-white truncate">
                    {t.desktopDownload.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setDesktopModalOpen(false)}
                  aria-label={t.common.close}
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                <DesktopDownloadScreen />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
