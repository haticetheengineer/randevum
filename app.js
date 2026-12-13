// app.js: Takvimi çizer, Supabase ile konuşur, hatırlatmaları gönderir.
// Hesap yapan her şey src/takvim.js içinde (saf fonksiyonlar, testli).
import {
  CALISMA,
  OGLE_ARASI,
  DURUMLAR,
  dakikaya,
  saateCevir,
  tarihAnahtari,
  tarihSaat,
  saatYaz,
  gunEkle,
  haftaninGunleri,
  ayTakvimi,
  gunKapaliMi,
  telefonTemizle,
  telefonYaz,
  randevuGecerliMi,
  bosSaatler,
  alternatifOner,
  yanYanaYerlestir,
  blokKonumu,
  hatirlatilacaklar,
  gunOzeti,
  siradakiRandevu,
  kalanSureYaz,
} from './src/takvim.js';

const PPD = 1.6; // piksel / dakika: 1 saat = 96 piksel
const AY_ADLARI = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const GUN_ADLARI = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const KISA_GUNLER = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const HATIRLATMA_ANAHTARI = 'randevum-hatirlatilanlar';

const $ = (id) => document.getElementById(id);

let db = null;
let calisanlar = [];
let hizmetler = [];
let randevular = [];   // hizmet adı, fiyatı ve çalışan bilgisi eklenmiş hâli
let gorunum = 'gun';
let secili = tarihAnahtari(new Date());
let miniAy = { yil: Number(secili.slice(0, 4)), ay: Number(secili.slice(5, 7)) };
const gizliCalisanlar = new Set();
let ilkCizim = true;

// Hatırlatılan randevular uygulama kapanıp açılınca da hatırlansın (aynı hatırlatma iki kez gelmesin)
const gonderilenler = new Set(okuDepo(HATIRLATMA_ANAHTARI, []));

// ---------- Küçük yardımcılar ----------

function okuDepo(anahtar, varsayilan) {
  try {
    return JSON.parse(localStorage.getItem(anahtar)) ?? varsayilan;
  } catch {
    return varsayilan;
  }
}

function yazDepo(anahtar, deger) {
  try {
    localStorage.setItem(anahtar, JSON.stringify(deger));
  } catch {
    // depolama kapalıysa hatırlatmalar yalnızca bu oturumda hatırlanır
  }
}

function ogeOlustur(etiket, sinif, yazi) {
  const oge = document.createElement(etiket);
  if (sinif) oge.className = sinif;
  if (yazi !== undefined) oge.textContent = yazi; // textContent: kullanıcı metni HTML olarak çalışmaz
  return oge;
}

const paraYaz = (t) => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 }).format(t);
const calisanBul = (id) => calisanlar.find((c) => c.id === id);
const hizmetBul = (id) => hizmetler.find((h) => h.id === id);
const basHarfler = (ad) => ad.split(' ').map((p) => p[0]).slice(0, 2).join('');

function tarihBasligi(tarih, uzun = true) {
  const [y, a, g] = tarih.split('-').map(Number);
  const gunAdi = GUN_ADLARI[new Date(y, a - 1, g).getDay()];
  return uzun ? `${g} ${AY_ADLARI[a - 1]} ${gunAdi}` : `${g} ${AY_ADLARI[a - 1]}`;
}

function hataGoster(mesaj) {
  $('hata').textContent = mesaj;
  $('hata').hidden = false;
}

let bildirimZamanlayici = null;
function bildirimGoster(mesaj, tur = '') {
  const kutu = $('bildirim');
  kutu.textContent = mesaj;
  kutu.className = `bildirim ${tur}`;
  kutu.hidden = false;
  clearTimeout(bildirimZamanlayici);
  bildirimZamanlayici = setTimeout(() => { kutu.hidden = true; }, 3500);
}

// Supabase'ten gelen randevuya hizmet ve çalışan bilgisini ekler
function zenginlestir(r) {
  const h = hizmetBul(r.hizmet_id);
  return { ...r, hizmet_ad: h?.ad ?? '?', hizmet_fiyat: h?.fiyat ?? 0, renk: calisanBul(r.calisan_id)?.renk ?? '#6366f1' };
}

// ---------- Sol panel ----------

