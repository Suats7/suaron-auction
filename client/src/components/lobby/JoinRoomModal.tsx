import { useEffect, useState } from 'react';
import { AlertCircle, LogIn } from 'lucide-react';
import type { ParticipantRole } from '@suaron/shared';
import { ModalDialog } from '../ui/ModalDialog.tsx';

interface JoinRoomModalProps {
  open: boolean;
  onClose: () => void;
  initialRoomCode?: string;
  onJoin: (payload: {
    roomCode: string;
    playerName: string;
    preferredRole?: ParticipantRole;
  }) => Promise<boolean>;
  busy: boolean;
}

export function JoinRoomModal({
  open,
  onClose,
  initialRoomCode = '',
  onJoin,
  busy,
}: JoinRoomModalProps) {
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [playerName, setPlayerName] = useState('');
  const [preferredRole, setPreferredRole] = useState<ParticipantRole>('red');

  useEffect(() => {
    if (open) {
      if (initialRoomCode) setRoomCode(initialRoomCode.toUpperCase());
    }
  }, [open, initialRoomCode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onJoin({
      roomCode: roomCode.trim().toUpperCase(),
      playerName: playerName.trim() || 'Oyuncu',
      preferredRole,
    });
    if (ok) {
      onClose();
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Oda Koduyla Katıl"
      subtitle="Arkadaşınızın paylaştığı 6 haneli oda kodunu girin."
      maxWidth="30rem"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label
            htmlFor="join-room-code"
            className="block text-xs font-semibold text-white/90"
          >
            Oda Kodu
          </label>
          <input
            id="join-room-code"
            type="text"
            required
            minLength={4}
            maxLength={12}
            autoCapitalize="characters"
            autoComplete="off"
            placeholder="Örn: X7K9M2"
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
            className="suaron-input font-mono-num mt-1.5 w-full rounded-xl border border-white/15 bg-[#0B0D12] px-4 py-2.5 text-center text-lg font-bold tracking-[0.25em] text-[#F5C542] uppercase outline-none focus:border-[#F5C542]"
          />
          <div className="suaron-field-error">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>En az 4 karakterlik geçerli oda kodu girin.</span>
          </div>
        </div>

        <div>
          <label
            htmlFor="join-player-name"
            className="block text-xs font-semibold text-white/90"
          >
            Oyuncu Adınız
          </label>
          <input
            id="join-player-name"
            type="text"
            required
            maxLength={32}
            placeholder="Adınızı yazın..."
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            className="suaron-input mt-1.5 w-full rounded-xl border border-white/15 bg-[#0B0D12] px-3.5 py-2.5 text-base text-white outline-none focus:border-[#F5C542] sm:text-sm"
          />
          <div className="suaron-field-error">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Lütfen oyuncu adınızı yazın.</span>
          </div>
        </div>

        <div>
          <span className="block text-xs font-semibold text-white/90">
            Katılmak İstediğiniz Taraf
          </span>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setPreferredRole('blue')}
              className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                preferredRole === 'blue'
                  ? 'border-[#2196F3] bg-[#2196F3]/20 text-sky-300'
                  : 'border-white/10 bg-[#0B0D12] text-[#9BA4B5]'
              }`}
            >
              Mavi Takım
            </button>
            <button
              type="button"
              onClick={() => setPreferredRole('red')}
              className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                preferredRole === 'red'
                  ? 'border-[#F44336] bg-[#F44336]/20 text-rose-300'
                  : 'border-white/10 bg-[#0B0D12] text-[#9BA4B5]'
              }`}
            >
              Kırmızı Takım
            </button>
            <button
              type="button"
              onClick={() => setPreferredRole('spectator')}
              className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                preferredRole === 'spectator'
                  ? 'border-[#F5C542] bg-[#F5C542]/15 text-[#F5C542]'
                  : 'border-white/10 bg-[#0B0D12] text-[#9BA4B5]'
              }`}
            >
              İzleyici
            </button>
          </div>
        </div>

        <div className="flex flex-col-reverse items-stretch justify-end gap-2.5 border-t border-white/10 pt-4 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/15 px-4 py-2.5 text-sm font-medium text-white/80 hover:bg-white/5"
          >
            İptal
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2196F3] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-sky-400 disabled:opacity-50"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>{busy ? 'Bağlanılıyor...' : 'Odaya Bağlan'}</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
