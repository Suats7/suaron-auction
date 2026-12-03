import { useEffect, useState } from 'react';
import { AlertCircle, Check, Upload } from 'lucide-react';
import type { Category, Character } from '@suaron/shared';
import { api } from '../../lib/api.ts';
import { CharacterPortrait } from '../ui/CharacterPortrait.tsx';
import { ModalDialog } from '../ui/ModalDialog.tsx';

interface CharacterFormModalProps {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  defaultCategoryId: string;
  editingCharacter: Character | null;
  onSave: (payload: {
    id?: string;
    categoryId: string;
    name: string;
    description: string;
    imageUrl: string;
    basePrice: number | null;
  }) => Promise<boolean>;
  onNotify: (kind: 'success' | 'error' | 'info', msg: string) => void;
}

export function CharacterFormModal({
  open,
  onClose,
  categories,
  defaultCategoryId,
  editingCharacter,
  onSave,
  onNotify,
}: CharacterFormModalProps) {
  const [categoryId, setCategoryId] = useState(defaultCategoryId);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [basePrice, setBasePrice] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      if (editingCharacter) {
        setCategoryId(editingCharacter.categoryId);
        setName(editingCharacter.name);
        setDescription(editingCharacter.description);
        setImageUrl(editingCharacter.imageUrl);
        setBasePrice(
          editingCharacter.basePrice !== null
            ? String(editingCharacter.basePrice)
            : ''
        );
      } else {
        setCategoryId(defaultCategoryId || categories[0]?.id || '');
        setName('');
        setDescription('');
        setImageUrl('');
        setBasePrice('');
      }
    }
  }, [open, editingCharacter, defaultCategoryId, categories]);

  const selectedCategory = categories.find((c) => c.id === categoryId);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploadedUrl = await api.uploadImage(file);
      setImageUrl(uploadedUrl);
      onNotify('success', 'Görsel yüklendi.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Görsel yüklenemedi.'
      );
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const parsedPrice = basePrice.trim()
        ? Math.max(0, Math.floor(Number(basePrice)))
        : null;
      const ok = await onSave({
        id: editingCharacter?.id,
        categoryId,
        name: name.trim(),
        description: description.trim(),
        imageUrl: imageUrl.trim(),
        basePrice: Number.isNaN(parsedPrice) ? null : parsedPrice,
      });
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editingCharacter ? 'Karakteri Düzenle' : 'Yeni Karakter Ekle'}
      subtitle="Görsel URL girebilir, dosya yükleyebilir veya otomatik SUARON kart portresi kullanabilirsiniz."
      maxWidth="44rem"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="grid gap-5 md:grid-cols-[190px_1fr]"
      >
        <div className="space-y-3">
          <div className="mx-auto w-full max-w-[190px]">
            <CharacterPortrait
              name={name || 'Yeni Karakter'}
              imageUrl={imageUrl}
              accentColor={selectedCategory?.accentColor ?? '#F5C542'}
            />
          </div>

          <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#0B0D12] px-3 py-2 text-xs font-semibold text-white/90 transition hover:border-[#F5C542]/50 hover:text-[#F5C542]">
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{uploading ? 'Yükleniyor...' : 'Görsel Yükle'}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              disabled={uploading}
              onChange={(e) => void handleFileUpload(e)}
              className="sr-only"
            />
          </label>
        </div>

        <div className="space-y-4">
          <div>
            <label
              htmlFor="char-category"
              className="block text-xs font-semibold text-white/90"
            >
              Kategori (Taşımak için değiştirin)
            </label>
            <select
              id="char-category"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#0B0D12] px-3.5 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.icon} {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="char-name"
              className="block text-xs font-semibold text-white/90"
            >
              Karakter / Nesne Adı
            </label>
            <input
              id="char-name"
              type="text"
              required
              maxLength={80}
              placeholder="Örn: Nikola Tesla"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="suaron-input mt-1.5 w-full rounded-xl border border-white/15 bg-[#0B0D12] px-3.5 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
            />
            <div className="suaron-field-error">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Karakter adı zorunludur.</span>
            </div>
          </div>

          <div>
            <label
              htmlFor="char-image"
              className="block text-xs font-semibold text-white/90"
            >
              Görsel URL (Boş = Otomatik SUARON Portresi)
            </label>
            <input
              id="char-image"
              type="text"
              placeholder="https://... veya boş bırakın"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#0B0D12] px-3.5 py-2 text-sm text-white placeholder-[#9BA4B5]/50 outline-none focus:border-[#F5C542]"
            />
          </div>

          <div>
            <label
              htmlFor="char-base-price"
              className="block text-xs font-semibold text-white/90"
            >
              İsteğe Bağlı Başlangıç / Referans Değeri
            </label>
            <input
              id="char-base-price"
              type="number"
              min={0}
              max={10000}
              placeholder="İsteğe bağlı (ör: 5)"
              value={basePrice}
              onChange={(e) => setBasePrice(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#0B0D12] px-3.5 py-2 text-sm text-white placeholder-[#9BA4B5]/50 outline-none focus:border-[#F5C542]"
            />
          </div>

          <div>
            <label
              htmlFor="char-desc"
              className="block text-xs font-semibold text-white/90"
            >
              Açıklama
            </label>
            <textarea
              id="char-desc"
              rows={3}
              maxLength={320}
              placeholder="Karakter hakkında kısa açıklama..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#0B0D12] px-3.5 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-white/80 hover:bg-white/5"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="inline-flex items-center gap-2 rounded-xl bg-[#F5C542] px-5 py-2 text-sm font-bold text-[#0B0D12] hover:bg-[#fbd462] disabled:opacity-50"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? 'Kaydediliyor...' : 'Kaydet'}</span>
            </button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}