function miniTakvimiCiz() {
  $('mini-ay').textContent = `${AY_ADLARI[miniAy.ay - 1]} ${miniAy.yil}`;
  const bugun = tarihAnahtari(new Date());
  const sayilar = {};
  for (const r of randevular) {
    if (r.durum === 'iptal') continue;
    const g = tarihAnahtari(r.baslangic);
    sayilar[g] = (sayilar[g] || 0) + 1;
  }
  const haftaGunleri = new Set(gorunum === 'hafta' ? haftaninGunleri(secili) : [secili]);
  const izgara = $('mini-izgara');
  izgara.replaceChildren();
  for (const { tarih, buAyda } of ayTakvimi(miniAy.yil, miniAy.ay)) {
    const siniflar = ['mini-gun'];
    if (!buAyda) siniflar.push('disarida');
    if (tarih === bugun) siniflar.push('bugun');
    if (haftaGunleri.has(tarih)) siniflar.push('secili');
    if (gunKapaliMi(tarih)) siniflar.push('kapali');
    const d = ogeOlustur('button', siniflar.join(' '), String(Number(tarih.slice(8))));
    d.type = 'button';
    d.title = `${tarihBasligi(tarih)}${sayilar[tarih] ? ` · ${sayilar[tarih]} randevu` : ''}`;
    if (sayilar[tarih]) d.append(ogeOlustur('i', 'nokta'));
    d.addEventListener('click', () => {
      secili = tarih;
      ekraniGuncelle();
    });
    izgara.append(d);
  }
}

function calisanlariCiz() {
  const ozet = gunOzeti(randevular, secili, calisanlar);
  const kutu = $('calisan-listesi');
  kutu.replaceChildren();
  for (const c of calisanlar) {
    const satir = ogeOlustur('button', `calisan${gizliCalisanlar.has(c.id) ? ' gizli' : ''}`);
    satir.type = 'button';
    satir.title = gizliCalisanlar.has(c.id) ? 'Takvimde göster' : 'Takvimde gizle';
    const avatar = ogeOlustur('span', 'avatar', basHarfler(c.ad));
    avatar.style.setProperty('--renk', c.renk);
    const bilgi = ogeOlustur('span', 'calisan-bilgi');
    bilgi.append(ogeOlustur('strong', '', c.ad), ogeOlustur('small', '', c.unvan));
    const oran = ozet.doluluk.find((d) => d.calisan_id === c.id)?.oran ?? 0;
    const doluluk = ogeOlustur('span', 'doluluk', `%${Math.round(oran * 100)}`);
    doluluk.title = `${tarihBasligi(secili, false)} doluluğu`;
    satir.append(avatar, bilgi, doluluk);
    satir.addEventListener('click', () => {
      if (gizliCalisanlar.has(c.id)) gizliCalisanlar.delete(c.id);
      else if (gizliCalisanlar.size < calisanlar.length - 1) gizliCalisanlar.add(c.id); // en az biri görünsün
      ekraniGuncelle();
    });
    kutu.append(satir);
  }
}

function siradakiniCiz() {
  const r = siradakiRandevu(randevular, new Date());
  $('siradaki').hidden = !r;
  if (!r) return;
  $('siradaki-ad').textContent = r.musteri_ad;
  $('siradaki-bilgi').textContent = `${saatYaz(r.baslangic)} · ${r.hizmet_ad} · ${calisanBul(r.calisan_id)?.ad ?? ''}`;
  $('siradaki-kalan').textContent = kalanSureYaz(r.baslangic, new Date());
  $('siradaki').style.setProperty('--renk', r.renk);
}

// ---------- Takvim ----------

function sutunlariBul() {
  const bugun = tarihAnahtari(new Date());
  const gorunenler = calisanlar.filter((c) => !gizliCalisanlar.has(c.id));
  if (gorunum === 'gun') {
    return gorunenler.map((c) => ({
      tarih: secili,
      calisan: c,
      bugun: secili === bugun,
      randevular: randevular.filter((r) => r.calisan_id === c.id && tarihAnahtari(r.baslangic) === secili),
    }));
  }
  const gorunenIdler = new Set(gorunenler.map((c) => c.id));
  return haftaninGunleri(secili).map((tarih) => ({
    tarih,
    calisan: null,
    bugun: tarih === bugun,
    randevular: randevular.filter((r) => gorunenIdler.has(r.calisan_id) && tarihAnahtari(r.baslangic) === tarih),
  }));
}

