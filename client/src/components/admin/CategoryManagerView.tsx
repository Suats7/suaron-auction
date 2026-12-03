import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FolderPlus,
  KeyRound,
  Lock,
  Plus,
  Search,
  Trash2,
  Unlock,
} from 'lucide-react';
import type {
  AdminStatusResponse,
  Category,
  Character,
} from '@suaron/shared';
import {
  api,
  getStoredAdminKey,
  setStoredAdminKey,
} from '../../lib/api.ts';
import { CharacterPortrait } from '../ui/CharacterPortrait.tsx';
import { ModalDialog } from '../ui/ModalDialog.tsx';
import { CategoryFormModal } from './CategoryFormModal.tsx';
import { CharacterFormModal } from './CharacterFormModal.tsx';

interface CategoryManagerViewProps {
  categories: Category[];
  characters: Character[];
  totalCharacters: number;
  page: number;
  pageSize: number;
  searchQuery: string;
  onPageChange: (page: number) => void;
  onSearchChange: (query: string) => void;
  selectedCategoryId: string;
  onSelectCategory: (id: string) => void;
  loadingCharacters: boolean;
  onRefreshCategories: () => Promise<void>;
  onRefreshCharacters: (categoryId?: string, query?: string) => Promise<void>;
  onBack: () => void;
  onNotify: (kind: 'success' | 'error' | 'info', msg: string) => void;
}

