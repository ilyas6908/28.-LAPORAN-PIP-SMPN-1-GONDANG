import { esc } from './templates.js';

export const WHATSAPP_CTA_DISPLAY = '08315882350';
export const WHATSAPP_CTA_INTL = '628315882350';

const BULAN_INDO = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const BULAN_MAP = {
  januari: 1, jan: 1,
  februari: 2, feb: 2, peb: 2,
  maret: 3, mar: 3,
  april: 4, apr: 4,
  mei: 5, may: 5,
  juni: 6, jun: 6,
  juli: 7, jul: 7,
  agustus: 8, agu: 8, agt: 8, aug: 8,
  september: 9, sep: 9, sept: 9,
  oktober: 10, okt: 10, oct: 10,
  november: 11, nov: 11, nop: 11,
  desember: 12, des: 12, dec: 12
};

const HARI_SINGKAT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const HARI_PANJANG = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function toIsoDate(year, monthIndex, day) {
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return year + '-' + mm + '-' + dd;
}

export function getTodayIsoDate() {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

export function formatIndonesianFullDate(isoDate) {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(isoDate || '');
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(y, mo, d);
  const dayName = HARI_PANJANG[dt.getDay()] || '';
  return dayName + ', ' + d + ' ' + (BULAN_INDO[mo] || '') + ' ' + y;
}

export function formatIndonesianLetterDate(isoDate) {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  return String(d).padStart(2, '0') + ' ' + (BULAN_INDO[mo] || '') + ' ' + y;
}

/**
 * Parses common ISO, DD-MM-YYYY, DD/MM/YYYY, or Indonesian text date strings into YYYY-MM-DD.
 */
export function parseFlexibleDateToIso(raw) {
  const text = String(raw || '').trim();
  if (!text) return '';

  const isoMatch = text.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return isoMatch[1] + '-' + isoMatch[2] + '-' + isoMatch[3];

  const slashMatch = text.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (slashMatch) {
    const dd = String(Number(slashMatch[1])).padStart(2, '0');
    const mm = String(Number(slashMatch[2])).padStart(2, '0');
    return slashMatch[3] + '-' + mm + '-' + dd;
  }

  const indoMatch = text.toLowerCase().match(/(\d{1,2})\s+([a-z]+)\s+(\d{4})/);
  if (indoMatch && BULAN_MAP[indoMatch[2]]) {
    const dd = String(Number(indoMatch[1])).padStart(2, '0');
    const mm = String(BULAN_MAP[indoMatch[2]]).padStart(2, '0');
    return indoMatch[3] + '-' + mm + '-' + dd;
  }

  return '';
}

/**
 * Extracts real PIP schedule & submission events from local IndexedDB memory cache.
 */
export function collectCalendarEventsFromCache(cache) {
  const map = new Map();
  const pushEvent = (iso, evt) => {
    if (!iso) return;
    if (!map.has(iso)) map.set(iso, []);
    const list = map.get(iso);
    const exists = list.some((item) => item.title === evt.title && item.kind === evt.kind);
    if (!exists) list.push(evt);
  };

  const profil = (cache && cache.profil) || {};
  const tglKetIso = parseFlexibleDateToIso(profil.tglSuratKet);
  if (tglKetIso) {
    pushEvent(tglKetIso, {
      kind: 'sk',
      title: 'Tanggal Surat Keterangan & Pemberitahuan PIP',
      detail: profil.noSuratKet || 'Dokumen surat resmi sekolah'
    });
  }

  const tglNomIso = parseFlexibleDateToIso(profil.tglSuratNom);
  if (tglNomIso) {
    pushEvent(tglNomIso, {
      kind: 'sk',
      title: 'Tanggal Surat Keterangan Aktivasi SK Nominasi',
      detail: profil.noSuratNom || 'Arsip aktivasi rekening SimPel'
    });
  }

  const tglTimIso = parseFlexibleDateToIso(profil.tglSuratTimPip);
  if (tglTimIso) {
    pushEvent(tglTimIso, {
      kind: 'sk',
      title: 'Penetapan SK Tim Pengelola GNOTA Mandiri & PIP',
      detail: profil.noSuratTimPip || 'Susunan Tim PIP SMPN 1 Gondang'
    });
  }

  const penerima = (cache && cache.penerima) || [];
  const cairCounter = new Map();
  penerima.forEach((s) => {
    const iso = parseFlexibleDateToIso(s.tanggalCair);
    if (iso) {
      cairCounter.set(iso, (cairCounter.get(iso) || 0) + 1);
    }
  });
  cairCounter.forEach((count, iso) => {
    pushEvent(iso, {
      kind: 'cair',
      title: 'Pencairan Dana PIP Tercatat (' + count + ' siswa)',
      detail: 'Tercatat pada data penerima aktif SIM-PIP'
    });
  });

  const nominasi = (cache && cache.nominasi) || [];
  const nomDeadlines = new Map();
  nominasi.forEach((n) => {
    const deadlineIso = parseFlexibleDateToIso(n.keteranganPencairan);
    if (deadlineIso) {
      nomDeadlines.set(deadlineIso, (nomDeadlines.get(deadlineIso) || 0) + 1);
    }
  });
  nomDeadlines.forEach((count, iso) => {
    pushEvent(iso, {
      kind: 'deadline',
      title: 'Batas Akhir Aktivasi Rekening Nominasi (' + count + ' siswa)',
      detail: 'Pastikan aktivasi rekening SimPel selesai sebelum tanggal ini'
    });
  });

  if (cache && cache.penggunaanMap) {
    const usageCounter = new Map();
    cache.penggunaanMap.forEach((u) => {
      const iso = parseFlexibleDateToIso(u.tanggalCairAktual) || parseFlexibleDateToIso(u.tanggalLaporan);
      if (iso) {
        usageCounter.set(iso, (usageCounter.get(iso) || 0) + 1);
      }
    });
    usageCounter.forEach((count, iso) => {
      pushEvent(iso, {
        kind: 'laporan',
        title: 'Input / Pelaporan Penggunaan Dana (' + count + ' siswa)',
        detail: 'Data rincian belanja atau laporan wali masuk pada tanggal ini'
      });
    });
  }

  return map;
}

/**
 * Renders an interactive 1-month modern Calendar Grid (Min - Sab, 7 columns)
 * with prev/next navigation, highlighted selected date, today ring, and event dots.
 */
export function renderCalendarGridHtml({ year, month, selectedIso, eventsMap }) {
  const safeYear = Number.isFinite(year) ? year : new Date().getFullYear();
  const safeMonth = Number.isFinite(month) ? month : new Date().getMonth();
  const todayIso = getTodayIsoDate();

  const firstWeekday = new Date(safeYear, safeMonth, 1).getDay(); // 0 (Min) .. 6 (Sab)
  const daysInMonth = new Date(safeYear, safeMonth + 1, 0).getDate();
  const daysInPrevMonth = new Date(safeYear, safeMonth, 0).getDate();

  const prevMonthYear = safeMonth === 0 ? safeYear - 1 : safeYear;
  const prevMonthIdx = safeMonth === 0 ? 11 : safeMonth - 1;
  const nextMonthYear = safeMonth === 11 ? safeYear + 1 : safeYear;
  const nextMonthIdx = safeMonth === 11 ? 0 : safeMonth + 1;

  const cells = [];

  for (let i = firstWeekday - 1; i >= 0; i--) {
    const dayNum = daysInPrevMonth - i;
    const iso = toIsoDate(prevMonthYear, prevMonthIdx, dayNum);
    cells.push({ iso, dayNum, isOutside: true, weekdayIdx: cells.length % 7 });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const iso = toIsoDate(safeYear, safeMonth, d);
    cells.push({ iso, dayNum: d, isOutside: false, weekdayIdx: cells.length % 7 });
  }

  let trailingDay = 1;
  while (cells.length % 7 !== 0) {
    const iso = toIsoDate(nextMonthYear, nextMonthIdx, trailingDay);
    cells.push({ iso, dayNum: trailingDay, isOutside: true, weekdayIdx: cells.length % 7 });
    trailingDay++;
  }

  const weekdayHeadersHtml = HARI_SINGKAT.map((h, idx) =>
    '<div class="cal-weekday' + (idx === 0 ? ' is-sunday' : '') + '">' + h + '</div>'
  ).join('');

  const dayButtonsHtml = cells
    .map((cell) => {
      const evts = eventsMap && eventsMap.get(cell.iso);
      const hasEvt = Array.isArray(evts) && evts.length > 0;
      const isSelected = cell.iso === selectedIso;
      const isToday = cell.iso === todayIso;
      const classes = ['cal-day-btn'];
      if (cell.isOutside) classes.push('is-outside');
      if (cell.weekdayIdx === 0) classes.push('is-sunday');
      if (isToday) classes.push('is-today');
      if (isSelected) classes.push('is-selected');
      if (hasEvt) classes.push('has-event');

      const evtTitle = hasEvt ? evts.map((x) => x.title).join(' | ') : formatIndonesianFullDate(cell.iso);
      return (
        '<button type="button" class="' + classes.join(' ') + '"' +
        ' data-cal-date="' + cell.iso + '"' +
        ' aria-pressed="' + (isSelected ? 'true' : 'false') + '"' +
        ' title="' + esc(evtTitle) + '">' +
        '<span>' + cell.dayNum + '</span>' +
        (hasEvt ? '<i class="cal-event-dot" aria-hidden="true"></i>' : '') +
        '</button>'
      );
    })
    .join('');

  const selectedEvents = (eventsMap && eventsMap.get(selectedIso)) || [];
  const agendaItemsHtml = selectedEvents.length
    ? '<ul class="cal-agenda-list">' +
      selectedEvents
        .map(
          (ev) =>
            '<li class="cal-agenda-item cal-kind-' + esc(ev.kind) + '">' +
            '  <strong>' + esc(ev.title) + '</strong>' +
            '  <span>' + esc(ev.detail) + '</span>' +
            '</li>'
        )
        .join('') +
      '</ul>'
    : '<p class="cal-agenda-empty">Belum ada agenda SK/pencairan tercatat tepat pada tanggal ini. Tanggal bertitik hijau menandakan ada catatan PIP pada kalender.</p>';

  return [
    '<div class="cal-widget">',
    '  <div class="cal-header">',
    '    <div class="cal-title-wrap">',
    '      <span class="cal-month-name">', esc(BULAN_INDO[safeMonth]), ' ', safeYear, '</span>',
    '      <button type="button" class="cal-today-pill" data-cal-today="1" title="Kembali ke hari ini">Hari Ini</button>',
    '    </div>',
    '    <div class="cal-nav-group">',
    '      <button type="button" class="cal-nav-btn" data-cal-nav="prev" aria-label="Bulan sebelumnya" title="Bulan sebelumnya">',
    '        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="15 18 9 12 15 6"/></svg>',
    '      </button>',
    '      <button type="button" class="cal-nav-btn" data-cal-nav="next" aria-label="Bulan berikutnya" title="Bulan berikutnya">',
    '        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="9 18 15 12 9 6"/></svg>',
    '      </button>',
    '    </div>',
    '  </div>',
    '  <div class="cal-weekdays">', weekdayHeadersHtml, '</div>',
    '  <div class="cal-grid-7" role="grid" aria-label="Kalender Bulanan PIP">', dayButtonsHtml, '</div>',
    '  <div class="cal-agenda-box">',
    '    <div class="cal-agenda-head">',
    '      <div>',
    '        <span class="cal-agenda-kicker">Tanggal Terpilih</span>',
    '        <div class="cal-agenda-date">', esc(formatIndonesianFullDate(selectedIso)), '</div>',
    '      </div>',
    '      <button type="button" class="btn btn-sm" data-cal-copy="', esc(selectedIso), '" title="Salin tanggal format surat resmi">Salin Tgl Surat</button>',
    '    </div>',
    agendaItemsHtml,
    '  </div>',
    '</div>'
  ].join('');
}

/**
 * Mounts and manages state transitions for the interactive 1-month Calendar Grid inside containerEl.
 */
export function mountCalendarGridWidget({ containerEl, calState, cache, onToast }) {
  if (!containerEl) return;
  const eventsMap = collectCalendarEventsFromCache(cache);

  const repaint = () => {
    containerEl.innerHTML = renderCalendarGridHtml({
      year: calState.year,
      month: calState.month,
      selectedIso: calState.selectedIso,
      eventsMap
    });

    const prevBtn = containerEl.querySelector('[data-cal-nav="prev"]');
    const nextBtn = containerEl.querySelector('[data-cal-nav="next"]');
    const todayBtn = containerEl.querySelector('[data-cal-today="1"]');
    const copyBtn = containerEl.querySelector('[data-cal-copy]');

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        if (calState.month === 0) {
          calState.month = 11;
          calState.year -= 1;
        } else {
          calState.month -= 1;
        }
        repaint();
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        if (calState.month === 11) {
          calState.month = 0;
          calState.year += 1;
        } else {
          calState.month += 1;
        }
        repaint();
      });
    }

    if (todayBtn) {
      todayBtn.addEventListener('click', () => {
        const now = new Date();
        calState.year = now.getFullYear();
        calState.month = now.getMonth();
        calState.selectedIso = getTodayIsoDate();
        repaint();
      });
    }

    containerEl.querySelectorAll('[data-cal-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const iso = btn.dataset.calDate;
        if (!iso) return;
        const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (m) {
          calState.year = Number(m[1]);
          calState.month = Number(m[2]) - 1;
        }
        calState.selectedIso = iso;
        repaint();
      });
    });

    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const letterDate = formatIndonesianLetterDate(calState.selectedIso);
        try {
          await navigator.clipboard.writeText(letterDate);
          if (onToast) onToast('Tanggal "' + letterDate + '" disalin ke clipboard.');
        } catch {
          if (onToast) onToast('Tanggal dipilih: ' + letterDate);
        }
      });
    }
  };

  repaint();
}