function basliklariCiz(sutunlar) {
  const kutu = $('sutun-basliklari');
  kutu.replaceChildren(ogeOlustur('div', 'saat-bosluk'));
  kutu.style.setProperty('--sutun', sutunlar.length);
  for (const s of sutunlar) {
    const b = ogeOlustur('div', `sutun-baslik${s.bugun && gorunum === 'hafta' ? ' bugun' : ''}`);
    if (s.calisan) {
      const avatar = ogeOlustur('span', 'avatar', basHarfler(s.calisan.ad));
      avatar.style.setProperty('--renk', s.calisan.renk);
      const metin = ogeOlustur('div');
      const aktif = s.randevular.filter((r) => r.durum !== 'iptal');
      metin.append(ogeOlustur('strong', '', s.calisan.ad), ogeOlustur('small', '', `${aktif.length} randevu · ${s.calisan.unvan}`));
      b.append(avatar, metin);
    } else {
      const [y, a, g] = s.tarih.split('-').map(Number);
      const gunNo = new Date(y, a - 1, g).getDay();
      b.append(ogeOlustur('small', '', KISA_GUNLER[gunNo]), ogeOlustur('span', 'gun-no', String(g)));
      b.title = tarihBasligi(s.tarih);
      b.addEventListener('click', () => {
        secili = s.tarih;
        gorunum = 'gun';
        ekraniGuncelle();
      });
      b.classList.add('tiklanir');
    }
    kutu.append(b);
  }
}

function blokOlustur(r, yer) {
  const { ust, yukseklik } = blokKonumu(r, PPD);
  const hafta = gorunum === 'hafta';
  const blok = ogeOlustur('button', `blok d-${r.durum}${yukseklik < 50 ? ' kisa' : ''}${hafta ? ' hafta' : ''}`);
  blok.type = 'button';
  blok.style.top = `${ust}px`;
  blok.style.height = `${Math.max(yukseklik - 2, 18)}px`;
  blok.style.left = `calc(${(yer.sutun / yer.sutunSayisi) * 100}% + 2px)`;
  blok.style.width = `calc(${100 / yer.sutunSayisi}% - 4px)`;
  blok.style.setProperty('--renk', r.renk);
  if (hafta) {
    // Haftalık görünümde yer dar: yalnızca başlangıç saati ve adın ilk kelimesi
    blok.append(ogeOlustur('span', 'blok-saat', saatYaz(r.baslangic)), ogeOlustur('strong', 'blok-ad', r.musteri_ad.split(' ')[0]));
  } else {
    blok.append(
      ogeOlustur('span', 'blok-saat', `${saatYaz(r.baslangic)}–${saatYaz(r.bitis)}`),
      ogeOlustur('strong', 'blok-ad', r.musteri_ad),
      ogeOlustur('span', 'blok-hizmet', r.hizmet_ad),
    );
  }
  blok.title = `${saatYaz(r.baslangic)}–${saatYaz(r.bitis)} · ${r.musteri_ad} · ${r.hizmet_ad} · ${calisanBul(r.calisan_id)?.ad ?? ''} · ${DURUMLAR[r.durum]}`;
  blok.addEventListener('click', (olay) => {
    olay.stopPropagation();
    detayAc(r);
  });
  return blok;
}

