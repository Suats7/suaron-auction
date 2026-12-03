import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  FileText,
  Flag,
  ShieldCheck,
} from 'lucide-react';
import type { ReportTargetType } from '@suaron/shared';
import { api } from '../../lib/api.ts';
import { ModalDialog } from '../ui/ModalDialog.tsx';

export type LegalTab = 'privacy' | 'terms' | 'report';

interface LegalModalProps {
  open: boolean;
  initialTab?: LegalTab;
  onClose: () => void;
  onNotify: (kind: 'success' | 'error' | 'info', msg: string) => void;
}

export function LegalModal({
  open,
  initialTab = 'privacy',
  onClose,
  onNotify,
}: LegalModalProps) {
  const [tab, setTab] = useState<LegalTab>(initialTab);
  const [targetType, setTargetType] = useState<ReportTargetType>('character');
  const [targetName, setTargetName] = useState('');
  const [reason, setReason] = useState('Telif / Marka İhlali İddiası');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.submitReport({
        targetType,
        targetName: targetName.trim(),
        reason: reason.trim(),
        details: details.trim(),
      });
      onNotify(
        'success',
        'Bildiriminiz alındı. İnceleme ekibine iletildi.'
      );
      setTargetName('');
      setDetails('');
      onClose();
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Bildirim gönderilemedi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Yasal Bilgilendirme & İçerik Bildirimi"
      subtitle="SUARON AUCTION şeffaflık, KVKK ve mağaza uyumluluğu bilgileri."
      maxWidth="44rem"
    >
      <div className="space-y-5">
        <div
          role="tablist"
          aria-label="Yasal bilgi sekmeleri"
          className="grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-[#0B0D12] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'privacy'}
            onClick={() => setTab('privacy')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
              tab === 'privacy'
                ? 'bg-[#F5C542] text-[#0B0D12]'
                : 'text-[#9BA4B5] hover:text-white'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Gizlilik & KVKK</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'terms'}
            onClick={() => setTab('terms')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
              tab === 'terms'
                ? 'bg-[#F5C542] text-[#0B0D12]'
                : 'text-[#9BA4B5] hover:text-white'
            }`}
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kullanım Şartları</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'report'}
            onClick={() => setTab('report')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
              tab === 'report'
                ? 'bg-[#F44336] text-white'
                : 'text-[#9BA4B5] hover:text-white'
            }`}
          >
            <Flag className="h-3.5 w-3.5" aria-hidden="true" />
            <span>İçerik Bildir</span>
          </button>
        </div>

        {tab === 'privacy' ? (
          <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0B0D12]/80 p-4 text-sm leading-relaxed text-[#CBD5E1]">
            <h2 className="font-display text-base font-bold text-white uppercase">
              Gizlilik ve KVKK Aydınlatma Özeti
            </h2>
            <p>
              SUARON AUCTION yalnızca oyunu çalıştırmak için gereken minimum
              veriyi işler: takma adlar, oyun içi oda durumu ve yeniden bağlanma
              için tarayıcıda tutulan anonim oturum belirteçleri
              (<code className="text-[#F5C542]">localStorage</code> /{' '}
              <code className="text-[#F5C542]">sessionStorage</code>).
            </p>
            <ul className="list-disc space-y-1.5 pl-5 text-xs text-[#9BA4B5]">
              <li>
                Hesap açma, e-posta, telefon numarası, konum veya banka kartı
                bilgisi toplanmaz.
              </li>
              <li>
                Özel oda kodları genel listelerde paylaşılmaz; yalnızca odayı
                oluşturan veya davet linkini paylaşan kullanıcılar görür.
              </li>
              <li>
                Sunucu güvenliği kapsamında hız sınırlama (rate-limit) amacıyla
                anlık IP istek sayaçları kısa süreli bellekte tutulabilir.
              </li>
            </ul>
          </div>
        ) : null}

        {tab === 'terms' ? (
          <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0B0D12]/80 p-4 text-sm leading-relaxed text-[#CBD5E1]">
            <h2 className="font-display text-base font-bold text-white uppercase">
              Kullanım Şartları & Sanal Kredi Beyanı
            </h2>
            <p>
              Bu uygulama tamamen eğlence ve strateji amaçlı iki kişilik bir
              parti oyunudur. Oyun içi bütçe ve teklifler yalnızca sanal kredi
              (<strong className="text-[#F5C542]">CR</strong>) puanıdır; gerçek
              para yatırma, çekme, bahis veya nakit ödül mekanizması içermez.
            </p>
            <ul className="list-disc space-y-1.5 pl-5 text-xs text-[#9BA4B5]">
              <li>
                Varsayılan olarak sunulan 10 kategori paketi kamu malı ve genel
                kültür temalıdır.
              </li>
              <li>
                Kullanıcılar tarafından oluşturulan özel kategori veya kartların
                telif ve kişilik haklarına uygunluğundan ilgili içeriği ekleyen
                yönetici sorumludur.
              </li>
              <li>
                Hak ihlali veya uygunsuz içerik şüphesinde{' '}
                <strong className="text-white">İçerik Bildir</strong> sekmesini
                kullanarak kaldırma talebi iletebilirsiniz.
              </li>
            </ul>
          </div>
        ) : null}

        {tab === 'report' ? (
          <form
            onSubmit={(e) => void handleSubmitReport(e)}
            className="space-y-4 rounded-2xl border border-white/10 bg-[#0B0D12]/80 p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="report-type"
                  className="block text-xs font-semibold text-white/90"
                >
                  Bildirim Türü
                </label>
                <select
                  id="report-type"
                  value={targetType}
                  onChange={(e) =>
                    setTargetType(e.target.value as ReportTargetType)
                  }
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#151922] px-3 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
                >
                  <option value="character">Karakter / Kart</option>
                  <option value="category">Kategori</option>
                  <option value="room">Oda / Oyuncu Adı</option>
                  <option value="other">Diğer</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="report-reason"
                  className="block text-xs font-semibold text-white/90"
                >
                  Gerekçe
                </label>
                <select
                  id="report-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#151922] px-3 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
                >
                  <option value="Telif / Marka İhlali İddiası">
                    Telif / Marka İhlali İddiası
                  </option>
                  <option value="Uygunsuz veya Kötüye Kullanım İçeriği">
                    Uygunsuz veya Kötüye Kullanım İçeriği
                  </option>
                  <option value="Hatalı Bilgi / Teknik Sorun">
                    Hatalı Bilgi / Teknik Sorun
                  </option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="report-target"
                className="block text-xs font-semibold text-white/90"
              >
                Bildirilen Öğe Adı
              </label>
              <input
                id="report-target"
                type="text"
                required
                maxLength={80}
                placeholder="Örn: Kategori veya kart adı..."
                value={targetName}
                onChange={(e) => setTargetName(e.target.value)}
                className="suaron-input mt-1.5 w-full rounded-xl border border-white/15 bg-[#151922] px-3.5 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
              />
              <div className="suaron-field-error">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Lütfen bildirilen öğe adını yazın.</span>
              </div>
            </div>

            <div>
              <label
                htmlFor="report-details"
                className="block text-xs font-semibold text-white/90"
              >
                Açıklama (İsteğe bağlı)
              </label>
              <textarea
                id="report-details"
                rows={3}
                maxLength={500}
                placeholder="İnceleme için ek bilgi paylaşabilirsiniz..."
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#151922] px-3.5 py-2 text-sm text-white outline-none focus:border-[#F5C542]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-white/80 hover:bg-white/5"
              >
                Kapat
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F44336] px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{submitting ? 'Gönderiliyor...' : 'Bildirimi Gönder'}</span>
              </button>
            </div>
          </form>
        ) : null}
      </div>
    </ModalDialog>
  );
}