/**
 * Renders the seamless horizontal Infinite Logo Slider with soft left/right gradient fade
 * and CSS marquee animation that pauses on cursor hover.
 */
export function renderPartnerLogoSlider(containerEl, profil = {}) {
  if (!containerEl) return;
  const schoolName = profil.nomenklatur || 'SMPN 1 GONDANG';
  const bankName = profil.namaBankUker || 'BRI UNIT GONDANG';

  const partners = [
    {
      name: schoolName,
      role: 'Satuan Pendidikan Pelaksana',
      visual: '<img src="./assets/img/logo-smpn1.png" alt="Logo SMPN 1 Gondang">'
    },
    {
      name: 'Pemkab Mojokerto',
      role: 'Dinas Pendidikan Daerah',
      visual: '<img src="./assets/img/logo-mojokerto.png" alt="Logo Pemkab Mojokerto">'
    },
    {
      name: bankName,
      role: 'Bank Penyalur SimPel PIP',
      visual: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 21h18"/><path d="M3 10h18"/><path d="M5 6l7-3 7 3"/><path d="M4 10v11"/><path d="M20 10v11"/><path d="M8 14v3"/><path d="M12 14v3"/><path d="M16 14v3"/></svg>'
    },
    {
      name: 'Puslapdik Kemendikdasmen',
      role: 'Program Indonesia Pintar',
      visual: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>'
    },
    {
      name: 'SIPINTAR PIP',
      role: 'Sinkronisasi Data Nasional',
      visual: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>'
    },
    {
      name: 'Tim PIP & GNOTA Mandiri',
      role: 'Verifikasi & Anti-Monev',
      visual: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>'
    }
  ];

  const buildItemsHtml = () =>
    partners
      .map(
        (p) =>
          '<div class="partner-logo-item">' +
          '  <div class="partner-logo-mark">' + p.visual + '</div>' +
          '  <div class="partner-logo-meta">' +
          '    <strong>' + esc(p.name) + '</strong>' +
          '    <span>' + esc(p.role) + '</span>' +
          '  </div>' +
          '</div>'
      )
      .join('');

  const singleSet = buildItemsHtml();

  containerEl.innerHTML = [
    '<div class="partner-slider-inner">',
    '  <div class="partner-slider-label">Mitra Instansi, Bank Penyalur &amp; Ekosistem Layanan PIP</div>',
    '  <div class="logo-marquee-viewport" aria-label="Slider Logo Mitra PIP SMPN 1 Gondang">',
    '    <div class="logo-marquee-track">',
    '      <div class="logo-marquee-group">', singleSet, '</div>',
    '      <div class="logo-marquee-group" aria-hidden="true">', singleSet, '</div>',
    '    </div>',
    '  </div>',
    '</div>'
  ].join('');
}