function takvimiCiz() {
  const sutunlar = sutunlariBul();
  basliklariCiz(sutunlar);

  const toplamDk = dakikaya(CALISMA.kapanis) - dakikaya(CALISMA.acilis);
  const takvim = $('takvim');
  takvim.replaceChildren();
  takvim.style.setProperty('--sutun', sutunlar.length);
  takvim.style.height = `${toplamDk * PPD}px`;

  // Saat etiketleri
  const saatSutunu = ogeOlustur('div', 'saat-sutunu');
  for (let dk = dakikaya(CALISMA.acilis); dk <= dakikaya(CALISMA.kapanis); dk += 60) {
    const e = ogeOlustur('span', 'saat-etiket', saateCevir(dk));
    e.style.top = `${(dk - dakikaya(CALISMA.acilis)) * PPD}px`;
    saatSutunu.append(e);
  }
  takvim.append(saatSutunu);

  const simdi = new Date();
  const simdiDk = simdi.getHours() * 60 + simdi.getMinutes();

  for (const s of sutunlar) {
    const kapali = gunKapaliMi(s.tarih);
    const sutun = ogeOlustur('div', `gun-sutunu${kapali ? ' kapali' : ''}${s.bugun ? ' bugun' : ''}`);

    // Geçmişte kalan kısmı soluklaştır
    const gecmisDk = s.tarih < tarihAnahtari(simdi) ? toplamDk
      : s.tarih === tarihAnahtari(simdi) ? Math.min(Math.max(simdiDk - dakikaya(CALISMA.acilis), 0), toplamDk) : 0;
    if (gecmisDk > 0) {
      const gecmis = ogeOlustur('div', 'gecmis');
      gecmis.style.height = `${gecmisDk * PPD}px`;
      sutun.append(gecmis);
    }

    if (kapali) {
      sutun.append(ogeOlustur('span', 'kapali-yazi', 'Kapalı'));
    } else {
      // Öğle arası: taralı bir şerit
      const ogle = ogeOlustur('div', 'ogle-arasi', 'Öğle arası');
      ogle.style.top = `${(dakikaya(OGLE_ARASI.baslangic) - dakikaya(CALISMA.acilis)) * PPD}px`;
      ogle.style.height = `${(dakikaya(OGLE_ARASI.bitis) - dakikaya(OGLE_ARASI.baslangic)) * PPD}px`;
      sutun.append(ogle);
      // Boş yere tıklayınca o saate yeni randevu
      sutun.addEventListener('click', (olay) => {
        if (olay.target !== sutun && !olay.target.classList.contains('gecmis')) return;
        const y = olay.clientY - sutun.getBoundingClientRect().top;
        const dk = dakikaya(CALISMA.acilis) + Math.floor(y / PPD / CALISMA.adim) * CALISMA.adim;
        formuAc(null, { tarih: s.tarih, saat: saateCevir(dk), calisan_id: s.calisan?.id });
      });
      if (gorunum === 'gun') {
        // Bir çalışanın sütununda yalnızca iptal edilmiş randevu başka bir randevuyla üst üste gelebilir
        for (const yer of yanYanaYerlestir(s.randevular)) sutun.append(blokOlustur(yer, yer));
      } else {
        // Haftalık görünümde her çalışanın gün içinde kendi şeridi var; iptaller gösterilmez
        const seritler = calisanlar.filter((c) => !gizliCalisanlar.has(c.id)).map((c) => c.id);
        for (const r of s.randevular.filter((x) => x.durum !== 'iptal')) {
          sutun.append(blokOlustur(r, { sutun: seritler.indexOf(r.calisan_id), sutunSayisi: seritler.length }));
        }
      }
    }

    if (s.bugun && simdiDk >= dakikaya(CALISMA.acilis) && simdiDk <= dakikaya(CALISMA.kapanis)) {
      const cizgi = ogeOlustur('div', 'simdi-cizgisi');
      cizgi.style.top = `${(simdiDk - dakikaya(CALISMA.acilis)) * PPD}px`;
      sutun.append(cizgi);
    }
    takvim.append(sutun);
  }

  // İlk açılışta şimdiki saate kaydır
  if (ilkCizim) {
    ilkCizim = false;
    const hedef = Math.max((simdiDk - dakikaya(CALISMA.acilis) - 60) * PPD, 0);
    $('takvim-kaydir').scrollTop = hedef;
  }
}

