import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Monitor,
  Play,
  SlidersHorizontal,
  Wifi,
} from 'lucide-react';
import type {
  Category,
  GameMode,
  GameSettings,
  HostRoleMode,
  ScenarioOption,
} from '@suaron/shared';
import { api } from '../../lib/api.ts';
import { SettingsBadgeSummary } from '../settings/GameSettingsModal.tsx';
import { ModalDialog } from '../ui/ModalDialog.tsx';

interface CreateGameModalProps {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  defaultCategoryId: string;
  initialMode?: GameMode;
  settings: GameSettings;
  onOpenSettings: () => void;
  onCreate: (payload: {
    categoryId: string;
    mode: GameMode;
    hostRole: HostRoleMode;
    blueName: string;
    redName: string;
    scenarioTitle?: string;
    scenarioDescription?: string;
    settings: GameSettings;
  }) => Promise<boolean>;
  busy: boolean;
}

export function CreateGameModal({
  open,
  onClose,
  categories,
  defaultCategoryId,
  initialMode = 'local',
  settings,
  onOpenSettings,
  onCreate,
  busy,
}: CreateGameModalProps) {
  const [categoryId, setCategoryId] = useState(defaultCategoryId);
  const [mode, setMode] = useState<GameMode>(initialMode);
  const [hostRole, setHostRole] = useState<HostRoleMode>('blue');
  const [blueName, setBlueName] = useState('Mavi Takım');
  const [redName, setRedName] = useState('Kırmızı Takım');
  const [scenarios, setScenarios] = useState<ScenarioOption[]>([]);
  const [selectedScenarioId, setSelectedScenarioId] = useState('');

  useEffect(() => {
    if (open) {
      setCategoryId(defaultCategoryId || categories[0]?.id || '');
      setMode(initialMode);
      setSelectedScenarioId('');
    }
  }, [open, defaultCategoryId, initialMode, categories]);

  useEffect(() => {
    if (!open || !categoryId) return;
    let cancelled = false;
    void api
      .listScenarios(categoryId)
      .then((list) => {
        if (!cancelled) {
          setScenarios(list);
          setSelectedScenarioId('');
        }
      })
      .catch(() => {
        if (!cancelled) setScenarios([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, categoryId]);

  const selectedCategory = categories.find((c) => c.id === categoryId);
  const selectedScenario = scenarios.find((s) => s.id === selectedScenarioId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryId) return;
    const ok = await onCreate({
      categoryId,
      mode,
      hostRole,
      blueName: blueName.trim() || 'Mavi Takım',
      redName: redName.trim() || 'Kırmızı Takım',
      scenarioTitle: selectedScenario?.title,
      scenarioDescription: selectedScenario?.description,
      settings,
    });
    if (ok) {
      onClose();
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Yeni Açık Artırma Oluştur"
      subtitle="Kategoriyi, oyun modunu ve takım isimlerini belirleyin."
      maxWidth="38rem"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        <div>
          <span className="mb-2 block text-xs font-semibold tracking-wider text-[#9BA4B5] uppercase">
            Oyun Modu
          </span>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMode('local')}
              className={`flex flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left transition ${
                mode === 'local'
                  ? 'border-[#F5C542] bg-[#F5C542]/12 text-white'
                  : 'border-white/10 bg-[#0B0D12]/60 text-[#9BA4B5] hover:border-white/25'
              }`}
            >
              <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
                <Monitor className="h-4 w-4 text-[#F5C542]" aria-hidden="true" />
                <span>Aynı Ekran (Yayın / Lokal)</span>
              </div>
              <p className="text-xs leading-relaxed">
                İki takım aynı ekrandan sırayla veya moderatörle oynar.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMode('online')}
              className={`flex flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left transition ${
                mode === 'online'
                  ? 'border-[#2196F3] bg-[#2196F3]/12 text-white'
                  : 'border-white/10 bg-[#0B0D12]/60 text-[#9BA4B5] hover:border-white/25'
              }`}
            >
              <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
                <Wifi className="h-4 w-4 text-[#2196F3]" aria-hidden="true" />
                <span>Online Oda (Çoklu Cihaz)</span>
              </div>
              <p className="text-xs leading-relaxed">
                Oda kodu ile farklı bilgisayarlardan canlı bağlanın.
              </p>
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="create-category"
            className="block text-xs font-semibold text-white/90"
          >
            Kategori Seçimi
          </label>
          <select
            id="create-category"
            required
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="suaron-input mt-1.5 w-full rounded-xl border border-white/15 bg-[#0B0D12] px-3.5 py-2.5 text-base text-white outline-none focus:border-[#F5C542] sm:text-sm"
          >
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.icon} {cat.name} ({cat.characterCount ?? 0} karakter)
              </option>
            ))}
          </select>
          {selectedCategory ? (
            <p className="mt-1.5 text-xs text-[#9BA4B5]">
              {selectedCategory.description}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="create-scenario"
            className="block text-xs font-semibold text-white/90"
          >
            Maç Senaryosu &amp; Tema
          </label>
          <select
            id="create-scenario"
            value={selectedScenarioId}
            onChange={(e) => setSelectedScenarioId(e.target.value)}
            className="suaron-input mt-1.5 w-full rounded-xl border border-white/15 bg-[#0B0D12] px-3.5 py-2.5 text-base text-white outline-none focus:border-[#F5C542] sm:text-sm"
          >
            <option value="">
              🎲 Rastgele Senaryo (Her Maç Farklı Kartlar &amp; Farklı Konsept)
            </option>
            {scenarios.map((sc) => (
              <option key={sc.id} value={sc.id}>
                {sc.title}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-xs text-[#9BA4B5]">
            {selectedScenario
              ? selectedScenario.description
              : 'Sunucu her maçta bu kategoriden taze bir senaryo ve önceki maçlarda görmediğin kartları seçer.'}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="create-blue-name"
              className="block text-xs font-semibold text-[#60A5FA]"
            >
              Yarışmacı 1 (Mavi Takım)
            </label>
            <input
              id="create-blue-name"
              type="text"
              required
              maxLength={32}
              value={blueName}
              onChange={(e) => setBlueName(e.target.value)}
              className="suaron-input mt-1.5 w-full rounded-xl border border-[#2196F3]/40 bg-[#0B0D12] px-3.5 py-2 text-base text-white outline-none focus:border-[#2196F3] sm:text-sm"
            />
            <div className="suaron-field-error">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Lütfen Mavi Takım adını girin.</span>
            </div>
          </div>

          <div>
            <label
              htmlFor="create-red-name"
              className="block text-xs font-semibold text-[#F87171]"
            >
              Yarışmacı 2 (Kırmızı Takım)
            </label>
            <input
              id="create-red-name"
              type="text"
              required
              maxLength={32}
              value={redName}
              onChange={(e) => setRedName(e.target.value)}
              className="suaron-input mt-1.5 w-full rounded-xl border border-[#F44336]/40 bg-[#0B0D12] px-3.5 py-2 text-base text-white outline-none focus:border-[#F44336] sm:text-sm"
            />
            <div className="suaron-field-error">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Lütfen Kırmızı Takım adını girin.</span>
            </div>
          </div>
        </div>

        {mode === 'online' ? (
          <div className="rounded-2xl border border-[#2196F3]/25 bg-[#2196F3]/8 p-3.5">
            <span className="block text-xs font-semibold text-sky-300">
              Online Odada Sizin Rolünüz
            </span>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-[#0B0D12]/60 px-3 py-2 text-xs text-white">
                <input
                  type="radio"
                  name="hostRole"
                  checked={hostRole === 'blue'}
                  onChange={() => setHostRole('blue')}
                />
                <span>Mavi Takım + Oda Yöneticisi</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-[#0B0D12]/60 px-3 py-2 text-xs text-white">
                <input
                  type="radio"
                  name="hostRole"
                  checked={hostRole === 'host'}
                  onChange={() => setHostRole('host')}
                />
                <span>Yalnızca Sunucu / Hakem</span>
              </label>
            </div>
          </div>
        ) : null}

        <div className="rounded-2xl border border-white/10 bg-[#0B0D12]/60 p-3.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-white/85">
              Aktif Oyun Kuralları
            </span>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#F5C542] hover:underline"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kuralları Özelleştir</span>
            </button>
          </div>
          <SettingsBadgeSummary settings={settings} />
        </div>

        <div className="flex flex-col-reverse items-stretch justify-end gap-2.5 border-t border-white/10 pt-4 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/15 px-4 py-2.5 text-sm font-medium text-white/80 hover:bg-white/5"
          >
            Vazgeç
          </button>
          <button
            type="submit"
            disabled={busy || (selectedCategory?.characterCount ?? 0) === 0}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F5C542] px-5 py-2.5 text-sm font-bold text-[#0B0D12] shadow-lg shadow-[#F5C542]/20 transition hover:bg-[#fbd462] disabled:opacity-50"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>
              {busy
                ? 'Hazırlanıyor...'
                : mode === 'online'
                  ? 'Online Odayı Aç'
                  : 'Açık Artırmayı Başlat'}
            </span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