export function CategoryManagerView({
  categories,
  characters,
  totalCharacters,
  page,
  pageSize,
  searchQuery,
  onPageChange,
  onSearchChange,
  selectedCategoryId,
  onSelectCategory,
  loadingCharacters,
  onRefreshCategories,
  onRefreshCharacters,
  onBack,
  onNotify,
}: CategoryManagerViewProps) {
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [charModalOpen, setCharModalOpen] = useState(false);
  const [editingCharacter, setEditingCharacter] = useState<Character | null>(
    null
  );
  const [confirmDelete, setConfirmDelete] = useState<
    | { kind: 'category'; item: Category }
    | { kind: 'character'; item: Character }
    | null
  >(null);
  const [adminStatus, setAdminStatus] = useState<AdminStatusResponse | null>(
    null
  );
  const [adminKeyInput, setAdminKeyInput] = useState(() => getStoredAdminKey());

  const refreshAdminStatus = useCallback(async () => {
    try {
      const status = await api.getAdminStatus();
      setAdminStatus(status);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void refreshAdminStatus();
  }, [refreshAdminStatus]);

  const handleUnlockAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setStoredAdminKey(adminKeyInput);
    const status = await api.getAdminStatus();
    setAdminStatus(status);
    if (status.authenticated) {
      onNotify('success', 'Yönetici yetkisi doğrulandı.');
    } else {
      setStoredAdminKey('');
      onNotify('error', 'Yönetici anahtarı geçersiz.');
    }
  };

  const canWrite =
    adminStatus === null
      ? true
      : !adminStatus.readOnlyProduction &&
        (!adminStatus.protected || adminStatus.authenticated);

  const selectedCategory = categories.find((c) => c.id === selectedCategoryId);
  const totalPages = Math.max(1, Math.ceil(totalCharacters / Math.max(1, pageSize)));
  const rangeStart = totalCharacters === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(totalCharacters, page * pageSize);

  const handleSaveCategory = async (payload: {
    id?: string;
    name: string;
    description: string;
    accentColor: string;
    icon: string;
  }): Promise<boolean> => {
    try {
      if (payload.id) {
        await api.updateCategory(payload.id, payload);
        onNotify('success', 'Kategori güncellendi.');
      } else {
        const created = await api.createCategory(payload);
        onSelectCategory(created.id);
        onNotify('success', `"${created.name}" kategorisi oluşturuldu.`);
      }
      await onRefreshCategories();
      return true;
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Kategori kaydedilemedi.'
      );
      return false;
    }
  };

  const handleSaveCharacter = async (payload: {
    id?: string;
    categoryId: string;
    name: string;
    description: string;
    imageUrl: string;
    basePrice: number | null;
  }): Promise<boolean> => {
    try {
      if (payload.id) {
        await api.updateCharacter(payload.id, payload);
        onNotify('success', `"${payload.name}" güncellendi.`);
      } else {
        await api.createCharacter(payload);
        onNotify('success', `"${payload.name}" havuza eklendi.`);
      }
      await Promise.all([
        onRefreshCategories(),
        onRefreshCharacters(selectedCategoryId),
      ]);
      return true;
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Karakter kaydedilemedi.'
      );
      return false;
    }
  };

  const handleMoveCharacter = async (
    character: Character,
    targetCategoryId: string
  ) => {
    if (character.categoryId === targetCategoryId) return;
    try {
      await api.updateCharacter(character.id, { categoryId: targetCategoryId });
      onNotify('info', `${character.name} yeni kategoriye taşındı.`);
      await Promise.all([
        onRefreshCategories(),
        onRefreshCharacters(selectedCategoryId),
      ]);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Taşıma başarısız.'
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    try {
      if (confirmDelete.kind === 'category') {
        await api.deleteCategory(confirmDelete.item.id);
        onNotify('info', `"${confirmDelete.item.name}" silindi.`);
        await onRefreshCategories();
      } else {
        await api.deleteCharacter(confirmDelete.item.id);
        onNotify('info', `"${confirmDelete.item.name}" silindi.`);
        await Promise.all([
          onRefreshCategories(),
          onRefreshCharacters(selectedCategoryId),
        ]);
      }
      setConfirmDelete(null);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Silme işlemi başarısız.'
      );
    }
  };

  return (
    <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-6 px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-[#151922] text-white hover:border-[#F5C542]"
            aria-label="Ana menüye dön"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <div>
            <h1 className="font-display text-2xl font-extrabold text-white">
              Kategori ve Karakter Yönetimi
            </h1>
            <p className="text-sm text-[#9BA4B5]">
              Kategoriler oluşturun, karakter ekleyin, düzenleyin veya
              kategoriler arasında taşıyın.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={!canWrite}
          onClick={() => {
            setEditingCategory(null);
            setCatModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-[#F5C542] px-4 py-2.5 text-sm font-bold text-[#0B0D12] hover:bg-[#fbd462] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <FolderPlus className="h-4 w-4" aria-hidden="true" />
          <span>Yeni Kategori</span>
        </button>
      </div>

      {adminStatus && (adminStatus.protected || adminStatus.readOnlyProduction) ? (
        <section className="rounded-2xl border border-[#F5C542]/35 bg-[#151922] p-4">
          {adminStatus.readOnlyProduction ? (
            <div className="flex items-center gap-2.5 text-xs text-amber-200">
              <Lock className="h-4 w-4 shrink-0 text-[#F5C542]" aria-hidden="true" />
              <span>
                Üretim ortamında <code>ADMIN_API_KEY</code> tanımlı olmadığı için
                kategori/karakter düzenleme güvenlik gereği salt okunur moddadır.
              </span>
            </div>
          ) : adminStatus.authenticated ? (
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-300">
              <span className="inline-flex items-center gap-2 font-semibold">
                <Unlock className="h-4 w-4" aria-hidden="true" />
                Yönetici kilidi açık — ekleme, düzenleme ve silme yetkisi aktif.
              </span>
              <button
                type="button"
                onClick={() => {
                  setStoredAdminKey('');
                  setAdminKeyInput('');
                  void refreshAdminStatus();
                }}
                className="rounded-lg border border-white/15 px-3 py-1 text-white/80 hover:text-white"
              >
                Kilitle
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleUnlockAdmin(e)}
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2 text-xs text-[#CBD5E1]">
                <KeyRound className="h-4 w-4 text-[#F5C542]" aria-hidden="true" />
                <span>
                  Düzenleme yapmak için sunucu yönetici anahtarını girin:
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  required
                  placeholder="ADMIN_API_KEY"
                  value={adminKeyInput}
                  onChange={(e) => setAdminKeyInput(e.target.value)}
                  className="rounded-xl border border-white/15 bg-[#0B0D12] px-3 py-1.5 text-xs text-white outline-none focus:border-[#F5C542]"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#F5C542] px-3.5 py-1.5 text-xs font-bold text-[#0B0D12]"
                >
                  Kilidi Aç
                </button>
              </div>
            </form>
          )}
        </section>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[310px_1fr]">
        {/* Category List Sidebar */}
        <aside className="rounded-2xl border border-white/10 bg-[#151922] p-3">
          <div className="mb-2 px-2 text-xs font-bold tracking-wider text-[#9BA4B5] uppercase">
            Kategoriler ({categories.length})
          </div>
          <ul className="suaron-scroll max-h-[65dvh] space-y-1.5 pr-1">
            {categories.map((cat) => {
              const active = cat.id === selectedCategoryId;
              return (
                <li
                  key={cat.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition ${
                    active
                      ? 'border-[#F5C542]/70 bg-[#F5C542]/10'
                      : 'border-transparent bg-[#0B0D12]/50 hover:border-white/15'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectCategory(cat.id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span className="text-lg">{cat.icon}</span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-white">
                        {cat.name}
                      </div>
                      <div className="text-[11px] text-[#9BA4B5]">
                        {cat.characterCount ?? 0} karakter
                        {cat.isCustom ? ' · Özel' : ''}
                      </div>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={!canWrite}
                      onClick={() => {
                        setEditingCategory(cat);
                        setCatModalOpen(true);
                      }}
                      className="rounded-lg p-1.5 text-[#9BA4B5] hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
                      aria-label={`${cat.name} düzenle`}
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={!canWrite}
                      onClick={() =>
                        setConfirmDelete({ kind: 'category', item: cat })
                      }
                      className="rounded-lg p-1.5 text-[#9BA4B5] hover:bg-rose-500/20 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-35"
                      aria-label={`${cat.name} sil`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Character Pool Management */}
        <section className="space-y-4 rounded-2xl border border-white/10 bg-[#151922] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                {selectedCategory
                  ? `${selectedCategory.icon} ${selectedCategory.name}`
                  : 'Kategori Seçin'}
              </h2>
              <p className="text-xs text-[#9BA4B5]">
                {selectedCategory?.description ||
                  'Bu kategorideki karakterleri yönetin.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9BA4B5]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  placeholder="Tüm havuzda ara..."
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  className="w-48 rounded-xl border border-white/15 bg-[#0B0D12] py-2 pr-3 pl-9 text-xs text-white outline-none focus:border-[#F5C542]"
                />
              </div>

              <button
                type="button"
                disabled={!selectedCategoryId || !canWrite}
                onClick={() => {
                  setEditingCharacter(null);
                  setCharModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2196F3] px-4 py-2 text-xs font-bold text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Karakter Ekle</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B0D12]/60 px-3.5 py-2 text-xs text-[#9BA4B5]">
            <span className="font-mono-num">
              {totalCharacters > 0
                ? `${rangeStart}–${rangeEnd} / Toplam ${totalCharacters.toLocaleString('tr-TR')} kart`
                : 'Eşleşen kart yok'}
            </span>
            {totalPages > 1 ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1 || loadingCharacters}
                  onClick={() => onPageChange(Math.max(1, page - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#151922] px-2.5 py-1 text-white hover:border-[#F5C542] disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Önceki</span>
                </button>
                <span className="font-mono-num px-2 font-bold text-white">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages || loadingCharacters}
                  onClick={() => onPageChange(Math.min(totalPages, page + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#151922] px-2.5 py-1 text-white hover:border-[#F5C542] disabled:opacity-40"
                >
                  <span>Sonraki</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </div>

          {loadingCharacters ? (
            <p className="py-10 text-center text-sm text-[#9BA4B5]">
              Karakterler yükleniyor...
            </p>
          ) : characters.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#0B0D12]/50 py-12 text-center">
              <p className="text-sm text-[#9BA4B5]">
                Bu kategoride eşleşen karakter bulunamadı.
              </p>
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
              {characters.map((char) => (
                <article
                  key={char.id}
                  className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0B0D12]/80 p-3.5"
                >
                  <div className="flex gap-3">
                    <CharacterPortrait
                      name={char.name}
                      imageUrl={char.imageUrl}
                      accentColor={selectedCategory?.accentColor ?? '#F5C542'}
                      size="md"
                      cachedOnly
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display truncate text-sm font-bold text-white">
                          {char.name}
                        </h3>
                        {char.basePrice !== null ? (
                          <span className="font-mono-num shrink-0 rounded bg-[#F5C542]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#F5C542]">
                            {char.basePrice} CR
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-[#9BA4B5]">
                        {char.description || 'Açıklama yok.'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                    <select
                      aria-label={`${char.name} kategorisini taşı`}
                      disabled={!canWrite}
                      value={char.categoryId}
                      onChange={(e) =>
                        void handleMoveCharacter(char, e.target.value)
                      }
                      className="max-w-[140px] rounded-lg border border-white/10 bg-[#151922] px-2 py-1 text-[11px] text-[#9BA4B5] outline-none focus:border-[#F5C542] disabled:opacity-40"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={!canWrite}
                        onClick={() => {
                          setEditingCharacter(char);
                          setCharModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-xs font-medium text-white/85 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <Edit3 className="h-3 w-3" aria-hidden="true" />
                        <span>Düzenle</span>
                      </button>
                      <button
                        type="button"
                        disabled={!canWrite}
                        onClick={() =>
                          setConfirmDelete({ kind: 'character', item: char })
                        }
                        className="rounded-lg border border-rose-500/30 px-2 py-1 text-rose-300 hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-35"
                        aria-label={`${char.name} sil`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {totalPages > 1 && characters.length > 0 ? (
            <div className="flex items-center justify-between border-t border-white/10 pt-3 text-xs text-[#9BA4B5]">
              <span className="font-mono-num">
                Sayfa {page} / {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1 || loadingCharacters}
                  onClick={() => onPageChange(Math.max(1, page - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0B0D12] px-3 py-1.5 text-white hover:border-[#F5C542] disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Önceki</span>
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages || loadingCharacters}
                  onClick={() => onPageChange(Math.min(totalPages, page + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0B0D12] px-3 py-1.5 text-white hover:border-[#F5C542] disabled:opacity-40"
                >
                  <span>Sonraki</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : null}
        </section>
      </div>

      <CategoryFormModal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        editingCategory={editingCategory}
        onSave={handleSaveCategory}
      />

      <CharacterFormModal
        open={charModalOpen}
        onClose={() => setCharModalOpen(false)}
        categories={categories}
        defaultCategoryId={selectedCategoryId}
        editingCharacter={editingCharacter}
        onSave={handleSaveCharacter}
        onNotify={onNotify}
      />

      <ModalDialog
        open={confirmDelete !== null}
        onClose={() => setConfirmDelete(null)}
        title="Silme İşlemini Onayla"
        maxWidth="28rem"
      >
        {confirmDelete ? (
          <div className="space-y-4">
            <p className="text-sm text-[#9BA4B5]">
              <strong className="text-white">{confirmDelete.item.name}</strong>{' '}
              {confirmDelete.kind === 'category'
                ? 'kategorisi ve içindeki tüm karakterler kalıcı olarak silinecek.'
                : 'karakteri bu kategoriden kalıcı olarak silinecek.'}
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                autoFocus
                onClick={() => setConfirmDelete(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-white hover:bg-white/5"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="rounded-xl bg-[#F44336] px-4 py-2 text-sm font-bold text-white hover:bg-rose-500"
              >
                Evet, Sil
              </button>
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </main>
  );
}