function basligiCiz() {
  if (gorunum === 'gun') {
    $('baslik').textContent = tarihBasligi(secili);
  } else {
    const gunler = haftaninGunleri(secili);
    const [ilk, son] = [gunler[0], gunler[6]];
    const ayIlk = AY_ADLARI[Number(ilk.slice(5, 7)) - 1];
    const aySon = AY_ADLARI[Number(son.slice(5, 7)) - 1];
    $('baslik').textContent = ayIlk === aySon
      ? `${Number(ilk.slice(8))} – ${Number(son.slice(8))} ${aySon} ${son.slice(0, 4)}`
      : `${Number(ilk.slice(8))} ${ayIlk} – ${Number(son.slice(8))} ${aySon} ${son.slice(0, 4)}`;
  }

  const gunler = gorunum === 'gun' ? [secili] : haftaninGunleri(secili);
  const ozetler = gunler.map((g) => gunOzeti(randevular, g, calisanlar));
  const sayi = ozetler.reduce((t, o) => t + o.sayi, 0);
  const ciro = ozetler.reduce((t, o) => t + o.ciro, 0);
  const gelmeyen = ozetler.reduce((t, o) => t + o.gelmeyen, 0);
  const kutu = $('ozet');
  kutu.replaceChildren(ogeOlustur('span', 'ozet-hap', `${sayi} randevu`), ogeOlustur('span', 'ozet-hap', paraYaz(ciro)));
  if (gelmeyen) kutu.append(ogeOlustur('span', 'ozet-hap kirmizi', `${gelmeyen} gelmedi`));
  document.querySelectorAll('#gorunum button').forEach((d) => d.classList.toggle('secili', d.dataset.gorunum === gorunum));
}

function ekraniGuncelle() {
  // Seçilen gün başka aydaysa küçük takvim de oraya gitsin
  miniAy = { yil: Number(secili.slice(0, 4)), ay: Number(secili.slice(5, 7)) };
  basligiCiz();
  miniTakvimiCiz();
  calisanlariCiz();
  siradakiniCiz();
  takvimiCiz();
}

// ---------- Randevu formu ----------

let duzenlenen = null;
let seciliSaat = null;

function formuAc(randevu = null, varsayilan = {}) {
  duzenlenen = randevu;
  $('form-baslik').textContent = randevu ? 'Randevuyu düzenle' : 'Yeni randevu';
  $('f-ad').value = randevu?.musteri_ad ?? '';
  $('f-telefon').value = randevu ? telefonYaz(randevu.telefon) : '';
  $('f-hizmet').value = String(randevu?.hizmet_id ?? hizmetler[0]?.id ?? '');
  $('f-calisan').value = String(randevu?.calisan_id ?? varsayilan.calisan_id ?? calisanlar.find((c) => !gizliCalisanlar.has(c.id))?.id ?? '');
  $('f-tarih').value = randevu ? tarihAnahtari(randevu.baslangic) : (varsayilan.tarih ?? secili);
  $('f-not').value = randevu?.notlar ?? '';
  seciliSaat = randevu ? saatYaz(randevu.baslangic) : (varsayilan.saat ?? null);
  $('form-hata').hidden = true;
  saatleriCiz(true);
  $('randevu-dialog').showModal();
  $('f-ad').focus();
}

function formSuresi() {
  return hizmetBul(Number($('f-hizmet').value))?.sure_dk ?? 30;
}

// Seçilen gün, çalışan ve hizmet süresine göre boş saatleri düğme olarak gösterir
function saatleriCiz(ilkAcilis = false) {
  const tarih = $('f-tarih').value;
  const calisanId = Number($('f-calisan').value);
  const sure = formSuresi();
  const kutu = $('f-saatler');
  const alternatif = $('f-alternatif');
  kutu.replaceChildren();
  alternatif.hidden = true;
  alternatif.replaceChildren();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tarih)) return;

  const saatler = bosSaatler(tarih, calisanId, sure, randevular, new Date(), duzenlenen?.id ?? null);
  const istenen = seciliSaat;
  if (seciliSaat && !saatler.includes(seciliSaat)) seciliSaat = null;

  if (gunKapaliMi(tarih)) {
    kutu.append(ogeOlustur('p', 'bos', 'Salon pazar günleri kapalı.'));
  } else if (saatler.length === 0) {
    kutu.append(ogeOlustur('p', 'bos', `${calisanBul(calisanId)?.ad ?? 'Bu çalışan'} için bu gün ${sure} dakikalık boş yer yok.`));
  }
  for (const s of saatler) {
    const d = ogeOlustur('button', `saat${s === seciliSaat ? ' secili' : ''}`, s);
    d.type = 'button';
    d.addEventListener('click', () => {
      seciliSaat = s;
      saatleriCiz();
    });
    kutu.append(d);
  }

  // İstenen saat doluysa (ya da hiç yer yoksa) en yakın boş yerleri öner, diğer çalışanlar dahil
  if (!gunKapaliMi(tarih) && ((istenen && !seciliSaat && ilkAcilis) || saatler.length === 0)) {
    const hedef = istenen ?? CALISMA.acilis;
    const oneriler = alternatifOner(tarih, hedef, sure, calisanlar, randevular, new Date())
      .filter((o) => !(o.calisan_id === calisanId && o.saat === hedef));
    if (oneriler.length) {
      alternatif.append(ogeOlustur('span', 'alt-baslik', istenen ? `${istenen} dolu. En yakın boş yerler:` : 'Başka çalışanlarda boş yer:'));
      for (const o of oneriler) {
        const c = calisanBul(o.calisan_id);
        const d = ogeOlustur('button', 'oneri', `${o.saat} · ${c.ad.split(' ')[0]}`);
        d.type = 'button';
        d.style.setProperty('--renk', c.renk);
        d.addEventListener('click', () => {
          $('f-calisan').value = String(o.calisan_id);
          seciliSaat = o.saat;
          saatleriCiz();
        });
        alternatif.append(d);
      }
      alternatif.hidden = false;
    }
  }

  $('f-secim').textContent = seciliSaat
    ? `${seciliSaat}–${saateCevir(dakikaya(seciliSaat) + sure)} · ${sure} dk`
    : 'Saat seçilmedi';
  // Seçili saati görünür yap
  kutu.querySelector('.secili')?.scrollIntoView({ block: 'nearest' });
}

