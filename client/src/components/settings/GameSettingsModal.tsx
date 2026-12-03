import { useEffect, useState } from 'react';
import { Check, RotateCcw, SlidersHorizontal, Sparkles } from 'lucide-react';
import {
  DEFAULT_GAME_SETTINGS,
  RULE_PRESETS,
  type CurrencySymbol,
  type FirstTurnPolicy,
  type GameSettings,
  type PassRule,
  type StartingPriceMode,
  type TurnRule,
  type UnsoldHandling,
  type WinnerRule,
} from '@suaron/shared';
import { ModalDialog } from '../ui/ModalDialog.tsx';

interface GameSettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: GameSettings;
  onSave: (next: GameSettings) => Promise<void> | void;
  isLiveRoomEdit?: boolean;
  canEdit?: boolean;
}

export function GameSettingsModal({
  open,
  onClose,
  settings,
  onSave,
  isLiveRoomEdit = false,
  canEdit = true,
}: GameSettingsModalProps) {
  const [draft, setDraft] = useState<GameSettings>(settings);
  const [asymmetric, setAsymmetric] = useState(
    settings.blueStartingBudget !== null || settings.redStartingBudget !== null
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(settings);
      setAsymmetric(
        settings.blueStartingBudget !== null ||
          settings.redStartingBudget !== null
      );
    }
  }, [open, settings]);

  const applyPreset = (presetSettings: Partial<GameSettings>) => {
    const merged: GameSettings = {
      ...DEFAULT_GAME_SETTINGS,
      ...draft,
      ...presetSettings,
      quickBidSteps: presetSettings.quickBidSteps
        ? [...presetSettings.quickBidSteps]
        : draft.quickBidSteps,
    };
    setDraft(merged);
    setAsymmetric(
      merged.blueStartingBudget !== null || merged.redStartingBudget !== null
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: GameSettings = {
        ...draft,
        blueStartingBudget: asymmetric
          ? (draft.blueStartingBudget ?? draft.startingBudget)
          : null,
        redStartingBudget: asymmetric
          ? (draft.redStartingBudget ?? draft.startingBudget)
          : null,
      };
      await onSave(payload);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Oyun Ayarları ve Açık Artırma Kuralları"
      subtitle={
        isLiveRoomEdit
          ? 'Oda kuralları lobi aşamasında veya oyun duraklatıldığında güncellenebilir.'
          : 'Yeni oyunlarda kullanılacak varsayılan bütçe, teklif sırası, pas ve kazanan kurallarını belirleyin.'
      }
      maxWidth="52rem"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
        <section>
          <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold tracking-wider text-[#F5C542] uppercase">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Hazır Kural Profilleri</span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {RULE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={!canEdit}
                onClick={() => applyPreset(preset.settings)}
                className="rounded-xl border border-white/10 bg-[#0B0D12]/80 p-3 text-left transition hover:border-[#F5C542]/60 hover:bg-[#1C2230] disabled:opacity-50"
              >
                <div className="font-display text-sm font-bold text-white">
                  {preset.name}
                </div>
                <div className="mt-1 text-xs leading-relaxed text-[#9BA4B5]">
                  {preset.description}
                </div>
              </button>
            ))}
          </div>
        </section>

        <section className="grid gap-4 rounded-2xl border border-white/10 bg-[#0B0D12]/60 p-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="setting-budget"
              className="block text-xs font-semibold text-white/90"
            >
              Başlangıç Bütçesi
            </label>
            <input
              id="setting-budget"
              type="number"
              min={1}
              max={100000}
              required
              disabled={!canEdit}
              value={draft.startingBudget}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  startingBudget: Math.max(1, Number(e.target.value) || 1),
                }))
              }
              className="suaron-input mt-1.5 w-full rounded-xl border border-white/15 bg-[#151922] px-3 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
            />
          </div>

          <div>
            <label
              htmlFor="setting-currency"
              className="block text-xs font-semibold text-white/90"
            >
              Para Birimi Sembolü
            </label>
            <select
              id="setting-currency"
              disabled={!canEdit}
              value={draft.currencySymbol}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  currencySymbol: e.target.value as CurrencySymbol,
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#151922] px-3 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
            >
              <option value="CR">CR (Sanal Kredi - Önerilen)</option>
              <option value="P">P (Puan)</option>
              <option value="$">$ (Sembol)</option>
              <option value="₺">₺ (TL Sembolü)</option>
              <option value="€">€ (Euro Sembolü)</option>
              <option value="M$">M$ (Milyon)</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-white/90">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={asymmetric}
                onChange={(e) => setAsymmetric(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              <span>Takımlara farklı başlangıç bütçesi tanımla</span>
            </label>
          </div>

          {asymmetric ? (
            <>
              <div>
                <label
                  htmlFor="setting-blue-budget"
                  className="block text-xs font-semibold text-[#60A5FA]"
                >
                  Mavi Takım Bütçesi
                </label>
                <input
                  id="setting-blue-budget"
                  type="number"
                  min={1}
                  max={100000}
                  disabled={!canEdit}
                  value={draft.blueStartingBudget ?? draft.startingBudget}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      blueStartingBudget: Math.max(
                        1,
                        Number(e.target.value) || 1
                      ),
                    }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-[#2196F3]/40 bg-[#151922] px-3 py-2 text-sm text-white outline-none focus:border-[#2196F3]"
                />
              </div>
              <div>
                <label
                  htmlFor="setting-red-budget"
                  className="block text-xs font-semibold text-[#F87171]"
                >
                  Kırmızı Takım Bütçesi
                </label>
                <input
                  id="setting-red-budget"
                  type="number"
                  min={1}
                  max={100000}
                  disabled={!canEdit}
                  value={draft.redStartingBudget ?? draft.startingBudget}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      redStartingBudget: Math.max(
                        1,
                        Number(e.target.value) || 1
                      ),
                    }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-[#F44336]/40 bg-[#151922] px-3 py-2 text-sm text-white outline-none focus:border-[#F44336]"
                />
              </div>
            </>
          ) : null}
        </section>

        <section className="grid gap-4 rounded-2xl border border-white/10 bg-[#0B0D12]/60 p-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="setting-increment"
              className="block text-xs font-semibold text-white/90"
            >
              Minimum Teklif Artışı
            </label>
            <input
              id="setting-increment"
              type="number"
              min={1}
              max={1000}
              disabled={!canEdit}
              value={draft.minBidIncrement}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  minBidIncrement: Math.max(1, Number(e.target.value) || 1),
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#151922] px-3 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
            />
          </div>

          <div>
            <label
              htmlFor="setting-start-price"
              className="block text-xs font-semibold text-white/90"
            >
              Açılış Teklifi Kuralı
            </label>
            <select
              id="setting-start-price"
              disabled={!canEdit}
              value={draft.startingPriceMode}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  startingPriceMode: e.target.value as StartingPriceMode,
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#151922] px-3 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
            >
              <option value="zero">0’dan Başla (Min artışla açılır)</option>
              <option value="character_base">Karakterin Taban Değerinden</option>
              <option value="fixed">Sabit Açılış Fiyatından</option>
            </select>
          </div>

          {draft.startingPriceMode === 'fixed' ? (
            <div>
              <label
                htmlFor="setting-fixed-price"
                className="block text-xs font-semibold text-white/90"
              >
                Sabit Açılış Fiyatı
              </label>
              <input
                id="setting-fixed-price"
                type="number"
                min={1}
                max={10000}
                disabled={!canEdit}
                value={draft.fixedStartingPrice}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    fixedStartingPrice: Math.max(
                      1,
                      Number(e.target.value) || 1
                    ),
                  }))
                }
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#151922] px-3 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
              />
            </div>
          ) : null}

          <div>
            <label
              htmlFor="setting-turn-rule"
              className="block text-xs font-semibold text-white/90"
            >
              Teklif Sırası Kuralı
            </label>
            <select
              id="setting-turn-rule"
              disabled={!canEdit}
              value={draft.turnRule}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  turnRule: e.target.value as TurnRule,
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#151922] px-3 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
            >
              <option value="alternating">Sıralı (Mavi ↔ Kırmızı)</option>
              <option value="free">Serbest Teklif (İlk basan verir)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="setting-first-turn"
              className="block text-xs font-semibold text-white/90"
            >
              Her Turda İlk Söz Hakkı
            </label>
            <select
              id="setting-first-turn"
              disabled={!canEdit}
              value={draft.firstTurnPolicy}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  firstTurnPolicy: e.target.value as FirstTurnPolicy,
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#151922] px-3 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
            >
              <option value="alternate_each_round">
                Her Karakterde Değişsin
              </option>
              <option value="always_blue">Daima Mavi Başlasın</option>
              <option value="always_red">Daima Kırmızı Başlasın</option>
              <option value="higher_budget_first">
                Yüksek Bütçeli Takım Başlasın
              </option>
            </select>
          </div>

          <div>
            <label
              htmlFor="setting-pass-rule"
              className="block text-xs font-semibold text-white/90"
            >
              Pas Geçme Davranışı
            </label>
            <select
              id="setting-pass-rule"
              disabled={!canEdit}
              value={draft.passRule}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  passRule: e.target.value as PassRule,
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#151922] px-3 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
            >
              <option value="instant_award">
                Pas Geçilince Karakter Anında Satılsın
              </option>
              <option value="manual_hammer">
                Pas Sonrası Yönetici Çekici Beklensin
              </option>
            </select>
          </div>

          <div>
            <label
              htmlFor="setting-unsold"
              className="block text-xs font-semibold text-white/90"
            >
              Teklifsiz Kalan Karakter
            </label>
            <select
              id="setting-unsold"
              disabled={!canEdit}
              value={draft.unsoldHandling}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  unsoldHandling: e.target.value as UnsoldHandling,
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#151922] px-3 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
            >
              <option value="skip">Açık Artırma Dışı Bırak (Atla)</option>
              <option value="award_free_turn">
                Tur Başlayana Ücretsiz (0) Ver
              </option>
            </select>
          </div>
        </section>

        <section className="grid gap-4 rounded-2xl border border-white/10 bg-[#0B0D12]/60 p-4 sm:grid-cols-2">
          <div className="sm:col-span-2 rounded-xl border border-[#F5C542]/30 bg-[#F5C542]/8 p-3">
            <label className="flex cursor-pointer items-start gap-2.5 text-sm text-white">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={draft.equalSquadMode}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    equalSquadMode: e.target.checked,
                    maxRosterSize: e.target.checked
                      ? (p.maxRosterSize ?? 5)
                      : p.maxRosterSize,
                  }))
                }
                className="mt-0.5 h-4 w-4 rounded"
              />
              <span>
                <strong className="block text-xs font-bold text-[#F5C542] uppercase">
                  Eşit Kadro Kuralı (5 vs 5 / N vs N)
                </strong>
                <span className="mt-0.5 block text-xs text-[#9BA4B5]">
                  İki takım da aynı sayıda kartla bitirir. Biri tüm bütçesini
                  harcasa bile diğer oyuncu kartları alabilir veya rakibe 0
                  krediyle bırakabilir; kadrosu dolan olursa kalan kartlar
                  otomatik diğerine geçer.
                </span>
              </span>
            </label>
          </div>

          <div>
            <label
              htmlFor="setting-char-limit"
              className="block text-xs font-semibold text-white/90"
            >
              Tur Karakter Limiti (Boş = Tümü)
            </label>
            <input
              id="setting-char-limit"
              type="number"
              min={1}
              max={200}
              disabled={!canEdit}
              placeholder="Tüm karakterler"
              value={draft.characterLimit ?? ''}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  characterLimit: e.target.value
                    ? Math.max(1, Number(e.target.value))
                    : null,
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#151922] px-3 py-2 text-sm text-white placeholder-[#9BA4B5]/60 outline-none focus:border-[#F5C542]"
            />
          </div>

          <div>
            <label
              htmlFor="setting-roster-limit"
              className="block text-xs font-semibold text-white/90"
            >
              Oyuncu Kadro Limiti (Boş = Sınırsız)
            </label>
            <input
              id="setting-roster-limit"
              type="number"
              min={1}
              max={100}
              disabled={!canEdit}
              placeholder="Sınırsız"
              value={draft.maxRosterSize ?? ''}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  maxRosterSize: e.target.value
                    ? Math.max(1, Number(e.target.value))
                    : null,
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#151922] px-3 py-2 text-sm text-white placeholder-[#9BA4B5]/60 outline-none focus:border-[#F5C542]"
            />
          </div>

          <div>
            <label
              htmlFor="setting-timer"
              className="block text-xs font-semibold text-white/90"
            >
              Teklif Süresi (Saniye, Boş = Süresiz)
            </label>
            <input
              id="setting-timer"
              type="number"
              min={5}
              max={300}
              disabled={!canEdit}
              placeholder="Süresiz"
              value={draft.roundTimerSeconds ?? ''}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  roundTimerSeconds: e.target.value
                    ? Math.max(5, Number(e.target.value))
                    : null,
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#151922] px-3 py-2 text-sm text-white placeholder-[#9BA4B5]/60 outline-none focus:border-[#F5C542]"
            />
          </div>

          <div>
            <label
              htmlFor="setting-winner-rule"
              className="block text-xs font-semibold text-white/90"
            >
              Kazanan Belirleme Yöntemi
            </label>
            <select
              id="setting-winner-rule"
              disabled={!canEdit}
              value={draft.winnerRule}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  winnerRule: e.target.value as WinnerRule,
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#151922] px-3 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
            >
              <option value="roster_comparison">
                Kadro Karşılaştırması (Varsayılan / Oylama)
              </option>
              <option value="most_characters">En Çok Karakter Toplayan</option>
              <option value="highest_remaining_budget">
                En Yüksek Kalan Bütçe
              </option>
              <option value="highest_spend">En Yüksek Toplam Harcama</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <span className="block text-xs font-semibold text-white/90">
              Hızlı Artırma Butonları (+Adımlar)
            </span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {[0, 1, 2].map((idx) => (
                <input
                  key={idx}
                  type="number"
                  min={1}
                  max={1000}
                  disabled={!canEdit}
                  aria-label={`Hızlı artırma adımı ${idx + 1}`}
                  value={draft.quickBidSteps[idx] ?? 1}
                  onChange={(e) => {
                    const val = Math.max(1, Number(e.target.value) || 1);
                    setDraft((p) => {
                      const nextSteps: [number, number, number] = [
                        ...p.quickBidSteps,
                      ];
                      nextSteps[idx] = val;
                      return { ...p, quickBidSteps: nextSteps };
                    });
                  }}
                  className="rounded-xl border border-white/15 bg-[#151922] px-3 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
                />
              ))}
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => {
              setDraft(DEFAULT_GAME_SETTINGS);
              setAsymmetric(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-[#9BA4B5] transition hover:text-white disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Varsayılana Sıfırla</span>
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/15 bg-transparent px-4 py-2 text-sm font-medium text-white/80 hover:bg-white/5"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={!canEdit || saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#F5C542] px-4 py-2 text-sm font-bold text-[#0B0D12] transition hover:bg-[#fbd462] disabled:opacity-50"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>
                {saving
                  ? 'Kaydediliyor...'
                  : isLiveRoomEdit
                    ? 'Oda Kurallarını Güncelle'
                    : 'Ayarları Kaydet'}
              </span>
            </button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}

export function SettingsBadgeSummary({ settings }: { settings: GameSettings }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-[#9BA4B5]">
      <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1">
        <SlidersHorizontal className="h-3 w-3 text-[#F5C542]" aria-hidden="true" />
        Bütçe: {settings.blueStartingBudget ?? settings.startingBudget}
        {settings.currencySymbol} /{' '}
        {settings.redStartingBudget ?? settings.startingBudget}
        {settings.currencySymbol}
      </span>
      <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1">
        Min Artış: +{settings.minBidIncrement}
        {settings.currencySymbol}
      </span>
      <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1">
        {settings.turnRule === 'alternating' ? 'Sıralı Tur' : 'Serbest Teklif'}
      </span>
      <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1">
        {settings.passRule === 'instant_award' ? 'Pas = Satış' : 'Manuel Çekiç'}
      </span>
      {settings.equalSquadMode ? (
        <span className="rounded-lg border border-[#F5C542]/35 bg-[#F5C542]/12 px-2.5 py-1 font-bold text-[#F5C542]">
          Eşit Kadro ({settings.maxRosterSize ?? 5}v{settings.maxRosterSize ?? 5})
        </span>
      ) : null}
      {settings.roundTimerSeconds ? (
        <span className="rounded-lg border border-[#F5C542]/30 bg-[#F5C542]/10 px-2.5 py-1 text-[#F5C542]">
          Süre: {settings.roundTimerSeconds}sn
        </span>
      ) : null}
    </div>
  );
}
