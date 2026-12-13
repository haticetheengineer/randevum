// Randevum: saf fonksiyonlar. Ekrana ve Supabase'e dokunmaz, bu yüzden hepsi test edilebilir.
// Saatler "HH:MM", tarihler "YYYY-AA-GG" biçiminde ve bilgisayarın yerel saatindedir.

export const CALISMA = { acilis: '09:00', kapanis: '19:00', adim: 15 };
export const KAPALI_GUNLER = [0]; // 0 = Pazar
export const OGLE_ARASI = { baslangic: '13:00', bitis: '14:00' };
export const DURUMLAR = { bekliyor: 'Bekliyor', geldi: 'Geldi', gelmedi: 'Gelmedi', iptal: 'İptal' };

// ================= Saat ve tarih yardımcıları =================

/** "09:30" → 570 (gece yarısından beri geçen dakika) */
export function dakikaya(saat) {
  const [s, d] = saat.split(':').map(Number);
  return s * 60 + d;
}

/** 570 → "09:30" */
export function saateCevir(dakika) {
  const iki = (n) => String(n).padStart(2, '0');
  return `${iki(Math.floor(dakika / 60))}:${iki(dakika % 60)}`;
}

/** Date → "YYYY-AA-GG" (yerel saate göre) */
export function tarihAnahtari(tarih) {
  const t = new Date(tarih);
  const iki = (n) => String(n).padStart(2, '0');
  return `${t.getFullYear()}-${iki(t.getMonth() + 1)}-${iki(t.getDate())}`;
}

/** ("2026-12-08", "14:30") → o anın Date nesnesi (yerel saat) */
export function tarihSaat(tarih, saat) {
  const [y, a, g] = tarih.split('-').map(Number);
  const [s, d] = saat.split(':').map(Number);
  return new Date(y, a - 1, g, s, d);
}

/** Date → "14:30" */
export function saatYaz(tarih) {
  const t = new Date(tarih);
  return saateCevir(t.getHours() * 60 + t.getMinutes());
}

/** "2026-12-08" + 3 gün → "2026-12-11" (ay ve yıl geçişlerini bilir) */
export function gunEkle(tarih, gun) {
  const [y, a, g] = tarih.split('-').map(Number);
  return tarihAnahtari(new Date(y, a - 1, g + gun));
}

/** Tarihin haftasındaki 7 gün, Pazartesiden başlayarak */
export function haftaninGunleri(tarih) {
  const [y, a, g] = tarih.split('-').map(Number);
  const haftaGunu = (new Date(y, a - 1, g).getDay() + 6) % 7; // Pazartesi = 0
  return Array.from({ length: 7 }, (_, i) => gunEkle(tarih, i - haftaGunu));
}

/**
 * Küçük ay takvimi için 6 hafta × 7 gün. Pazartesiden başlar; önceki ve sonraki
 * aydan taşan günler de vardır (bu ayda mı bilgisiyle).
 */
export function ayTakvimi(yil, ay) {
  const ilk = `${yil}-${String(ay).padStart(2, '0')}-01`;
  const baslangic = haftaninGunleri(ilk)[0];
  return Array.from({ length: 42 }, (_, i) => {
    const gun = gunEkle(baslangic, i);
    return { tarih: gun, buAyda: Number(gun.slice(5, 7)) === ay };
  });
}

export function gunKapaliMi(tarih) {
  const [y, a, g] = tarih.split('-').map(Number);
  return KAPALI_GUNLER.includes(new Date(y, a - 1, g).getDay());
}

// ================= Telefon =================

/** Rakam dışını atar, başta 90 ya da 0 varsa düzeltir: "+90 532 123 45 67" → "05321234567" */
export function telefonTemizle(metin) {
  let r = String(metin ?? '').replace(/\D/g, '');
  if (r.startsWith('90') && r.length === 12) r = r.slice(2);
  if (r.length === 10 && r.startsWith('5')) r = `0${r}`;
  return r;
}