async function randevuKaydet() {
  const tarih = $('f-tarih').value;
  const sure = formSuresi();
  if (!seciliSaat) {
    $('form-hata').textContent = 'Boş saatlerden birini seç.';
    $('form-hata').hidden = false;
    return;
  }
  const baslangic = tarihSaat(tarih, seciliSaat);
  const kayit = {
    musteri_ad: $('f-ad').value.trim(),
    telefon: telefonTemizle($('f-telefon').value),
    hizmet_id: Number($('f-hizmet').value),
    calisan_id: Number($('f-calisan').value),
    baslangic,
    bitis: new Date(baslangic.getTime() + sure * 60000),
    notlar: $('f-not').value.trim() || null,
  };
  const kontrol = randevuGecerliMi(kayit, { randevular, simdi: new Date(), haricId: duzenlenen?.id ?? null });
  if (!kontrol.gecerli) {
    $('form-hata').textContent = kontrol.hata;
    $('form-hata').hidden = false;
    return;
  }

  // Tarihler veritabanına ISO biçiminde (saat dilimiyle) gider
  const veri = { ...kayit, baslangic: kayit.baslangic.toISOString(), bitis: kayit.bitis.toISOString() };
  const { error } = duzenlenen
    ? await db.from('randevum_randevular').update(veri).eq('id', duzenlenen.id)
    : await db.from('randevum_randevular').insert(veri);
  if (error) {
    // 23P01: veritabanındaki çakışma kuralı. Bu arada başka biri aynı saati almış olabilir.
    const mesaj = error.code === '23P01'
      ? 'Bu saat az önce doldu (başka bir bilgisayardan kaydedilmiş olabilir). Listeyi yeniledim, başka bir saat seç.'
      : 'Randevu kaydedilemedi: ' + error.message;
    $('form-hata').textContent = mesaj;
    $('form-hata').hidden = false;
    await verileriYukle();
    saatleriCiz();
    return;
  }
  $('randevu-dialog').close();
  bildirimGoster(`${kayit.musteri_ad} · ${tarihBasligi(tarih, false)} ${seciliSaat} ${duzenlenen ? 'güncellendi' : 'kaydedildi'}.`);
  secili = tarih;
  await verileriYukle();
}

// ---------- Ayrıntı ----------

let detaydaki = null;
let silmeOnayi = null;

