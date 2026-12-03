import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../../lib/api.ts';

interface AccessGateScreenProps {
  onUnlocked: () => void;
}

function getPendingJoinCode(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('join')?.trim().toUpperCase() ?? '';
    return code.length >= 4 ? code : null;
  } catch {
    return null;
  }
}

export function AccessGateScreen({ onUnlocked }: AccessGateScreenProps) {
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const pendingJoinCode = getPendingJoinCode();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = passcode.trim();
    if (!trimmed) {
      setErrorMessage('Lütfen giriş şifresini yazın.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      await api.loginAccess(trimmed);
      onUnlocked();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Giriş doğrulanamadı.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#07090D] px-4 py-10 text-white">
      <div className="w-full max-w-md rounded-2xl border border-[#F5C542]/30 bg-[#0D1017] p-6 shadow-[0_24px_70px_rgba(0,0,0,0.65)] sm:p-7">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#F5C542]/45 bg-[#F5C542]/12 text-[#F5C542]">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="font-display text-lg font-extrabold tracking-wider text-white uppercase">
              SUARON AUCTION
            </p>
            <p className="text-xs font-medium tracking-wide text-[#9BA4B5]">
              Özel Arkadaş Grubu Yayını
            </p>
          </div>
        </div>

        {pendingJoinCode ? (
          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#2196F3]/35 bg-[#2196F3]/10 px-3.5 py-2.5 text-xs text-sky-200">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
            <span>
              Oda daveti hazır:{' '}
              <strong className="font-mono-num text-white">
                {pendingJoinCode}
              </strong>{' '}
              — şifreyi girdikten sonra doğrudan bağlanacaksınız.
            </span>
          </div>
        ) : null}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label
              htmlFor="suaron-access-passcode"
              className="block text-xs font-semibold text-white/90"
            >
              Giriş Şifresi
            </label>
            <div className="relative mt-1.5">
              <input
                id="suaron-access-passcode"
                type={showPasscode ? 'text' : 'password'}
                autoComplete="current-password"
                autoFocus
                required
                value={passcode}
                onChange={(e) => {
                  setPasscode(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="Arkadaş grubunuzun şifresini girin..."
                className="w-full rounded-xl border border-white/15 bg-[#080A0F] py-2.5 pr-11 pl-3.5 text-base text-white outline-none transition focus:border-[#F5C542] sm:text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPasscode((prev) => !prev)}
                aria-label={
                  showPasscode ? 'Şifreyi gizle' : 'Şifreyi göster'
                }
                className="absolute inset-y-0 right-1.5 flex items-center rounded-lg px-2 text-[#9BA4B5] transition hover:text-white"
              >
                {showPasscode ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-[#F44336]/40 bg-[#F44336]/10 px-3 py-2 text-xs font-medium text-rose-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F5C542] px-4 py-2.5 text-sm font-extrabold text-[#0B0D12] transition hover:bg-amber-300 disabled:opacity-55"
          >
            <span>{submitting ? 'Doğrulanıyor...' : 'Arenaya Gir'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>

        <p className="mt-5 border-t border-white/10 pt-3.5 text-[11px] leading-relaxed text-[#7A8499]">
          Bu yayın yalnızca davetliler içindir ve arama motorlarına kapalıdır.
          Başarılı giriş tarayıcınızda 30 gün boyunca hatırlanır.
        </p>
      </div>
    </div>
  );
}