/** Türkiye cep telefonu mu? (05XX XXX XX XX) */
export function telefonGecerliMi(metin) {
  return /^05\d{9}$/.test(telefonTemizle(metin));
}

/** "05321234567" → "0532 123 45 67" */
export function telefonYaz(metin) {
  const r = telefonTemizle(metin);
  if (!/^05\d{9}$/.test(r)) return metin;
  return `${r.slice(0, 4)} ${r.slice(4, 7)} ${r.slice(7, 9)} ${r.slice(9)}`;
}

// ================= Çakışma =================

/**
 * İki zaman aralığı çakışıyor mu? Aralıklar [başlangıç, bitiş) biçimindedir:
 * 10:00-10:30 ile 10:30-11:00 çakışmaz (biri bitince öteki başlar).
 */

/** Verilen zaman aralığı öğle arasına denk geliyor mu? */
export function ogleArasinaDenkMi(tarih, baslangic, bitis) {
  const ogle = { baslangic: tarihSaat(tarih, OGLE_ARASI.baslangic), bitis: tarihSaat(tarih, OGLE_ARASI.bitis) };
  return cakisiyorMu({ baslangic, bitis }, ogle);
}
export function cakisiyorMu(a, b) {
  return new Date(a.baslangic) < new Date(b.bitis) && new Date(b.baslangic) < new Date(a.bitis);
}

/**
 * Yeni randevuyla çakışan ilk randevuyu bulur. Yalnızca aynı çalışana bakar;
 * iptal edilmiş randevular yer tutmaz. Düzenlenen randevu kendisiyle çakışmaz.
 * @returns {object | null}
 */
export function cakisanRandevu(yeni, randevular, haricId = null) {
  return randevular.find((r) =>
    r.id !== haricId && r.calisan_id === yeni.calisan_id && r.durum !== 'iptal' && cakisiyorMu(yeni, r)) ?? null;
}

/**
 * Randevuyu kaydetmeden önce kontrol eder.
 * @param {object} yeni  { musteri_ad, telefon, calisan_id, hizmet_id, baslangic: Date, bitis: Date }
 * @param {object} baglam  { randevular, simdi: Date, haricId }
 * @returns {{ gecerli: boolean, hata: string, cakisan?: object }}
 */
export function randevuGecerliMi(yeni, { randevular, simdi, haricId = null }) {
  const ad = (yeni.musteri_ad ?? '').trim();
  if (ad.length < 2 || ad.length > 60) return { gecerli: false, hata: 'Müşteri adı 2 ile 60 karakter arasında olmalı.' };
  if (!telefonGecerliMi(yeni.telefon ?? '')) return { gecerli: false, hata: 'Telefon 05XX XXX XX XX biçiminde olmalı.' };
  if (!yeni.calisan_id) return { gecerli: false, hata: 'Bir çalışan seç.' };
  if (!yeni.hizmet_id) return { gecerli: false, hata: 'Bir hizmet seç.' };

  const bas = new Date(yeni.baslangic);
  const bit = new Date(yeni.bitis);
  if (Number.isNaN(bas.getTime()) || bit <= bas) return { gecerli: false, hata: 'Geçerli bir tarih ve saat seç.' };
  if (haricId === null && bas < simdi) return { gecerli: false, hata: 'Geçmiş bir saate randevu verilemez.' };

  const gun = tarihAnahtari(bas);
  if (gunKapaliMi(gun)) return { gecerli: false, hata: 'Salon pazar günleri kapalı.' };
  const basDk = bas.getHours() * 60 + bas.getMinutes();
  const bitDk = tarihAnahtari(bit) === gun ? bit.getHours() * 60 + bit.getMinutes() : 24 * 60;
  if (basDk < dakikaya(CALISMA.acilis) || bitDk > dakikaya(CALISMA.kapanis)) {
    return { gecerli: false, hata: `Randevu ${CALISMA.acilis} ile ${CALISMA.kapanis} arasında olmalı.` };
  }
  if (ogleArasinaDenkMi(gun, bas, bit)) {
    return { gecerli: false, hata: `${OGLE_ARASI.baslangic}–${OGLE_ARASI.bitis} öğle arası, randevu verilmez.` };
  }
  const cakisan = cakisanRandevu(yeni, randevular, haricId);
  if (cakisan) {
    return {
      gecerli: false,
      hata: `Bu saat dolu: ${saatYaz(cakisan.baslangic)}–${saatYaz(cakisan.bitis)} arası ${cakisan.musteri_ad} ile çakışıyor.`,
      cakisan,
    };
  }
  return { gecerli: true, hata: '' };
}