function detayAc(r) {
  detaydaki = r;
  const c = calisanBul(r.calisan_id);
  $('d-ad').textContent = r.musteri_ad;
  $('d-durum').textContent = DURUMLAR[r.durum];
  $('d-durum').className = `durum-hap d-${r.durum}`;
  const bilgiler = $('d-bilgiler');
  bilgiler.replaceChildren();
  const satirlar = [
    ['Zaman', `${tarihBasligi(tarihAnahtari(r.baslangic))}, ${saatYaz(r.baslangic)}–${saatYaz(r.bitis)}`],
    ['Hizmet', `${r.hizmet_ad} · ${paraYaz(Number(r.hizmet_fiyat))}`],
    ['Çalışan', c?.ad ?? '?'],
    ['Telefon', telefonYaz(r.telefon)],
    ['Not', r.notlar],
  ];
  for (const [baslik, deger] of satirlar) {
    if (!deger) continue;
    const s = ogeOlustur('div');
    s.append(ogeOlustur('dt', '', baslik), ogeOlustur('dd', '', deger));
    bilgiler.append(s);
  }
  document.querySelectorAll('.durum-dugme').forEach((d) => d.classList.toggle('secili', d.dataset.durum === r.durum));
  $('d-sil').textContent = 'Sil';
  clearTimeout(silmeOnayi);
  silmeOnayi = null;
  $('detay-dialog').style.setProperty('--renk', r.renk);
  $('detay-dialog').showModal();
}

async function durumDegistir(durum) {
  const r = detaydaki;
  const yeniDurum = r.durum === durum ? 'bekliyor' : durum; // aynı düğmeye yeniden basmak geri alır
  const { error } = await db.from('randevum_randevular').update({ durum: yeniDurum }).eq('id', r.id);
  if (error) {
    const mesaj = error.code === '23P01' ? 'Bu saate başka bir randevu verilmiş; iptali geri alınamıyor.' : error.message;
    return bildirimGoster(mesaj, 'hata');
  }
  $('detay-dialog').close();
  bildirimGoster(`${r.musteri_ad}: ${DURUMLAR[yeniDurum]}`);
  await verileriYukle();
}

async function randevuSil() {
  if (!silmeOnayi) {
    $('d-sil').textContent = 'Emin misin? Tekrar bas';
    silmeOnayi = setTimeout(() => {
      $('d-sil').textContent = 'Sil';
      silmeOnayi = null;
    }, 4000);
    return;
  }
  clearTimeout(silmeOnayi);
  silmeOnayi = null;
  const { error } = await db.from('randevum_randevular').delete().eq('id', detaydaki.id);
  if (error) return bildirimGoster('Silinemedi: ' + error.message, 'hata');
  $('detay-dialog').close();
  bildirimGoster(`${detaydaki.musteri_ad} randevusu silindi.`);
  await verileriYukle();
}

// ---------- Hatırlatma ----------

function hatirlatmalariKontrolEt() {
  const dakika = Number($('hatirlatma-suresi').value);
  if (!dakika) return;
  const simdi = new Date();
  for (const r of hatirlatilacaklar(randevular, simdi, dakika, gonderilenler)) {
    gonderilenler.add(r.id);
    const c = calisanBul(r.calisan_id);
    const baslik = `${saatYaz(r.baslangic)} · ${r.musteri_ad}`;
    const metin = `${r.hizmet_ad}, ${c?.ad ?? ''} · ${kalanSureYaz(r.baslangic, simdi)}`;
    try {
      new Notification(baslik, { body: metin });
    } catch {
      // bildirim desteklenmiyorsa yalnızca uygulama içinde göster
    }
    bildirimGoster(`🔔 ${baslik} — ${metin}`, 'hatirlatma');
  }
  yazDepo(HATIRLATMA_ANAHTARI, [...gonderilenler].slice(-500));
}

// ---------- Supabase ----------

async function verileriYukle() {
  const [c, h, r] = await Promise.all([
    db.from('randevum_calisanlar').select('*').order('id'),
    db.from('randevum_hizmetler').select('*').order('id'),
    db.from('randevum_randevular').select('*').order('baslangic'),
  ]);
  const hata = c.error || h.error || r.error;
  if (hata) return hataGoster('Veriler yüklenemedi: ' + hata.message);
  $('hata').hidden = true;
  const ilkYukleme = calisanlar.length === 0;
  calisanlar = c.data;
  hizmetler = h.data.map((x) => ({ ...x, fiyat: Number(x.fiyat) }));
  randevular = r.data.map(zenginlestir);
  if (ilkYukleme) secenekleriDoldur();
  ekraniGuncelle();
  hatirlatmalariKontrolEt();
}

function secenekleriDoldur() {
  $('f-hizmet').replaceChildren(...hizmetler.map((h) => new Option(`${h.ad} · ${h.sure_dk} dk · ${paraYaz(h.fiyat)}`, String(h.id))));
  $('f-calisan').replaceChildren(...calisanlar.map((c) => new Option(`${c.ad} (${c.unvan})`, String(c.id))));
}

