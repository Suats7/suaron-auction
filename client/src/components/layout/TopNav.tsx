import {
  FolderKanban,
  Gavel,
  Home,
  Plus,
  Settings,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Category } from '@suaron/shared';

export type AppView = 'lobby' | 'arena' | 'categories';

interface TopNavProps {
  activeView: AppView;
  hasActiveRoom: boolean;
  roomCode?: string;
  categories: Category[];
  selectedCategoryId: string;
  onSelectCategory: (id: string) => void;
  onNavigate: (view: AppView) => void;
  onOpenSettings: () => void;
  onOpenCreateGame: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
}

export function TopNav({
  activeView,
  hasActiveRoom,
  roomCode,
  categories,
  selectedCategoryId,
  onSelectCategory,
  onNavigate,
  onOpenSettings,
  onOpenCreateGame,
  soundEnabled,
  onToggleSound,
}: TopNavProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#F5C542]/25 bg-[#090B10]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate('lobby')}
          className="group flex items-center gap-3 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-[#F5C542]"
        >
          <span className="broadcast-skew relative flex h-10 w-11 items-center justify-center border border-[#F5C542]/60 bg-[#151922] shadow-lg shadow-[#F5C542]/15 transition group-hover:border-[#F5C542]">
            <Gavel
              className="broadcast-unskew h-5 w-5 text-[#F5C542]"
              aria-hidden="true"
            />
          </span>
          <span>
            <span className="font-display block text-base font-bold tracking-wider text-white uppercase sm:text-xl">
              SUARON <span className="text-[#F5C542]">AUCTION</span>
            </span>
            <span className="font-mono-num block text-[10px] font-bold tracking-[0.2em] text-[#9BA4B5] uppercase">
              BROADCAST ARENA · STUDIO EDITION
            </span>
          </span>
        </button>

        <nav
          aria-label="Ana gezinme"
          className="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            onClick={() => onNavigate('lobby')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold tracking-wide uppercase transition sm:text-sm ${
              activeView === 'lobby'
                ? 'border-[#F5C542]/70 bg-[#F5C542]/15 text-[#F5C542]'
                : 'border-white/12 bg-[#151922] text-white/85 hover:border-white/30 hover:text-white'
            }`}
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Ana Menü</span>
          </button>

          {hasActiveRoom ? (
            <button
              type="button"
              onClick={() => onNavigate('arena')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold tracking-wide uppercase transition sm:text-sm ${
                activeView === 'arena'
                  ? 'border-[#2196F3]/70 bg-[#2196F3]/20 text-sky-200'
                  : 'border-white/12 bg-[#151922] text-white/85 hover:border-white/30 hover:text-white'
              }`}
            >
              <Swords className="h-4 w-4" aria-hidden="true" />
              <span>Yayın ({roomCode})</span>
            </button>
          ) : null}

          <div className="hidden items-center gap-1.5 rounded-lg border border-white/12 bg-[#151922] px-2.5 py-1.5 md:flex">
            <label htmlFor="topnav-category" className="sr-only">
              Kategori seçimi
            </label>
            <select
              id="topnav-category"
              value={selectedCategoryId}
              onChange={(e) => onSelectCategory(e.target.value)}
              className="max-w-[190px] bg-transparent text-xs font-semibold text-white outline-none sm:text-sm"
            >
              {categories.map((cat) => (
                <option
                  key={cat.id}
                  value={cat.id}
                  className="bg-[#151922] text-white"
                >
                  {cat.icon} {cat.name} ({cat.characterCount ?? 0})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('categories')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold tracking-wide uppercase transition sm:text-sm ${
              activeView === 'categories'
                ? 'border-[#F5C542]/70 bg-[#F5C542]/15 text-[#F5C542]'
                : 'border-white/12 bg-[#151922] text-white/85 hover:border-white/30 hover:text-white'
            }`}
          >
            <FolderKanban className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Kategoriler</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#151922] px-3 py-1.5 text-xs font-bold tracking-wide text-white/85 uppercase transition hover:border-white/30 hover:text-white sm:text-sm"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Ayarlar</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 bg-[#151922] text-white/80 transition hover:border-white/30 hover:text-white"
            aria-label={soundEnabled ? 'Ses efektlerini kapat' : 'Ses efektlerini aç'}
            title={soundEnabled ? 'Ses Açık' : 'Ses Kapalı'}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-[#F5C542]" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4 text-[#9BA4B5]" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenCreateGame}
            className="console-key-gold inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-extrabold tracking-wide uppercase transition sm:text-sm"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Yeni Oyun</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