/**
 * Bir çalışanın o gün, verilen süredeki hizmet için boş başlangıç saatleri.
 * Kapanıştan taşan, geçmişte kalan ve başka randevuyla çakışan saatler çıkarılır.
 * @param {string} tarih  "YYYY-AA-GG"
 * @param {number} calisanId
 * @param {number} sureDk
 * @param {object[]} randevular
 * @param {Date} simdi
 * @param {number | null} [haricId]  düzenlenen randevu
 * @returns {string[]}  ["09:00", "09:15", ...]
 */
export function bosSaatler(tarih, calisanId, sureDk, randevular, simdi, haricId = null) {
  if (gunKapaliMi(tarih)) return [];
  const sonuc = [];
  for (let dk = dakikaya(CALISMA.acilis); dk + sureDk <= dakikaya(CALISMA.kapanis); dk += CALISMA.adim) {
    const baslangic = tarihSaat(tarih, saateCevir(dk));
    if (baslangic < simdi) continue;
    const bitis = new Date(baslangic.getTime() + sureDk * 60000);
    if (ogleArasinaDenkMi(tarih, baslangic, bitis)) continue;
    if (!cakisanRandevu({ calisan_id: calisanId, baslangic, bitis }, randevular, haricId)) sonuc.push(saateCevir(dk));
  }
  return sonuc;
}

/**
 * Seçilen saat doluysa, bütün çalışanlar arasında o güne en yakın boş saatleri önerir.
 * @returns {{ calisan_id: number, saat: string }[]}
 */
export function alternatifOner(tarih, saat, sureDk, calisanlar, randevular, simdi, adet = 4) {
  const hedef = dakikaya(saat);
  const adaylar = [];
  for (const c of calisanlar) {
    for (const s of bosSaatler(tarih, c.id, sureDk, randevular, simdi)) {
      adaylar.push({ calisan_id: c.id, saat: s, fark: Math.abs(dakikaya(s) - hedef) });
    }
  }
  return adaylar
    .sort((a, b) => a.fark - b.fark || dakikaya(a.saat) - dakikaya(b.saat))
    .slice(0, adet)
    .map(({ calisan_id, saat: s }) => ({ calisan_id, saat: s }));
}

// ================= Takvim yerleşimi =================

/**
 * Aynı sütuna düşen ve zamanı çakışan blokları yan yana dizer (Google Takvim gibi).
 * Her bloğa sütun (0'dan başlar) ve o gruptaki sütun sayısı eklenir.
 * @param {{ baslangic: any, bitis: any }[]} bloklar
 * @returns {object[]}  { ...blok, sutun, sutunSayisi }
 */
export function yanYanaYerlestir(bloklar) {
  const sirali = [...bloklar].sort((a, b) => new Date(a.baslangic) - new Date(b.baslangic) || new Date(b.bitis) - new Date(a.bitis));
  const sonuc = [];
  let grup = [];
  let grupBitis = 0;

  const grubuKapat = () => {
    const sutunSayisi = Math.max(0, ...grup.map((b) => b.sutun + 1));
    for (const b of grup) sonuc.push({ ...b, sutunSayisi });
    grup = [];
  };

  for (const blok of sirali) {
    const bas = new Date(blok.baslangic).getTime();
    if (grup.length && bas >= grupBitis) grubuKapat();
    // Boşalan ilk sütuna yerleştir
    const doluSutunlar = new Set(grup.filter((g) => new Date(g.bitis).getTime() > bas).map((g) => g.sutun));
    let sutun = 0;
    while (doluSutunlar.has(sutun)) sutun++;
    grup.push({ ...blok, sutun });
    grupBitis = Math.max(grupBitis, new Date(blok.bitis).getTime());
  }
  if (grup.length) grubuKapat();
  return sonuc;
}

