import { describe, it, expect } from 'vitest';
import {
  dakikaya,
  saateCevir,
  tarihSaat,
  gunEkle,
  haftaninGunleri,
  ayTakvimi,
  gunKapaliMi,
  telefonTemizle,
  telefonGecerliMi,
  telefonYaz,
  cakisiyorMu,
  cakisanRandevu,
  randevuGecerliMi,
  bosSaatler,
  alternatifOner,
  yanYanaYerlestir,
  blokKonumu,
  hatirlatilacaklar,
  gunOzeti,
  siradakiRandevu,
  kalanSureYaz,
} from '../src/takvim.js';

// Salı, 8 Aralık 2026
const GUN = '2026-12-08';
const simdi = tarihSaat(GUN, '08:00');
const r = (id, calisan_id, bas, bit, ek = {}) => ({
  id, calisan_id, musteri_ad: `Müşteri ${id}`, durum: 'bekliyor', hizmet_fiyat: 300,
  baslangic: tarihSaat(GUN, bas), bitis: tarihSaat(GUN, bit), ...ek,
});
const randevular = [
  r(1, 1, '10:00', '10:45'),
  r(2, 1, '11:00', '12:30'),
  r(3, 2, '10:00', '11:00'),
  r(4, 1, '15:00', '16:00', { durum: 'iptal' }),
];
const yeni = (bas, bit, calisan_id = 1) => ({
  musteri_ad: 'Elif Yılmaz', telefon: '0532 123 45 67', calisan_id, hizmet_id: 1,
  baslangic: tarihSaat(GUN, bas), bitis: tarihSaat(GUN, bit),
});

