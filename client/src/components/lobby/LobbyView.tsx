import {
  Clock,
  FolderKanban,
  Gavel,
  LogIn,
  Monitor,
  Play,
  Radio,
  SlidersHorizontal,
  Wifi,
} from 'lucide-react';
import type {
  Category,
  GameMode,
  GameSettings,
  RecentGameSummary,
} from '@suaron/shared';
import { SettingsBadgeSummary } from '../settings/GameSettingsModal.tsx';
import { CharacterPortrait } from '../ui/CharacterPortrait.tsx';
import { listMyRooms } from '../../lib/socket.ts';

interface LobbyViewProps {
  categories: Category[];
  selectedCategoryId: string;
  onSelectCategory: (id: string) => void;
  settings: GameSettings;
  recentGames: RecentGameSummary[];
  onQuickCreate: (mode: GameMode, categoryId?: string) => void;
  onOpenJoin: (roomCode?: string) => void;
  onOpenSettings: () => void;
  onOpenCategoryManager: () => void;
}

export function LobbyView({
  categories,
  selectedCategoryId,
  onSelectCategory,
  settings,
  recentGames,
  onQuickCreate,
  onOpenJoin,
  onOpenSettings,
  onOpenCategoryManager,
}: LobbyViewProps) {
  const selectedCategory =
    categories.find((c) => c.id === selectedCategoryId) ?? categories[0];

  return (
    <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-6 px-3 py-4 sm:space-y-8 sm:px-6 sm:py-8">
      {/* Broadcast Studio Desk Hero */}
      <section className="bg-carbon broadcast-panel relative overflow-hidden rounded-2xl">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-[#2196F3]/18 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -bottom-24 h-72 w-72 rounded-full bg-[#F44336]/18 blur-3xl"
        />

        <div className="broadcast-stripes flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5 sm:px-6 sm:py-3">
          <div className="inline-flex items-center gap-2 text-[11px] font-bold tracking-widest text-[#F5C542] uppercase sm:text-xs">
            <Radio className="h-3.5 w-3.5 shrink-0 text-[#F44336]" aria-hidden="true" />
            <span>SUARON BROADCAST STUDIO</span>
          </div>
          <span className="font-mono-num hidden text-[11px] font-bold text-[#9BA4B5] sm:inline">
            CANLI YAYIN MASASI
          </span>
        </div>

        <div className="relative grid gap-4 p-4 sm:gap-6 sm:p-8 lg:grid-cols-[1.25fr_0.95fr] lg:items-center">
          <div className="space-y-3.5 sm:space-y-4">
            <h1 className="font-display text-[clamp(1.6rem,5.2vw,3rem)] leading-tight font-bold tracking-wide text-white uppercase">
              En Güçlü Kadroyu{' '}
              <span className="text-[#F5C542]">Doğru Teklifle</span> Kur
            </h1>

            <p className="max-w-2xl text-xs leading-relaxed text-[#9BA4B5] sm:text-base">
              Mavi ve Kırmızı takım bütçelerini yönet, 3D foil koleksiyon
              kartları için stüdyo konsolundan teklif ver veya rakibini pas
              geçmeye zorla. Aynı ekranda ya da online odalarda canlı kapış.
            </p>

            <SettingsBadgeSummary settings={settings} />

            <div className="grid grid-cols-1 gap-2.5 pt-1 sm:flex sm:flex-wrap sm:items-center sm:gap-3 sm:pt-2">
              <button
                type="button"
                onClick={() => onQuickCreate('online')}
                className="console-key-blue inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold tracking-wide uppercase sm:w-auto"
              >
                <Wifi className="h-4 w-4" aria-hidden="true" />
                <span>Online Oda Kur</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenJoin()}
                className="console-key-dark inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold tracking-wide uppercase sm:w-auto"
              >
                <LogIn className="h-4 w-4 text-[#F5C542]" aria-hidden="true" />
                <span>Oda Koduyla Katıl</span>
              </button>

              <button
                type="button"
                onClick={() => onQuickCreate('local')}
                className="console-key-gold inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-extrabold tracking-wide uppercase sm:w-auto"
              >
                <Monitor className="h-4 w-4" aria-hidden="true" />
                <span>Aynı Ekranda Başla</span>
              </button>
            </div>
          </div>

          {/* 3D Foil Showcase for Selected Category */}
          <div className="rounded-2xl border border-white/12 bg-[#090B10]/90 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono-num text-[11px] font-bold tracking-widest text-[#F5C542] uppercase">
                SEÇİLİ YAYIN PAKETİ
              </span>
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#F5C542] hover:underline"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Kuralları Ayarla</span>
              </button>
            </div>

            {selectedCategory ? (
              <div className="mt-3 grid grid-cols-[100px_minmax(0,1fr)] items-center gap-3 sm:mt-4 sm:grid-cols-[135px_minmax(0,1fr)] sm:gap-4">
                <div className="w-[100px] sm:w-[135px]">
                  <CharacterPortrait
                    name={selectedCategory.name}
                    accentColor={selectedCategory.accentColor}
                    interactive3d
                    foilTone="gold"
                    lotLabel={`${selectedCategory.characterCount ?? 0} KART`}
                    className="!max-w-full"
                  />
                </div>

                <div className="min-w-0 space-y-2.5 sm:space-y-3">
                  <div>
                    <div className="flex items-start gap-2">
                      <span className="shrink-0 text-lg sm:text-xl">{selectedCategory.icon}</span>
                      <h2 className="font-display text-base font-bold leading-snug text-white uppercase sm:text-xl">
                        {selectedCategory.name}
                      </h2>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#9BA4B5] sm:line-clamp-none">
                      {selectedCategory.description ||
                        'Özel oluşturulmuş açık artırma kategorisi.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={(selectedCategory.characterCount ?? 0) === 0}
                      onClick={() =>
                        onQuickCreate('local', selectedCategory.id)
                      }
                      className="console-key-gold inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-extrabold uppercase disabled:opacity-40 sm:px-3"
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Başlat</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenCategoryManager}
                      className="console-key-dark inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold text-white uppercase sm:px-3"
                    >
                      <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Havuz</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-4 text-sm text-[#9BA4B5]">
                Henüz kategori yüklenmedi.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Category Pool Grid */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold tracking-wide text-white uppercase">
              Kategoriler ({categories.length})
            </h2>
            <p className="text-sm text-[#9BA4B5]">
              Bir kategori seçip doğrudan canlı açık artırma odası kurabilirsiniz.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCategoryManager}
            className="console-key-dark inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white uppercase"
          >
            <FolderKanban className="h-4 w-4 text-[#F5C542]" aria-hidden="true" />
            <span>Kategori & Karakter Yönetimi</span>
          </button>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {categories.map((cat) => {
            const isSelected = cat.id === selectedCategoryId;
            const count = cat.characterCount ?? 0;
            return (
              <article
                key={cat.id}
                className={`bg-carbon group relative flex flex-col justify-between overflow-hidden rounded-xl border p-4 transition ${
                  isSelected
                    ? 'border-[#F5C542] shadow-lg shadow-[#F5C542]/12'
                    : 'border-white/10 hover:border-white/25'
                }`}
              >
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-1"
                  style={{ backgroundColor: cat.accentColor }}
                />

                <button
                  type="button"
                  onClick={() => onSelectCategory(cat.id)}
                  className="pt-1 text-left focus-visible:outline-2 focus-visible:outline-[#F5C542]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#090B10] text-xl">
                      {cat.icon}
                    </span>
                    <span
                      className="font-mono-num rounded px-2 py-0.5 text-[11px] font-extrabold"
                      style={{
                        backgroundColor: `${cat.accentColor}22`,
                        color: cat.accentColor,
                      }}
                    >
                      {count} KART
                    </span>
                  </div>
                  <h3 className="font-display mt-3 text-base font-bold tracking-wide text-white uppercase">
                    {cat.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#9BA4B5]">
                    {cat.description || 'Özel karakter havuzu.'}
                  </p>
                </button>

                <div className="mt-4 flex items-center gap-2 border-t border-white/10 pt-3">
                  <button
                    type="button"
                    disabled={count === 0}
                    onClick={() => {
                      onSelectCategory(cat.id);
                      onQuickCreate('local', cat.id);
                    }}
                    className="console-key-dark inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white uppercase transition hover:text-[#F5C542] disabled:opacity-40"
                  >
                    <Gavel className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Oyna</span>
                  </button>
                  <button
                    type="button"
                    disabled={count === 0}
                    onClick={() => {
                      onSelectCategory(cat.id);
                      onQuickCreate('online', cat.id);
                    }}
                    className="console-key-blue inline-flex items-center justify-center rounded-lg px-2.5 py-1.5 text-xs font-bold text-white disabled:opacity-40"
                    title="Online oda kur"
                    aria-label={`${cat.name} online oda kur`}
                  >
                    <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Recent Broadcasts (Privacy-safe: room codes only shown for user's own local session rooms) */}
      {recentGames.length > 0 ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#F5C542]" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold tracking-wide text-white uppercase">
                Son Açık Artırmalar
              </h2>
            </div>
            {listMyRooms().length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {listMyRooms().slice(0, 3).map((mine) => (
                  <button
                    key={mine.roomCode}
                    type="button"
                    onClick={() => onOpenJoin(mine.roomCode)}
                    className="font-mono-num rounded-lg border border-[#F5C542]/40 bg-[#F5C542]/10 px-2.5 py-1 text-[11px] font-bold text-[#F5C542] hover:bg-[#F5C542]/20"
                  >
                    Odam: {mine.roomCode}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {recentGames.slice(0, 8).map((game) => (
              <div
                key={game.gameId}
                className="bg-carbon broadcast-panel flex flex-col justify-between rounded-xl p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono-num rounded bg-white/10 px-2 py-0.5 font-bold text-[#F5C542]">
                      {game.roomCode ? game.roomCode : game.mode === 'online' ? 'ONLINE ODA' : 'LOKAL MAÇ'}
                    </span>
                    <span className="font-mono-num text-[11px] font-semibold text-[#9BA4B5]">
                      {game.status === 'finished'
                        ? 'TAMAMLANDI'
                        : game.status === 'lobby'
                          ? 'LOBİDE'
                          : 'CANLI'}
                    </span>
                  </div>
                  <h3 className="font-display mt-2 text-sm font-bold text-white uppercase">
                    {game.categoryName}
                  </h3>
                  <div className="mt-2 flex items-center justify-between text-xs text-[#9BA4B5]">
                    <span className="font-semibold text-sky-300">
                      {game.blueName}
                    </span>
                    <span className="font-mono-num text-[10px]">VS</span>
                    <span className="font-semibold text-rose-300">
                      {game.redName}
                    </span>
                  </div>
                </div>

                {game.roomCode ? (
                  <button
                    type="button"
                    onClick={() => onOpenJoin(game.roomCode)}
                    className="console-key-dark mt-3 w-full rounded-lg py-1.5 text-xs font-bold text-white uppercase"
                  >
                    Odayı Aç / Katıl
                  </button>
                ) : (
                  <div className="font-mono-num mt-3 rounded-lg border border-white/10 bg-[#090B10]/70 py-1.5 text-center text-[11px] text-[#9BA4B5]">
                    Harcama: {game.blueSpent} vs {game.redSpent}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}