/**
 * Mounts the Floating WhatsApp CTA button at bottom-right with toggleable interactive greeting bubble.
 * Uses mandatory WA number: 08315882350 (https://wa.me/628315882350).
 */
export function initFloatingWhatsappWidget(rootEl, getProfilFn) {
  if (!rootEl) return;

  let isOpen = false;
  let customMessage = 'Halo Tim PIP SMPN 1 Gondang, saya ingin bertanya mengenai laporan / pencairan PIP.';

  const quickTopics = [
    {
      label: 'Cara Isi Laporan & Foto PIP',
      msg: 'Halo Tim PIP SMPN 1 Gondang, mohon panduan cara mengisi rincian dana dan upload foto laporan PIP.'
    },
    {
      label: 'Bantuan Portal Siswa (NISN)',
      msg: 'Halo Tim PIP SMPN 1 Gondang, saya mengalami kendala saat verifikasi NISN & Tanggal Lahir di Portal Lapor Siswa.'
    },
    {
      label: 'Jadwal Pencairan / Berkas Fisik',
      msg: 'Halo Tim PIP SMPN 1 Gondang, saya ingin konfirmasi jadwal pengumpulan berkas fisik & pencairan dana PIP.'
    }
  ];

  const buildWaHref = (msgText) =>
    'https://wa.me/' + WHATSAPP_CTA_INTL + '?text=' + encodeURIComponent(msgText || '');

  const render = () => {
    const profil = typeof getProfilFn === 'function' ? getProfilFn() : {};
    const schoolTitle = (profil && profil.nomenklatur) || 'SMPN 1 Gondang';

    const chipsHtml = quickTopics
      .map(
        (t, idx) =>
          '<button type="button" class="wa-topic-chip" data-wa-topic="' + idx + '">' +
          esc(t.label) +
          '</button>'
      )
      .join('');

    rootEl.innerHTML = [
      '<div class="wa-float-container">',
      '  <div class="wa-float-bubble', isOpen ? ' is-open' : '', '" id="wa-float-bubble" role="dialog" aria-label="Bantuan WhatsApp PIP" aria-hidden="', isOpen ? 'false' : 'true', '">',
      '    <div class="wa-bubble-head">',
      '      <div class="wa-bubble-avatar" aria-hidden="true">',
      '        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.79 14.11c-.24.68-1.42 1.3-1.95 1.38-.52.08-1.18.11-1.91-.12-.44-.14-1-.33-1.72-.64-3.02-1.31-4.99-4.37-5.14-4.57-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.05-2.52.27-.3.6-.38.8-.38h.58c.19 0 .44-.07.69.53.26.62.87 2.13.95 2.28.08.15.13.33.02.53-.1.2-.15.33-.3.5-.15.17-.32.38-.45.51-.15.15-.31.31-.13.61.18.3.79 1.3 1.7 2.11 1.17 1.04 2.15 1.36 2.45 1.51.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.41-.25.68-.15.28.1 1.77.83 2.07.98.3.15.5.22.58.35.08.13.08.74-.16 1.42z"/></svg>',
      '      </div>',
      '      <div class="wa-bubble-title">',
      '        <strong>Helpdesk PIP ', esc(schoolTitle), '</strong>',
      '        <span>WhatsApp Resmi: ', esc(WHATSAPP_CTA_DISPLAY), '</span>',
      '      </div>',
      '      <button type="button" class="wa-bubble-close" id="wa-bubble-close" aria-label="Tutup gelembung WhatsApp" title="Tutup">',
      '        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
      '      </button>',
      '    </div>',
      '    <div class="wa-bubble-body">',
      '      <div class="wa-greeting-msg">Assalamu\'alaikum / Halo! Butuh bantuan pengisian laporan dana PIP, upload foto, atau verifikasi NISN? Pilih topik atau ketik pesan Anda di bawah.</div>',
      '      <div class="wa-topic-list">', chipsHtml, '</div>',
      '      <textarea class="wa-msg-input" id="wa-custom-msg" rows="2" placeholder="Tulis pertanyaan Anda...">' , esc(customMessage), '</textarea>',
      '      <a class="wa-send-cta" id="wa-send-link" href="', esc(buildWaHref(customMessage)), '" target="_blank" rel="noopener noreferrer">',
      '        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2z"/></svg>',
      '        <span>Chat WhatsApp (', esc(WHATSAPP_CTA_DISPLAY), ')</span>',
      '      </a>',
      '    </div>',
      '  </div>',
      '  <button type="button" class="wa-float-btn', isOpen ? ' is-active' : '', '" id="wa-float-toggle" aria-expanded="', isOpen ? 'true' : 'false', '" aria-controls="wa-float-bubble" title="Hubungi Admin PIP via WhatsApp (', esc(WHATSAPP_CTA_DISPLAY), ')">',
      '    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.79 14.11c-.24.68-1.42 1.3-1.95 1.38-.52.08-1.18.11-1.91-.12-.44-.14-1-.33-1.72-.64-3.02-1.31-4.99-4.37-5.14-4.57-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.05-2.52.27-.3.6-.38.8-.38h.58c.19 0 .44-.07.69.53.26.62.87 2.13.95 2.28.08.15.13.33.02.53-.1.2-.15.33-.3.5-.15.17-.32.38-.45.51-.15.15-.31.31-.13.61.18.3.79 1.3 1.7 2.11 1.17 1.04 2.15 1.36 2.45 1.51.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.41-.25.68-.15.28.1 1.77.83 2.07.98.3.15.5.22.58.35.08.13.08.74-.16 1.42z"/></svg>',
      '    <span class="wa-float-ping" aria-hidden="true"></span>',
      '  </button>',
      '</div>'
    ].join('');

    const toggleBtn = document.getElementById('wa-float-toggle');
    const closeBtn = document.getElementById('wa-bubble-close');
    const msgInput = document.getElementById('wa-custom-msg');
    const sendLink = document.getElementById('wa-send-link');

    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        isOpen = !isOpen;
        render();
        if (isOpen) {
          const inp = document.getElementById('wa-custom-msg');
          if (inp) inp.focus();
        }
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        isOpen = false;
        render();
      });
    }

    if (msgInput && sendLink) {
      msgInput.addEventListener('input', (e) => {
        customMessage = e.target.value;
        sendLink.href = buildWaHref(customMessage);
      });
    }

    rootEl.querySelectorAll('[data-wa-topic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const topic = quickTopics[Number(btn.dataset.waTopic)];
        if (!topic) return;
        customMessage = topic.msg;
        if (msgInput) msgInput.value = customMessage;
        if (sendLink) sendLink.href = buildWaHref(customMessage);
      });
    });
  };

  render();
}