describe('saat ve tarih', () => {
  it('saati dakikaya ve geri çevirir', () => {
    expect(dakikaya('09:30')).toBe(570);
    expect(saateCevir(570)).toBe('09:30');
    expect(saateCevir(dakikaya('18:05'))).toBe('18:05');
  });
  it('gün eklerken ay ve yıl geçişini bilir', () => {
    expect(gunEkle('2026-12-30', 3)).toBe('2027-01-02');
    expect(gunEkle('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('haftayı pazartesiden başlatır', () => {
    expect(haftaninGunleri(GUN)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
    expect(haftaninGunleri('2026-12-13')[0]).toBe('2026-12-07'); // pazar, haftanın son günü
  });
  it('ay takvimi 42 gün, pazartesiyle başlar', () => {
    const t = ayTakvimi(2026, 12);
    expect(t).toHaveLength(42);
    expect(t[0]).toEqual({ tarih: '2026-11-30', buAyda: false });
    expect(t[1]).toEqual({ tarih: '2026-12-01', buAyda: true });
  });
  it('pazar kapalı', () => {
    expect(gunKapaliMi('2026-12-13')).toBe(true);
    expect(gunKapaliMi(GUN)).toBe(false);
  });
});

describe('telefon', () => {
  it('farklı yazımları aynı biçime getirir', () => {
    expect(telefonTemizle('+90 532 123 45 67')).toBe('05321234567');
    expect(telefonTemizle('532-123-4567')).toBe('05321234567');
  });
  it('cep telefonunu tanır', () => {
    expect(telefonGecerliMi('0532 123 45 67')).toBe(true);
    expect(telefonGecerliMi('0212 123 45 67')).toBe(false);
    expect(telefonGecerliMi('0532 123')).toBe(false);
  });
  it('okunaklı yazar', () => expect(telefonYaz('05321234567')).toBe('0532 123 45 67'));
});

describe('cakisiyorMu', () => {
  const a = { baslangic: tarihSaat(GUN, '10:00'), bitis: tarihSaat(GUN, '10:30') };
  it('iç içe aralıklar çakışır', () => {
    expect(cakisiyorMu(a, { baslangic: tarihSaat(GUN, '10:15'), bitis: tarihSaat(GUN, '10:45') })).toBe(true);
    expect(cakisiyorMu(a, { baslangic: tarihSaat(GUN, '09:00'), bitis: tarihSaat(GUN, '12:00') })).toBe(true);
  });
  it('uç uca eklenen aralıklar çakışmaz', () => {
    expect(cakisiyorMu(a, { baslangic: tarihSaat(GUN, '10:30'), bitis: tarihSaat(GUN, '11:00') })).toBe(false);
    expect(cakisiyorMu(a, { baslangic: tarihSaat(GUN, '09:30'), bitis: tarihSaat(GUN, '10:00') })).toBe(false);
  });
});

describe('cakisanRandevu', () => {
  it('aynı çalışanın çakışan randevusunu bulur', () => {
    expect(cakisanRandevu(yeni('10:30', '11:15'), randevular).id).toBe(1);
  });
  it('başka çalışanın randevusu engel değildir', () => {
    expect(cakisanRandevu(yeni('10:00', '10:30', 3), randevular)).toBe(null);
  });
  it('iptal edilen randevu yer tutmaz', () => {
    expect(cakisanRandevu(yeni('15:00', '15:30'), randevular)).toBe(null);
  });
  it('düzenlenen randevu kendisiyle çakışmaz', () => {
    expect(cakisanRandevu({ ...yeni('10:15', '11:00'), id: 1 }, randevular, 1)).toBe(null);
  });
});

describe('randevuGecerliMi', () => {
  const baglam = { randevular, simdi };
  it('boş saate randevuyu kabul eder', () => {
    expect(randevuGecerliMi(yeni('14:00', '14:45'), baglam).gecerli).toBe(true);
  });
  it('çakışmada kimle çakıştığını söyler', () => {
    const k = randevuGecerliMi(yeni('11:30', '12:00'), baglam);
    expect(k.gecerli).toBe(false);
    expect(k.hata).toBe('Bu saat dolu: 11:00–12:30 arası Müşteri 2 ile çakışıyor.');
  });
  it('çalışma saatleri dışını reddeder', () => {
    expect(randevuGecerliMi(yeni('18:30', '19:15'), baglam).hata).toBe('Randevu 09:00 ile 19:00 arasında olmalı.');
    expect(randevuGecerliMi(yeni('08:30', '09:00'), baglam).gecerli).toBe(false);
  });
  it('tam kapanışta biten randevuyu kabul eder', () => {
    expect(randevuGecerliMi(yeni('18:00', '19:00'), baglam).gecerli).toBe(true);
  });
  it('geçmiş saati reddeder', () => {
    expect(randevuGecerliMi(yeni('13:00', '13:45'), { randevular, simdi: tarihSaat(GUN, '14:00') }).gecerli).toBe(false);
  });
  it('pazar gününü reddeder', () => {
    const pazar = { ...yeni('10:00', '10:30'), baslangic: tarihSaat('2026-12-13', '10:00'), bitis: tarihSaat('2026-12-13', '10:30') };
    expect(randevuGecerliMi(pazar, baglam).hata).toBe('Salon pazar günleri kapalı.');
  });
  it('geçersiz telefonu reddeder', () => {
    expect(randevuGecerliMi({ ...yeni('13:00', '13:30'), telefon: '123' }, baglam).gecerli).toBe(false);
  });
});

describe('bosSaatler', () => {
  it('dolu saatleri ve kapanıştan taşanları çıkarır', () => {
    const saatler = bosSaatler(GUN, 1, 45, randevular, simdi);
    expect(saatler.slice(0, 4)).toEqual(['09:00', '09:15', '14:00', '14:15']);
    expect(saatler.includes('10:00')).toBe(false);
    expect(saatler.at(-1)).toBe('18:15');
  });
  it('iptal edilen randevunun saatini boş sayar', () => {
    expect(bosSaatler(GUN, 1, 30, randevular, simdi).includes('15:00')).toBe(true);
  });
  it('geçmiş saatleri vermez', () => {
    expect(bosSaatler(GUN, 3, 30, [], tarihSaat(GUN, '17:50'))).toEqual(['18:00', '18:15', '18:30']);
  });
  it('pazar boş saat yoktur', () => {
    expect(bosSaatler('2026-12-13', 1, 30, [], simdi)).toEqual([]);
  });
});

describe('alternatifOner', () => {
  it('istenen saate en yakın boş saatleri, başka çalışanlar dahil önerir', () => {
    const oneriler = alternatifOner(GUN, '10:00', 45, [{ id: 1 }, { id: 2 }, { id: 3 }], randevular, simdi, 3);
    expect(oneriler[0]).toEqual({ calisan_id: 3, saat: '10:00' });
    expect(oneriler.every((o) => !(o.calisan_id === 1 && o.saat === '10:00'))).toBe(true);
  });
});

describe('yanYanaYerlestir', () => {
  it('çakışan blokları yan yana, ayrı olanları tek sütuna koyar', () => {
    const s = yanYanaYerlestir([randevular[0], randevular[2], randevular[1]]);
    const bul = (id) => s.find((b) => b.id === id);
    // Aynı anda başlayanlardan uzun süren solda durur
    expect([bul(3).sutun, bul(1).sutun]).toEqual([0, 1]);
    expect(bul(1).sutunSayisi).toBe(2);
    expect(bul(2).sutunSayisi).toBe(1); // 11:00'de başlar, 3 numara 11:00'de biter
  });
  it('boşalan sütunu yeniden kullanır', () => {
    const s = yanYanaYerlestir([r(1, 1, '09:00', '10:00'), r(2, 2, '09:00', '11:00'), r(3, 3, '10:00', '10:30')]);
    // 1 numara 10:00'da biter, 3 numara onun sütununa (1) yerleşir; 3. sütun açılmaz
    expect(s.find((b) => b.id === 1).sutun).toBe(1);
    expect(s.find((b) => b.id === 3).sutun).toBe(1);
    expect(s.every((b) => b.sutunSayisi === 2)).toBe(true);
  });
});

describe('blokKonumu', () => {
  it('açılıştan bu yana geçen dakikayı piksele çevirir', () => {
    expect(blokKonumu(randevular[0], 2)).toEqual({ ust: 120, yukseklik: 90 });
  });
});

describe('hatirlatilacaklar', () => {
  it('başlamasına N dakika kalan, hatırlatılmamış randevuları verir', () => {
    const an = tarihSaat(GUN, '09:50');
    expect(hatirlatilacaklar(randevular, an, 15, new Set()).map((x) => x.id)).toEqual([1, 3]);
    expect(hatirlatilacaklar(randevular, an, 15, new Set([1])).map((x) => x.id)).toEqual([3]);
  });
  it('başlamış ya da iptal edilmiş randevuyu hatırlatmaz', () => {
    expect(hatirlatilacaklar(randevular, tarihSaat(GUN, '10:05'), 60, new Set()).map((x) => x.id)).toEqual([2]);
    expect(hatirlatilacaklar(randevular, tarihSaat(GUN, '14:50'), 30, new Set())).toEqual([]);
  });
});

describe('gunOzeti', () => {
  it('iptalleri saymaz, gelmeyenleri ciroya katmaz, doluluğu hesaplar', () => {
    const liste = [...randevular, r(5, 3, '09:00', '10:00', { durum: 'gelmedi' })];
    const o = gunOzeti(liste, GUN, [{ id: 1 }, { id: 2 }, { id: 3 }]);
    expect(o.sayi).toBe(4);
    expect(o.ciro).toBe(900);
    expect(o.gelmeyen).toBe(1);
    expect(o.doluluk[0]).toEqual({ calisan_id: 1, oran: 135 / 600 });
  });
});

describe('sıradaki ve kalan süre', () => {
  it('şu andan sonraki ilk bekleyen randevuyu verir', () => {
    expect(siradakiRandevu(randevular, tarihSaat(GUN, '10:30')).id).toBe(2);
  });
  it('kalan süreyi okunaklı yazar', () => {
    expect(kalanSureYaz(tarihSaat(GUN, '10:00'), tarihSaat(GUN, '09:35'))).toBe('25 dk sonra');
    expect(kalanSureYaz(tarihSaat(GUN, '11:10'), tarihSaat(GUN, '10:00'))).toBe('1 sa 10 dk sonra');
    expect(kalanSureYaz(tarihSaat(GUN, '12:00'), tarihSaat(GUN, '10:00'))).toBe('2 sa sonra');
  });
});


describe('öğle arası', () => {
  it('öğle arasına taşan randevuyu reddeder', () => {
    const k = randevuGecerliMi(yeni('12:30', '13:15', 3), { randevular, simdi });
    expect(k.hata).toBe('13:00–14:00 öğle arası, randevu verilmez.');
  });
  it('öğle arasından hemen önce biten randevuyu kabul eder', () => {
    expect(randevuGecerliMi(yeni('12:15', '13:00', 3), { randevular, simdi }).gecerli).toBe(true);
  });
  it('öğle arasında boş saat göstermez', () => {
    const saatler = bosSaatler(GUN, 3, 30, [], simdi);
    expect(saatler.includes('12:30')).toBe(true);
    expect(saatler.includes('12:45')).toBe(false);
    expect(saatler.includes('13:30')).toBe(false);
    expect(saatler.includes('14:00')).toBe(true);
  });
});