// ---------- Olaylar ----------

function kaydir(yon) {
  secili = gunEkle(secili, gorunum === 'gun' ? yon : yon * 7);
  // Gün görünümünde pazarı atla (salon kapalı)
  if (gorunum === 'gun' && gunKapaliMi(secili)) secili = gunEkle(secili, yon);
  ekraniGuncelle();
}

$('onceki').addEventListener('click', () => kaydir(-1));
$('sonraki').addEventListener('click', () => kaydir(1));
$('bugun').addEventListener('click', () => {
  secili = tarihAnahtari(new Date());
  ilkCizim = true;
  ekraniGuncelle();
});
document.querySelectorAll('#gorunum button').forEach((d) => d.addEventListener('click', () => {
  gorunum = d.dataset.gorunum;
  ekraniGuncelle();
}));
$('mini-onceki').addEventListener('click', () => {
  miniAy = miniAy.ay === 1 ? { yil: miniAy.yil - 1, ay: 12 } : { yil: miniAy.yil, ay: miniAy.ay - 1 };
  miniTakvimiCiz();
});
$('mini-sonraki').addEventListener('click', () => {
  miniAy = miniAy.ay === 12 ? { yil: miniAy.yil + 1, ay: 1 } : { yil: miniAy.yil, ay: miniAy.ay + 1 };
  miniTakvimiCiz();
});

$('yeni-randevu').addEventListener('click', () => formuAc(null, { tarih: secili }));
document.querySelectorAll('[data-kapat]').forEach((d) => d.addEventListener('click', () => d.closest('dialog').close()));
$('f-tarih').addEventListener('change', () => saatleriCiz());
$('f-calisan').addEventListener('change', () => saatleriCiz());
$('f-hizmet').addEventListener('change', () => saatleriCiz());
$('f-telefon').addEventListener('blur', () => { $('f-telefon').value = telefonYaz($('f-telefon').value); });
$('randevu-formu').addEventListener('submit', (olay) => {
  olay.preventDefault();
  randevuKaydet();
});

document.querySelectorAll('.durum-dugme').forEach((d) => d.addEventListener('click', () => durumDegistir(d.dataset.durum)));
$('d-sil').addEventListener('click', randevuSil);
$('d-duzenle').addEventListener('click', () => {
  $('detay-dialog').close();
  formuAc(detaydaki);
});

$('hatirlatma-suresi').addEventListener('change', () => {
  yazDepo('randevum-hatirlatma-suresi', $('hatirlatma-suresi').value);
  hatirlatmalariKontrolEt();
});

// Klavye: ← → gün/hafta değiştirir (bir kutuya yazarken ya da pencere açıkken değil)
document.addEventListener('keydown', (olay) => {
  if (document.querySelector('dialog[open]') || olay.target instanceof HTMLInputElement || olay.target instanceof HTMLSelectElement) return;
  if (olay.key === 'ArrowLeft') kaydir(-1);
  if (olay.key === 'ArrowRight') kaydir(1);
});

// Her 30 saniyede bir: hatırlatmalar, "sıradaki" kartı ve kırmızı "şimdi" çizgisi
setInterval(() => {
  if (!db) return;
  hatirlatmalariKontrolEt();
  siradakiniCiz();
  if (!document.querySelector('dialog[open]')) takvimiCiz();
}, 30000);

// ---------- Başlat ----------

async function baslat() {
  $('hatirlatma-suresi').value = okuDepo('randevum-hatirlatma-suresi', '15');
  ekraniGuncelle();

  if (!window.api) {
    return hataGoster('Bu uygulama Electron ile çalışır. Terminalde "npm start" yaz.');
  }
  if ((await window.api.platformGetir()) === 'darwin') document.body.classList.add('mac');

  const ayarlar = await window.api.ayarlariGetir();
  if (!ayarlar.supabaseUrl || !ayarlar.supabaseKey) {
    return hataGoster('.env dosyası bulunamadı ya da boş. .env.example dosyasını kopyalayıp doldur.');
  }
  db = window.supabase.createClient(ayarlar.supabaseUrl, ayarlar.supabaseKey);
  await verileriYukle();
}

baslat();