/**
 * Bloğun takvimdeki dikey konumu (piksel).
 * @param {object} randevu
 * @param {number} pikselPerDakika
 */
export function blokKonumu(randevu, pikselPerDakika) {
  const bas = new Date(randevu.baslangic);
  const basDk = bas.getHours() * 60 + bas.getMinutes();
  const sure = (new Date(randevu.bitis) - bas) / 60000;
  return { ust: (basDk - dakikaya(CALISMA.acilis)) * pikselPerDakika, yukseklik: sure * pikselPerDakika };
}

// ================= Hatırlatma =================

/**
 * Hatırlatılması gereken randevular: başlamasına en fazla N dakika kalmış,
 * henüz başlamamış, bekleyen ve daha önce hatırlatılmamış olanlar.
 * @param {object[]} randevular
 * @param {Date} simdi
 * @param {number} dakika
 * @param {Set<number>} gonderilenler  hatırlatması yapılmış randevu id'leri
 */
export function hatirlatilacaklar(randevular, simdi, dakika, gonderilenler) {
  const sinir = simdi.getTime() + dakika * 60000;
  return randevular.filter((r) => {
    const bas = new Date(r.baslangic).getTime();
    return r.durum === 'bekliyor' && bas > simdi.getTime() && bas <= sinir && !gonderilenler.has(r.id);
  });
}

// ================= Özetler =================

/**
 * Bir günün özeti: randevu sayısı, beklenen ciro ve her çalışanın doluluk oranı.
 * İptaller sayılmaz; gelmeyenler ciroya katılmaz.
 * @param {object[]} randevular  hizmet_fiyat alanı dolu
 * @param {string} tarih
 * @param {object[]} calisanlar
 */
export function gunOzeti(randevular, tarih, calisanlar) {
  const gunun = randevular.filter((r) => tarihAnahtari(r.baslangic) === tarih && r.durum !== 'iptal');
  const acikDakika = dakikaya(CALISMA.kapanis) - dakikaya(CALISMA.acilis);
  const doluluk = calisanlar.map((c) => {
    const dolu = gunun
      .filter((r) => r.calisan_id === c.id)
      .reduce((t, r) => t + (new Date(r.bitis) - new Date(r.baslangic)) / 60000, 0);
    return { calisan_id: c.id, oran: gunKapaliMi(tarih) ? 0 : dolu / acikDakika };
  });
  return {
    sayi: gunun.length,
    ciro: gunun.filter((r) => r.durum !== 'gelmedi').reduce((t, r) => t + Number(r.hizmet_fiyat || 0), 0),
    gelmeyen: gunun.filter((r) => r.durum === 'gelmedi').length,
    doluluk,
  };
}

/** Sıradaki randevu: şu andan sonra başlayan ilk bekleyen randevu. */
export function siradakiRandevu(randevular, simdi) {
  return randevular
    .filter((r) => r.durum === 'bekliyor' && new Date(r.baslangic) > simdi)
    .sort((a, b) => new Date(a.baslangic) - new Date(b.baslangic))[0] ?? null;
}

/** "25 dk sonra", "1 sa 10 dk sonra", "2 gün sonra" */
export function kalanSureYaz(baslangic, simdi) {
  const dk = Math.round((new Date(baslangic) - simdi) / 60000);
  if (dk < 60) return `${dk} dk sonra`;
  if (dk < 24 * 60) {
    const sa = Math.floor(dk / 60);
    return dk % 60 ? `${sa} sa ${dk % 60} dk sonra` : `${sa} sa sonra`;
  }
  return `${Math.round(dk / (24 * 60))} gün sonra`;
}
