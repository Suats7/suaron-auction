import { useEffect, useState } from 'react';
import { AlertCircle, Check } from 'lucide-react';
import type { Category } from '@suaron/shared';
import { ModalDialog } from '../ui/ModalDialog.tsx';

interface CategoryFormModalProps {
  open: boolean;
  onClose: () => void;
  editingCategory: Category | null;
  onSave: (payload: {
    id?: string;
    name: string;
    description: string;
    accentColor: string;
    icon: string;
  }) => Promise<boolean>;
}

const PRESET_ICONS = ['⚔️', '🎭', '🐺', '💀', '🛡️', '🦇', '⚽', '📺', '🎬', '🦁', '🏛️', '🔥', '👑', '🚀'];
const PRESET_COLORS = ['#F5C542', '#2196F3', '#F44336', '#10B981', '#A855F7', '#06B6D4', '#F59E0B'];

export function CategoryFormModal({
  open,
  onClose,
  editingCategory,
  onSave,
}: CategoryFormModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [accentColor, setAccentColor] = useState('#F5C542');
  const [icon, setIcon] = useState('⚔️');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      if (editingCategory) {
        setName(editingCategory.name);
        setDescription(editingCategory.description);
        setAccentColor(editingCategory.accentColor);
        setIcon(editingCategory.icon);
      } else {
        setName('');
        setDescription('');
        setAccentColor('#F5C542');
        setIcon('⚔️');
      }
    }
  }, [open, editingCategory]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const ok = await onSave({
        id: editingCategory?.id,
        name: name.trim(),
        description: description.trim(),
        accentColor,
        icon,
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
      title={editingCategory ? 'Kategoriyi Düzenle' : 'Yeni Kategori Oluştur'}
      subtitle="Özel kategorinizi oluşturup içine sınırsız karakter ekleyebilirsiniz."
      maxWidth="34rem"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label
            htmlFor="cat-name"
            className="block text-xs font-semibold text-white/90"
          >
            Kategori Adı
          </label>
          <input
            id="cat-name"
            type="text"
            required
            minLength={2}
            maxLength={60}
            placeholder="Örn: Anime Efsaneleri"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="suaron-input mt-1.5 w-full rounded-xl border border-white/15 bg-[#0B0D12] px-3.5 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
          />
          <div className="suaron-field-error">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Kategori adı en az 2 karakter olmalıdır.</span>
          </div>
        </div>

        <div>
          <label
            htmlFor="cat-desc"
            className="block text-xs font-semibold text-white/90"
          >
            Açıklama
          </label>
          <textarea
            id="cat-desc"
            rows={2}
            maxLength={240}
            placeholder="Kategori hakkında kısa bilgi..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#0B0D12] px-3.5 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
          />
        </div>

        <div>
          <span className="block text-xs font-semibold text-white/90">
            Simge Seçimi
          </span>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {PRESET_ICONS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setIcon(item)}
                className={`flex h-9 w-9 items-center justify-center rounded-xl border text-lg transition ${
                  icon === item
                    ? 'border-[#F5C542] bg-[#F5C542]/20'
                    : 'border-white/10 bg-[#0B0D12] hover:border-white/25'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="block text-xs font-semibold text-white/90">
            Vurgu Rengi
          </span>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {PRESET_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setAccentColor(color)}
                aria-label={`Renk ${color}`}
                className={`h-8 w-8 rounded-full border-2 transition ${
                  accentColor === color ? 'scale-110 border-white' : 'border-transparent'
                }`}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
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
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#F5C542] px-5 py-2 text-sm font-bold text-[#0B0D12] hover:bg-[#fbd462] disabled:opacity-50"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? 'Kaydediliyor...' : 'Kaydet'}</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
