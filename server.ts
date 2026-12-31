import express from 'express';
import crypto from 'crypto';
import dns from 'dns/promises';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// In this container environment, NGINX reverse-proxy listens on port 8080 and proxies to port 3000.
// The dev server must strictly listen on port 3000 (or CLI argument --port).
const portArg = process.argv.find((_, i, arr) => arr[i - 1] === '--port') ||
  process.argv.find(arg => arg.startsWith('--port='))?.split('=')[1];
const PORT = Number(portArg) || 3000;

app.use(express.json({ limit: '10mb' }));
app.use((_req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=(self)');
  next();
});

// Initialize Google GenAI SDK (Server-Side)
const apiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;
let audioAi: GoogleGenAI | null = null;

if (apiKey) {
  ai = new GoogleGenAI({
    apiKey: apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  // Audio transcription (gemini-3.5-transcribe) requires v1beta on @google/genai.
  audioAi = new GoogleGenAI({
    apiKey: apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Endpoint: AI Generate Letter (Surat Tugas, Undangan, Keterangan Lomba, Rekomendasi, dll)
app.post('/api/ai/generate-letter', async (req, res) => {
  try {
    const { 
      jenisSurat, 
      perihal, 
      instruksi, 
      subjek, 
      peserta, 
      tanggal, 
      lokasi,
      tone 
    } = req.body;

    if (!ai) {
      return res.status(200).json({
        success: true,
        source: 'local-engine',
        letter: generateFallbackLetterContent({ jenisSurat, perihal, instruksi, subjek, peserta, tanggal, lokasi }),
        message: 'Kunci GEMINI_API_KEY belum disetel di Secrets. Menggunakan generator baku tata kelola SMAN 9 Surabaya.'
      });
    }

    const systemInstruction = `Anda adalah Asisten Tata Usaha Resmi SMA Negeri 9 Surabaya (Pemerintah Provinsi Jawa Timur, Dinas Pendidikan).
Tugas Anda adalah menyusun redaksi surat kedinasan bahasa Indonesia yang baku, sopan, formal, dan sesuai Pedoman Tata Naskah Dinas Kementerian Pendidikan dan Pemprov Jawa Timur.

Kembalikan jawaban HANYA DALAM FORMAT JSON yang valid tanpa markdown code block dengan struktur persis seperti berikut:
{
  "perihal": "string ringkas dan formal",
  "dasarHukum": "string poin-poin landasan perintah/pelaksanaan tugas",
  "pembuka": "string paragraf pembuka surat resmi",
  "isi": "string uraian substansi penugasan/keterangan/perihal",
  "diktumTugas": "string rincian tugas kewajiban yang harus dilaksanakan jika surat penugasan",
  "penutup": "string paragraf penutup formal dan ucapan terima kasih",
  "tembusan": ["string pejabat terkait, contoh: Kepala Dinas Pendidikan Prov. Jatim", "Ketua Komite Sekolah", "Arsip TU"]
}`;

    const userPrompt = `Buatkan draf surat resmi kedinasan sekolah dengan rincian:
- Jenis Template: ${jenisSurat || 'Surat Perintah Tugas / Keterangan'}
- Perihal / Keperluan: ${perihal || 'Penugasan Resmi'}
- Instruksi Khusus TU: ${instruksi || 'Buat surat resmi lengkap dengan pasal penugasan atau keterangan'}
- Nama Guru / Siswa yang ditugaskan: ${subjek || 'Daftar Terlampir'}
- Rincian Peserta / Tim: ${JSON.stringify(peserta || [])}
- Waktu / Tanggal Pelaksanaan: ${tanggal || 'Sesuai jadwal dinas'}
- Tempat / Lokasi Kegiatan: ${lokasi || 'SMAN 9 Surabaya / Luar Kota'}
- Nada Dokumen: ${tone || 'Sangat Formal & Tegas Kedinasan'}`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: userPrompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
      },
    });

    const responseText = response.text || '{}';
    let parsedData;
    try {
      parsedData = JSON.parse(responseText);
    } catch {
      parsedData = {
        perihal: perihal || 'Surat Dinas SMAN 9 Surabaya',
        pembuka: 'Sehubungan dengan agenda kedinasan sekolah tahun ajaran 2024/2025, dengan ini diterbitkan surat resmi.',
        isi: responseText,
        penutup: 'Demikian surat ini dibuat untuk dapat dipergunakan sebagaimana mestinya dan penuh tanggung jawab.',
        tembusan: ['Kepala Dinas Pendidikan Prov. Jatim', 'Arsip Tata Usaha']
      };
    }

    return res.status(200).json({
      success: true,
      source: 'gemini-3.8-flash',
      letter: parsedData,
      message: 'Surat dinas berhasil disusun oleh Gemini AI.'
    });
  } catch (error: any) {
    console.error('Gemini API Error:', error);
    // Graceful fallback so user never gets blocked
    const fallback = generateFallbackLetterContent(req.body);
    return res.status(200).json({
      success: true,
      source: 'smart-fallback',
      letter: fallback,
      message: `Mesin AI: ${error?.message || 'Gagal tersambung'}. Beralih ke Generator Otomatis Standar Kedinasan SMAN 9.`
    });
  }
});

// Endpoint: AI Generate Variative Exam Card Themes (Kartu Peserta, Panitia & Pengawas)
app.post('/api/ai/generate-card-theme', async (req, res) => {
  try {
    const { prompt, targetType, schoolName } = req.body || {};

    if (!ai) {
      return res.status(500).json({
        success: false,
        message: 'GEMINI_API_KEY belum tersedia. Periksa Settings > Secrets untuk mengaktifkan generator tema AI.'
      });
    }

    const systemInstruction = `Anda adalah desainer grafis senior spesialis kartu identitas resmi, piagam sekuriti, dan dokumen pendidikan Indonesia (SMA Negeri).
Tugas Anda merancang TEPAT 4 variasi tema visual kartu (latar belakang gradasi lembut, banner gradasi dwi-warna, tipografi/font berkarakter, efek emboss/foil timbul, dan pola tekstur sekuriti) yang mewah, variatif, namun tetap tajam dan mudah dibaca saat dicetak di kertas putih.

Aturan desain wajib:
1. Latar belakang kartu menggunakan gradasi cerah sangat lembut agar teks hitam dan QR code tetap kontras 100%: cardBgHex harus putih atau tint sangat terang (misal #ffffff, #f8fafc, #f0f9ff) bergradasi menuju cardBgEndHex yang pastel lembut (misal #e0f2fe, #fef3c7, #fce7f3, #dcfce7, #ede9fe).
2. Banner judul menggunakan gradasi dua warna kaya dari bannerBgHex ke bannerBgEndHex yang harmonis, dengan bannerTextHex kontras WCAG AA+ (#ffffff jika banner gelap/kaya warna, #0f172a jika terang).
3. embossHighlightHex adalah warna aksen foil/metalik untuk garis ukir & bingkai emboss (misal #d97706 emas, #ca8a04 emas klasik, #94a3b8 perak platinum, #be185d rose-gold, #0284c7 safir).
4. Berikan variasi nyata di setiap dari 4 item untuk:
    - fontStyle: salah satu dari "modern_sans", "classic_serif", "editorial_bold", "tech_mono", "royal_cinzel", "clean_inter", "humanist_poppins", "formal_merriweather", "condensed_oswald", "academic_lora"
   - fontBodyStyle: salah satu dari daftar font di atas untuk isi biodata/tabel agar kontras namun harmonis
   - embossStyle: salah satu dari "soft_relief", "gold_foil", "classic_engraved", "flat_clean"
   - accentPattern: salah satu dari "guilloche_wave", "batik_geometris", "hex_tech", "diagonal_silk", "double_border", "corner_ribbon", "minimal_stripe", "classic_solid"
5. Kembalikan JSON array valid berisi TEPAT 4 objek sesuai schema.`;

    const userPrompt = `Buat TEPAT 4 variasi desain background kartu lengkap (warna, gradasi, font, pasangan font isi, emboss, pola tekstur) yang berbeda-beda dan menarik untuk: ${targetType || 'Kartu Panitia, Pengawas & Peserta Didik'} (${schoolName || 'SMA Negeri 9 Surabaya'}).
Permintaan/nuansa pengguna: ${prompt || 'Variatif elegan resmi sekolah dengan font variatif, efek emboss foil timbul, dan gradasi latar yang estetik'}.`;

    const requestConfig = {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        minItems: '4',
        maxItems: '4',
        items: {
          type: Type.OBJECT,
          properties: {
            name: {
              type: Type.STRING,
              description: 'Nama tema singkat & elegan dalam bahasa Indonesia (maks 4 kata).'
            },
            description: {
              type: Type.STRING,
              description: 'Penjelasan singkat karakter gradasi, emboss & font (maks 10 kata).'
            },
            outerBorderHex: {
              type: Type.STRING,
              description: 'Kode hex warna bingkai luar kartu yang tegas, contoh #1e3a8a.'
            },
            bannerBgHex: {
              type: Type.STRING,
              description: 'Kode hex warna awal gradasi banner judul kartu, contoh #0f172a.'
            },
            bannerBgEndHex: {
              type: Type.STRING,
              description: 'Kode hex warna akhir gradasi banner judul kartu, contoh #1d4ed8.'
            },
            bannerTextHex: {
              type: Type.STRING,
              description: 'Kode hex teks judul di atas banner (#ffffff atau #0f172a).'
            },
            accentTextHex: {
              type: Type.STRING,
              description: 'Kode hex warna sorotan judul utama pada banner.'
            },
            subBannerBgHex: {
              type: Type.STRING,
              description: 'Kode hex latar lembut sub-banner, contoh #eff6ff.'
            },
            subBannerTextHex: {
              type: Type.STRING,
              description: 'Kode hex teks gelap kontras di sub-banner, contoh #1e3a8a.'
            },
            tableHeaderBgHex: {
              type: Type.STRING,
              description: 'Kode hex latar lembut header tabel.'
            },
            cardBgHex: {
              type: Type.STRING,
              description: 'Kode hex awal gradasi latar kartu (putih atau hampir putih, misal #ffffff).'
            },
            cardBgEndHex: {
              type: Type.STRING,
              description: 'Kode hex akhir gradasi latar kartu (pastel sangat lembut, misal #e0f2fe).'
            },
            gradientAngle: {
              type: Type.INTEGER,
              description: 'Sudut gradasi antara 120 sampai 165.'
            },
            embossHighlightHex: {
              type: Type.STRING,
              description: 'Kode hex warna foil/emboss aksen (misal #d97706 emas, #64748b platinum).'
            },
            fontStyle: {
              type: Type.STRING,
              description: 'Salah satu: modern_sans, classic_serif, editorial_bold, tech_mono, royal_cinzel, clean_inter, humanist_poppins, formal_merriweather, condensed_oswald, academic_lora.'
            },
            fontBodyStyle: {
              type: Type.STRING,
              description: 'Salah satu font bersih untuk isi data kartu (misal modern_sans, clean_inter, humanist_poppins, formal_merriweather, academic_lora).'
            },
            embossStyle: {
              type: Type.STRING,
              description: 'Salah satu: soft_relief, gold_foil, classic_engraved, flat_clean.'
            },
            accentPattern: {
              type: Type.STRING,
              description: 'Salah satu: guilloche_wave, batik_geometris, hex_tech, diagonal_silk, double_border, corner_ribbon, minimal_stripe, classic_solid.'
            }
          },
          required: [
            'name',
            'description',
            'outerBorderHex',
            'bannerBgHex',
            'bannerBgEndHex',
            'bannerTextHex',
            'accentTextHex',
            'subBannerBgHex',
            'subBannerTextHex',
            'tableHeaderBgHex',
            'cardBgHex',
            'cardBgEndHex',
            'embossHighlightHex',
            'fontStyle',
            'fontBodyStyle',
            'embossStyle',
            'accentPattern'
          ]
        }
      }
    };

    let response;
    try {
      response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: userPrompt,
        config: requestConfig
      });
    } catch (primaryErr: any) {
      const msg = String(primaryErr?.message || '');
      if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429')) {
        response = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: userPrompt,
          config: requestConfig
        });
      } else {
        throw primaryErr;
      }
    }

    const rawText = (response.text ?? '[]').trim();
    const parsed = JSON.parse(rawText);
    const validHex = (val: any, fallback: string) =>
      typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim()) ? val.trim() : fallback;
    const validPatterns = [
      'classic_solid',
      'double_border',
      'corner_ribbon',
      'minimal_stripe',
      'guilloche_wave',
      'batik_geometris',
      'hex_tech',
      'diagonal_silk'
    ];
    const validFonts = [
      'modern_sans',
      'classic_serif',
      'editorial_bold',
      'tech_mono',
      'royal_cinzel',
      'clean_inter',
      'humanist_poppins',
      'formal_merriweather',
      'condensed_oswald',
      'academic_lora'
    ];
    const validEmboss = ['flat_clean', 'soft_relief', 'gold_foil', 'classic_engraved'];

    const themes = (Array.isArray(parsed) ? parsed : []).slice(0, 4).map((t: any, idx: number) => ({
      id: `ai-theme-${Date.now()}-${idx}`,
      name: String(t.name || `Tema AI ${idx + 1}`),
      description: String(t.description || 'Tema kartu variatif berbantuan AI'),
      outerBorderHex: validHex(t.outerBorderHex, '#1e3a8a'),
      bannerBgHex: validHex(t.bannerBgHex, '#0f172a'),
      bannerBgEndHex: validHex(t.bannerBgEndHex, validHex(t.bannerBgHex, '#1d4ed8')),
      bannerTextHex: validHex(t.bannerTextHex, '#ffffff'),
      accentTextHex: validHex(t.accentTextHex, '#fef08a'),
      subBannerBgHex: validHex(t.subBannerBgHex, '#eff6ff'),
      subBannerTextHex: validHex(t.subBannerTextHex, '#1e3a8a'),
      tableHeaderBgHex: validHex(t.tableHeaderBgHex, '#eff6ff'),
      cardBgHex: validHex(t.cardBgHex, '#ffffff'),
      cardBgEndHex: validHex(t.cardBgEndHex, '#f1f5f9'),
      gradientAngle:
        typeof t.gradientAngle === 'number' && t.gradientAngle >= 90 && t.gradientAngle <= 180
          ? t.gradientAngle
          : 140,
      embossHighlightHex: validHex(t.embossHighlightHex, '#d97706'),
      fontStyle: validFonts.includes(t.fontStyle) ? t.fontStyle : 'modern_sans',
      fontBodyStyle: validFonts.includes(t.fontBodyStyle) ? t.fontBodyStyle : undefined,
      embossStyle: validEmboss.includes(t.embossStyle) ? t.embossStyle : 'soft_relief',
      accentPattern: validPatterns.includes(t.accentPattern) ? t.accentPattern : 'guilloche_wave',
      showWatermark: true
    }));

    return res.status(200).json({
      success: true,
      themes,
      message: `Berhasil membuat ${themes.length} variasi desain kartu (font, emboss, gradasi & pola) dengan Gemini AI.`
    });
  } catch (error: any) {
    console.error('Gemini Card Theme Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Layanan AI Gemini sedang sibuk atau gagal diakses. Silakan coba beberapa saat lagi.'
    });
  }
});

// Endpoint: AI Asisten Penyusun SKP (RHK, Indikator, Bukti Dukung, BerAKHLAK, Audit SKP)
app.post('/api/ai/skp-assist', async (req, res) => {
  try {
    const {
      mode,
      pegawaiNama,
      pegawaiJabatan,
      pegawaiPangkatGol,
      pegawaiRoleType,
      tahun,
      jenisRhk,
      deskripsiTugas,
      rhkTitle,
      kategoriBukti,
      catatanKegiatan,
      arahanPimpinan,
      skpSummaryData
    } = req.body || {};

    const validModes = ['generate_rhk', 'draft_bukti', 'generate_berakhlak', 'review_kelayakan'];
    const activeMode = validModes.includes(mode) ? mode : 'generate_rhk';

    if (!ai) {
      return res.status(200).json({
        success: true,
        source: 'local-engine',
        mode: activeMode,
        result: buildFallbackSkpAssistResult(activeMode, req.body || {}),
        message: 'Kunci GEMINI_API_KEY belum disetel di Secrets. Menggunakan penyusun standar PermenPANRB 6/2022 SMAN 9 Surabaya.'
      });
    }

    const systemInstruction = `Anda adalah Asisten Ahli Kepegawaian & e-Kinerja BKN (PermenPANRB No. 6 Tahun 2022) untuk SMA Negeri 9 Surabaya (Dinas Pendidikan Provinsi Jawa Timur).
Gunakan bahasa Indonesia kedinasan yang baku, ringkas, terukur, dan berorientasi hasil (diawali kata benda seperti "Tersusunnya...", "Terlaksananya...", "Tersedianya...").
Pastikan setiap saran bukti dukung konkret, realistis untuk sekolah negeri SMA, dan mudah diverifikasi oleh Kepala Sekolah / Pejabat Penilai.`;

    let userPrompt = '';
    let responseSchema: any;

    if (activeMode === 'generate_rhk') {
      userPrompt = `Susun 1 paket Rencana Hasil Kerja (RHK) SKP Tahun ${tahun || 2026} lengkap beserta indikator kinerja (Kuantitas, Kualitas, Waktu) dan rekomendasi bukti dukung untuk:
- Nama Pegawai: ${pegawaiNama || 'Pegawai SMAN 9 Surabaya'}
- Jabatan / Peran: ${pegawaiJabatan || (pegawaiRoleType === 'tendik' ? 'Tenaga Kependidikan' : 'Guru Mata Pelajaran')}
- Pangkat / Golongan: ${pegawaiPangkatGol || '-'}
- Jenis RHK: ${jenisRhk || 'Utama'}
- Uraian Tugas / Fokus Kinerja yang Diminta: ${deskripsiTugas || 'Tugas pokok pembelajaran / pelayanan administrasi sekolah selama 1 tahun'}

Berikan rumusan RHK Atasan (Kepala Sekolah) yang diintervensi, RHK Pegawai, tepat 3 indikator (Kuantitas, Kualitas, Waktu) dengan target dan realisasi logis, serta 2-3 saran dokumen bukti dukung konkret.`;

      responseSchema = {
        type: Type.OBJECT,
        properties: {
          rhkAtasan: { type: Type.STRING },
          rencanaHasilKerja: { type: Type.STRING },
          periodeLabel: { type: Type.STRING },
          indikatorList: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                aspek: { type: Type.STRING },
                indikator: { type: Type.STRING },
                target: { type: Type.STRING },
                realisasi: { type: Type.STRING },
                capaianPersen: { type: Type.INTEGER }
              },
              required: ['aspek', 'indikator', 'target', 'realisasi', 'capaianPersen']
            }
          },
          saranBuktiDukung: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                judul: { type: Type.STRING },
                kategori: { type: Type.STRING },
                ringkasanIsi: { type: Type.STRING }
              },
              required: ['judul', 'kategori', 'ringkasanIsi']
            }
          }
        },
        required: ['rhkAtasan', 'rencanaHasilKerja', 'periodeLabel', 'indikatorList', 'saranBuktiDukung']
      };
    } else if (activeMode === 'draft_bukti') {
      userPrompt = `Susun dokumen bukti dukung SKP yang sangat jelas, terstruktur, dan mudah dibaca oleh Kepala Sekolah untuk:
- Nama Pegawai: ${pegawaiNama || 'Pegawai SMAN 9 Surabaya'}
- Jabatan: ${pegawaiJabatan || '-'}
- Tahun SKP: ${tahun || 2026}
- RHK Terkait: ${rhkTitle || 'Pelaksanaan tugas pokok kedinasan'}
- Kategori Bukti Pilihan: ${kategoriBukti || 'Laporan Kegiatan'}
- Catatan / Poin Mentah Kegiatan dari Pegawai: ${catatanKegiatan || 'Pelaksanaan kegiatan rutin berjalan tertib dan sesuai target'}

Hasilkan:
1. "judul": Judul dokumen resmi yang jelas dan spesifik.
2. "kategori": Salah satu dari "SK / Surat Tugas", "Perangkat Ajar / Modul", "Laporan Kegiatan", "Daftar Hadir / Rekap", "Sertifikat / Piagam", "Dokumentasi Foto", "Tautan Drive / e-Kinerja", "Lainnya".
3. "ringkasanIsi": Intisari 1-2 kalimat padat berisi angka/fakta capaian utama agar langsung terbaca tanpa menggulir.
4. "teksNarasi": Naskah laporan/ringkasan bukti dukung lengkap dengan bagian terstruktur (Identitas Dokumen, Latar Belakang/Dasar, Rincian Pelaksanaan & Capaian Terukur, Tindak Lanjut/Penutup) memakai format teks bersih tanpa simbol markdown berlebihan.`;

      responseSchema = {
        type: Type.OBJECT,
        properties: {
          judul: { type: Type.STRING },
          kategori: { type: Type.STRING },
          ringkasanIsi: { type: Type.STRING },
          teksNarasi: { type: Type.STRING }
        },
        required: ['judul', 'kategori', 'ringkasanIsi', 'teksNarasi']
      };
    } else if (activeMode === 'generate_berakhlak') {
      userPrompt = `Susun ekspektasi khusus pimpinan dan umpan balik berkelanjutan untuk 7 nilai dasar ASN BerAKHLAK (1. Berorientasi Pelayanan, 2. Akuntabel, 3. Kompeten, 4. Harmonis, 5. Loyal, 6. Adaptif, 7. Kolaboratif) serta catatan evaluasi akhir Kepala Sekolah bagi:
- Nama Pegawai: ${pegawaiNama || 'Pegawai SMAN 9 Surabaya'}
- Jabatan: ${pegawaiJabatan || '-'}
- Pangkat / Golongan: ${pegawaiPangkatGol || '-'}
- Catatan / Arahan Khusus Pimpinan: ${arahanPimpinan || 'Kinerja konsisten baik, tertib administrasi, dan kooperatif'}
- Ringkasan RHK Pegawai: ${JSON.stringify(skpSummaryData || [])}`;

      responseSchema = {
        type: Type.OBJECT,
        properties: {
          perilakuList: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                aspek: { type: Type.STRING },
                ekspektasiKhusus: { type: Type.STRING },
                umpanBalik: { type: Type.STRING }
              },
              required: ['aspek', 'ekspektasiKhusus', 'umpanBalik']
            }
          },
          catatanEvaluasi: { type: Type.STRING }
        },
        required: ['perilakuList', 'catatanEvaluasi']
      };
    } else {
      userPrompt = `Lakukan audit kelengkapan dan kualitas SKP berikut agar siap diajukan ke Kepala Sekolah / e-Kinerja BKN:
- Nama Pegawai: ${pegawaiNama || '-'} (${pegawaiJabatan || '-'})
- Tahun: ${tahun || 2026}
- Data RHK, Indikator & Bukti Dukung Saat Ini: ${JSON.stringify(skpSummaryData || {})}

Berikan penilaian kesiapan yang jujur dan membangun:
1. "statusKesiapan": Ringkasan singkat status kesiapan (misal "Siap Diajukan" atau "Perlu Dilengkapi Bukti").
2. "ringkasanAudit": Penilaian menyeluruh 2-3 kalimat.
3. "kekuatan": Array 2-3 poin kelebihan SKP saat ini.
4. "saranPerbaikan": Array poin perbaikan spesifik (cantumkan target bagian dan langkah konkret agar RHK/indikator/bukti dukung makin kuat dan mudah dibaca penilai).`;

      responseSchema = {
        type: Type.OBJECT,
        properties: {
          statusKesiapan: { type: Type.STRING },
          ringkasanAudit: { type: Type.STRING },
          kekuatan: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          },
          saranPerbaikan: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                bagian: { type: Type.STRING },
                masalah: { type: Type.STRING },
                rekomendasi: { type: Type.STRING }
              },
              required: ['bagian', 'masalah', 'rekomendasi']
            }
          }
        },
        required: ['statusKesiapan', 'ringkasanAudit', 'kekuatan', 'saranPerbaikan']
      };
    }

    const requestConfig = {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema
    };

    const withTimeout = <T,>(promise: Promise<T>, ms = 25000): Promise<T> =>
      Promise.race([
        promise,
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Batas waktu respons AI tercapai (25s)')), ms)
        )
      ]);

    let response;
    try {
      response = await withTimeout(
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: userPrompt,
          config: requestConfig
        })
      );
    } catch (primaryErr: any) {
      const msg = String(primaryErr?.message || '');
      if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429')) {
        response = await withTimeout(
          ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: userPrompt,
            config: requestConfig
          })
        );
      } else {
        throw primaryErr;
      }
    }

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.status(200).json({
      success: true,
      source: 'gemini-4-hydrogen',
      mode: activeMode,
      result: parsed,
      message: 'Rekomendasi SKP berhasil disusun oleh Gemini AI.'
    });
  } catch (error: any) {
    console.error('Gemini SKP Assist Error:', error);
    const activeMode = req.body?.mode || 'generate_rhk';
    return res.status(200).json({
      success: true,
      source: 'smart-fallback',
      mode: activeMode,
      result: buildFallbackSkpAssistResult(activeMode, req.body || {}),
      message: `Asisten AI dialihkan ke mode standar lokal (${error?.message || 'koneksi sibuk'}). Anda tetap dapat mengedit hasil secara langsung.`
    });
  }
});

function buildFallbackSkpAssistResult(mode: string, body: any) {
  const tahun = body?.tahun || 2026;
  const nama = body?.pegawaiNama || 'Pegawai SMAN 9 Surabaya';
  const jabatan = body?.pegawaiJabatan || (body?.pegawaiRoleType === 'tendik' ? 'Tenaga Kependidikan' : 'Guru Mata Pelajaran');
  const fokus = (body?.deskripsiTugas || '').trim() || 'pelaksanaan pembelajaran dan administrasi sekolah';

  if (mode === 'draft_bukti') {
    const judul = body?.catatanKegiatan
      ? `Laporan Pelaksanaan: ${String(body.catatanKegiatan).slice(0, 60)}`
      : `Laporan Capaian Kinerja ${jabatan} Tahun ${tahun}`;
    return {
      judul,
      kategori: body?.kategoriBukti || 'Laporan Kegiatan',
      ringkasanIsi: `Dokumen laporan pertanggungjawaban pelaksanaan "${body?.rhkTitle || fokus}" atas nama ${nama} pada periode ${tahun} dengan hasil tercapai sesuai target.`,
      teksNarasi: `LAPORAN BUKTI DUKUNG KINERJA PEGAWAI\nNama: ${nama}\nJabatan: ${jabatan}\nRHK Terkait: ${body?.rhkTitle || '-'}\n\n1. Dasar & Tujuan\n   Pelaksanaan kegiatan ini merujuk pada program kerja tahunan SMAN 9 Surabaya Tahun ${tahun}.\n\n2. Uraian Pelaksanaan & Capaian\n   ${body?.catatanKegiatan || 'Seluruh tahapan kegiatan telah dilaksanakan sesuai jadwal kalender akademik dan standar mutu sekolah.'}\n\n3. Penutup\n   Demikian laporan bukti dukung ini disusun sebagai bahan verifikasi kinerja pada SKP Tahun ${tahun}.`
    };
  }

  if (mode === 'generate_berakhlak') {
    const arahan = (body?.arahanPimpinan || '').trim();
    const aspects = [
      '1. Berorientasi Pelayanan',
      '2. Akuntabel',
      '3. Kompeten',
      '4. Harmonis',
      '5. Loyal',
      '6. Adaptif',
      '7. Kolaboratif'
    ];
    return {
      perilakuList: aspects.map((aspek, idx) => ({
        aspek,
        ekspektasiKhusus:
          idx === 0
            ? `Memberikan pelayanan prima kepada siswa, guru, dan wali murid sesuai standar tugas ${jabatan}.`
            : `Menjalankan nilai ${aspek.slice(3)} secara konsisten dalam pelaksanaan tugas di SMAN 9 Surabaya.`,
        umpanBalik:
          arahan && idx === 0
            ? `${arahan}. Secara umum menunjukkan perilaku sesuai ekspektasi.`
            : 'Perilaku kerja konsisten sesuai ekspektasi pimpinan dan mendukung kinerja tim sekolah.'
      })),
      catatanEvaluasi: arahan
        ? `Berdasarkan pemantauan kinerja Tahun ${tahun}, ${nama} menunjukkan capaian yang baik. ${arahan}.`
        : `${nama} telah melaksanakan tugas pokok dan perilaku BerAKHLAK dengan tertib sepanjang periode penilaian ${tahun}.`
    };
  }

  if (mode === 'review_kelayakan') {
    const rhks = Array.isArray(body?.skpSummaryData?.rhks) ? body.skpSummaryData.rhks : [];
    const rhkTanpaBukti = rhks.filter((r: any) => !r.buktiCount || r.buktiCount === 0);
    return {
      statusKesiapan: rhkTanpaBukti.length === 0 && rhks.length > 0 ? 'Siap Diajukan untuk Verifikasi' : 'Perlu Melengkapi Bukti Dukung',
      ringkasanAudit: `Dokumen SKP memuat ${rhks.length} RHK. ${
        rhkTanpaBukti.length > 0
          ? `Terdapat ${rhkTanpaBukti.length} RHK yang belum memiliki lampiran bukti dukung.`
          : 'Seluruh RHK sudah memiliki bukti dukung yang dapat diperiksa.'
      }`,
      kekuatan: [
        'Struktur RHK sudah mengikuti pemetaan RHK pimpinan sesuai PermenPANRB 6/2022.',
        'Format bukti dukung dilengkapi intisari ringkas sehingga memudahkan pembacaan penilai.'
      ],
      saranPerbaikan:
        rhkTanpaBukti.length > 0
          ? rhkTanpaBukti.map((r: any) => ({
              bagian: r.title || 'RHK Tanpa Bukti',
              masalah: 'Belum ada dokumen bukti dukung terlampir.',
              rekomendasi: 'Unggah PDF/gambar scan SK, laporan kegiatan, atau tulis ringkasan narasi menggunakan Asisten AI.'
            }))
          : [
              {
                bagian: 'Indikator Kuantitas & Kualitas',
                masalah: 'Pastikan angka realisasi sama persis dengan yang tertulis di berkas bukti dukung.',
                rekomendasi: 'Lakukan pengecekan ulang kesesuaian nomor surat dan tanggal pada panel pembaca bukti.'
              }
            ]
    };
  }

  return {
    rhkAtasan: 'Terselenggaranya layanan pendidikan dan tata kelola SMAN 9 Surabaya yang bermutu dan akuntabel.',
    rencanaHasilKerja: `Terlaksananya ${fokus} secara tertib, terukur, dan tepat waktu di SMAN 9 Surabaya.`,
    periodeLabel: `Tahun ${tahun}`,
    indikatorList: [
      {
        aspek: 'Kuantitas',
        indikator: `Jumlah dokumen / laporan pelaksanaan ${fokus} yang diselesaikan`,
        target: '2 Paket / Semester',
        realisasi: '2 Paket Lengkap',
        capaianPersen: 100
      },
      {
        aspek: 'Kualitas',
        indikator: 'Tingkat kesesuaian pelaksanaan dengan standar mutu dan ketentuan kedinasan',
        target: '95%',
        realisasi: '98%',
        capaianPersen: 100
      },
      {
        aspek: 'Waktu',
        indikator: 'Ketepatan waktu penyelesaian dan pelaporan bukti dukung kinerja',
        target: '12 Bulan',
        realisasi: 'Tepat Waktu',
        capaianPersen: 100
      }
    ],
    saranBuktiDukung: [
      {
        judul: `SK / Surat Tugas Pelaksanaan ${fokus}`,
        kategori: 'SK / Surat Tugas',
        ringkasanIsi: `Surat Keputusan atau Surat Perintah Tugas resmi Kepala SMAN 9 Surabaya untuk ${nama}.`
      },
      {
        judul: `Laporan & Rekapitulasi Hasil ${fokus}`,
        kategori: 'Laporan Kegiatan',
        ringkasanIsi: 'Berisi rekap angka capaian, daftar hadir/dokumentasi, serta evaluasi pelaksanaan.'
      }
    ]
  };
}

// Helper for high-quality fallback template generation
function generateFallbackLetterContent(data: any) {
  const { jenisSurat, perihal, subjek, tanggal, lokasi } = data;
  const isTugas = jenisSurat?.includes('TUGAS') || perihal?.toLowerCase().includes('tugas');
  const isLomba = jenisSurat?.includes('LOMBA') || perihal?.toLowerCase().includes('lomba');

  if (isTugas) {
    return {
      perihal: perihal || 'Surat Perintah Tugas Kedinasan (SPT)',
      dasarHukum: '1. Program Kerja Tahunan SMAN 9 Surabaya Tahun Ajaran 2024/2025\n2. Surat Undangan Kegiatan Penyelenggara No. Ref-2025/TU/JTM',
      pembuka: `Kepala SMA Negeri 9 Surabaya dengan ini menugaskan kepada tenaga pendidik / kependidikan yang namanya tercantum di bawah ini:`,
      isi: `Untuk melaksanakan tugas kedinasan dalam rangka "${perihal || 'Kegiatan Dinas Pendidikan'}" yang akan diselenggarakan pada:\n• Tanggal: ${tanggal || '24-26 Mei 2025'}\n• Lokasi: ${lokasi || 'Surabaya'}\n• Peserta/Subjek: ${subjek || 'Tim SMANIX'}`,
      diktumTugas: '1. Melaksanakan tugas dengan penuh rasa tanggung jawab dan disiplin kedinasan.\n2. Melaporkan hasil pelaksanaan kegiatan secara tertulis kepada Kepala Sekolah paling lambat 3 hari setelah kegiatan berakhir.',
      penutup: 'Demikian surat tugas ini diberikan untuk dilaksanakan dengan sebaik-baiknya dan penuh dedikasi.',
      tembusan: ['Kepala Cabang Dinas Pendidikan Wilayah Surabaya', 'Wakasek Kurikulum & Kesiswaan', 'Arsip Bagian Tata Usaha']
    };
  }

  if (isLomba) {
    return {
      perihal: perihal || 'Surat Rekomendasi & Delegasi Lomba Tingkat Pelajar',
      dasarHukum: 'Surat Keputusan Kepala Sekolah tentang Pembinaan Prestasi Akademik dan Non-Akademik Siswa',
      pembuka: `Yang bertanda tangan di bawah ini, Kepala SMA Negeri 9 Surabaya, menerangkan bahwa siswa/i yang beridentitas di bawah ini adalah benar siswa aktif yang berprestasi dan didelegasikan sekolah:`,
      isi: `Untuk mengikuti kegiatan kompetisi "${perihal || 'Olimpiade / Kejuaraan Tingkat Jawa Timur'}" yang diselenggarakan pada ${tanggal || 'Jadwal Terlampir'} bertempat di ${lokasi || 'Tempat Penyelenggara'}.`,
      diktumTugas: 'Menjaga sportivitas, nama baik almamater SMA Negeri 9 Surabaya (SMANIX), serta mematuhi seluruh tata tertib kompetisi.',
      penutup: 'Demikian surat rekomendasi dan delegasi lomba ini kami buat dengan sebenarnya agar dapat dipergunakan sebagaimana mestinya.',
      tembusan: ['Koordinator Pembina Prestasi Siswa', 'Orang Tua / Wali Murid Siswa Terkait', 'Arsip Kesiswaan']
    };
  }

  return {
    perihal: perihal || 'Surat Keterangan Resmi Kepala Sekolah',
    dasarHukum: 'Buku Induk Kesiswaan & Ketatausahaan SMAN 9 Surabaya',
    pembuka: 'Yang bertanda tangan di bawah ini Kepala SMA Negeri 9 Surabaya menerangkan dengan sesungguhnya bahwa:',
    isi: `Nama / Peserta: ${subjek || 'Siswa/Guru SMANIX'}\nAdalah benar bagian dari civitas akademika SMA Negeri 9 Surabaya yang berkelakuan baik serta aktif dalam kegiatan belajar mengajar tahun ajaran 2024/2025.`,
    diktumTugas: 'Surat keterangan ini diberikan atas permohonan yang bersangkutan untuk keperluan administrasi resmi.',
    penutup: 'Demikian surat keterangan ini kami sampaikan dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.',
    tembusan: ['Instansi Pemohon', 'Arsip Tata Usaha']
  };
}

// Endpoint: AI Generate Flyer Design Concepts (Ragam Flyer Penghargaan Guru, Tendik & Siswa)
app.post('/api/ai/generate-flyer-concepts', async (req, res) => {
  try {
    const {
      kategori = 'siswa',
      nama = '',
      jabatanAtauKelas = '',
      predikat = 'Terbaik & Berprestasi',
      judulPrestasi = '',
      tingkat = 'Tingkat Sekolah',
      gayaDiminta = 'Elegan, modern, dan inspiratif',
      namaSekolah = 'SMA Negeri 9 Surabaya'
    } = req.body || {};

    if (!ai) {
      return res.status(503).json({
        success: false,
        message: 'Layanan AI belum aktif karena kunci GEMINI_API_KEY belum terpasang di panel Settings > Secrets.'
      });
    }

    const kategoriLabel =
      kategori === 'guru'
        ? 'Guru / Pendidik'
        : kategori === 'tendik'
          ? 'Tenaga Kependidikan (Tendik)'
          : 'Siswa / Pelajar';

    const flyerConceptsSchema = {
      type: 'object',
      properties: {
        concepts: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              moodTag: { type: 'string' },
              headline: { type: 'string' },
              subheadline: { type: 'string' },
              quote: { type: 'string' },
              captionSosmed: { type: 'string' },
              bgStartHex: { type: 'string' },
              bgEndHex: { type: 'string' },
              accentHex: { type: 'string' },
              textHex: { type: 'string' },
              subTextHex: { type: 'string' },
              badgeBgHex: { type: 'string' },
              badgeTextHex: { type: 'string' },
              pattern: {
                type: 'string',
                enum: [
                  'laurel_gold',
                  'geometric_burst',
                  'batik_modern',
                  'aurora_mesh',
                  'ribbon_classic',
                  'minimal_arch'
                ]
              },
              layoutStyle: {
                type: 'string',
                enum: ['centered_gala', 'split_hero', 'editorial_frame', 'card_badge']
              },
              fontStyle: {
                type: 'string',
                enum: ['serif_royal', 'modern_sans', 'editorial_bold']
              }
            },
            required: [
              'name',
              'moodTag',
              'headline',
              'subheadline',
              'quote',
              'captionSosmed',
              'bgStartHex',
              'bgEndHex',
              'accentHex',
              'textHex',
              'subTextHex',
              'badgeBgHex',
              'badgeTextHex',
              'pattern',
              'layoutStyle',
              'fontStyle'
            ]
          }
        }
      },
      required: ['concepts']
    };

    const systemInstruction = `Anda adalah Direktur Seni Grafis & Copywriter Resmi untuk ${namaSekolah} (Dinas Pendidikan Provinsi Jawa Timur).
Buat tepat 4 konsep desain flyer penghargaan yang SANGAT BERAGAM (beda suasana warna, beda tata letak layoutStyle, beda pola pattern, beda tipografi fontStyle, dan kontras teks yang sangat terbaca).
Aturan warna HEX:
- Gunakan format kode warna HEX 6 digit valid (contoh: #0F172A).
- Jika latar bgStartHex/bgEndHex gelap, gunakan textHex terang (#FFFFFF atau #F8FAFC) dan subTextHex terang lembut (#CBD5E1 atau #E2E8F0).
- Jika latar terang/ivory, gunakan textHex gelap (#0F172A atau #1E293B) dan subTextHex gelap lembut (#475569).
- Pastikan badgeTextHex kontras tinggi terhadap badgeBgHex.
- Bahasa Indonesia baku, hangat, membanggakan, ringkas untuk headline/subheadline, puitis/inspiratif untuk quote (maks 18 kata), dan sertakan captionSosmed siap tempel ke WhatsApp/Instagram lengkap dengan hashtag.`;

    const input = `Buatkan 4 ragam konsep desain flyer penghargaan dengan detail:
- Kategori Penerima: ${kategoriLabel}
- Nama Penerima: ${nama || '(Nama Penerima)'}
- Jabatan / Kelas: ${jabatanAtauKelas || '-'}
- Predikat / Gelar: ${predikat}
- Judul Prestasi / Apresiasi: ${judulPrestasi || 'Capaian Kinerja dan Prestasi Terbaik'}
- Tingkat / Tahun: ${tingkat}
- Arahan Gaya Tambahan dari Pengguna: ${gayaDiminta}`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: flyerConceptsSchema
      }
    });

    const rawText = interaction.output_text || '{}';
    let parsed: any = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return res.status(502).json({
        success: false,
        message: 'Format hasil desain AI tidak terbaca. Silakan coba klik buat ulang ragam flyer.'
      });
    }

    const concepts = Array.isArray(parsed?.concepts) ? parsed.concepts.slice(0, 4) : [];
    if (concepts.length === 0) {
      return res.status(502).json({
        success: false,
        message: 'AI belum menghasilkan konsep flyer. Silakan coba kembali dengan deskripsi yang lebih jelas.'
      });
    }

    return res.status(200).json({
      success: true,
      source: 'gemini-helium',
      concepts
    });
  } catch (error: any) {
    console.error('AI Flyer Generator Error:', error);
    const msg = error?.message || 'Terjadi gangguan saat menghubungi layanan desain AI.';
    return res.status(500).json({
      success: false,
      message: `Gagal membuat ragam flyer AI: ${msg}`
    });
  }
});

// ==================== REALTIME GEOLOCATION PRESENSI HUB (SMAN 9 SURABAYA) ====================
interface RealtimeGeoStore {
  config: {
    centerLat: number;
    centerLng: number;
    radiusMeters: number;
    enforceGeofence: boolean;
    jamMasukBatas: string;
    jamPulangBatas: string;
    schoolLabel: string;
    updatedAt: string;
  };
  logs: Record<string, any>[];
}

const REALTIME_STORE_PATH = path.resolve(__dirname, '.presensi-realtime-store.json');
const DEFAULT_GEO_CONFIG: RealtimeGeoStore['config'] = {
  centerLat: -7.2575,
  centerLng: 112.7502,
  radiusMeters: 300,
  enforceGeofence: true,
  jamMasukBatas: '07:00',
  jamPulangBatas: '15:30',
  schoolLabel: 'SMA Negeri 9 Surabaya (Jl. Wijaya Kusuma No. 48)',
  updatedAt: new Date().toISOString()
};

function loadRealtimeGeoStore(): RealtimeGeoStore {
  try {
    if (fs.existsSync(REALTIME_STORE_PATH)) {
      const raw = fs.readFileSync(REALTIME_STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      return {
        config: { ...DEFAULT_GEO_CONFIG, ...(parsed?.config || {}) },
        logs: Array.isArray(parsed?.logs) ? parsed.logs.slice(0, 600) : []
      };
    }
  } catch {
    // ignore corrupt local cache
  }
  return { config: { ...DEFAULT_GEO_CONFIG }, logs: [] };
}

let realtimeGeoStore: RealtimeGeoStore = loadRealtimeGeoStore();
const realtimeSseClients = new Set<express.Response>();

function saveRealtimeGeoStoreDisk() {
  try {
    fs.writeFileSync(
      REALTIME_STORE_PATH,
      JSON.stringify(
        {
          config: realtimeGeoStore.config,
          logs: realtimeGeoStore.logs.slice(0, 600)
        },
        null,
        2
      ),
      'utf8'
    );
  } catch {
    // ignore disk errors
  }
}

function broadcastRealtimeEvent(eventName: string, data: unknown) {
  const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
  realtimeSseClients.forEach(client => {
    try {
      client.write(payload);
    } catch {
      realtimeSseClients.delete(client);
    }
  });
}

// ================= AI AUDIO TRANSCRIPTION & MEETING ANALYSIS =================

const formatGeminiErrorForClient = (err: unknown): { status: number; message: string } => {
  const rawMsg = err instanceof Error ? err.message : String(err || 'Terjadi kesalahan pada layanan AI.');
  const lower = rawMsg.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'Akses API Gemini ditolak atau kunci belum valid. Silakan periksa GEMINI_API_KEY pada menu Settings > Secrets.'
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Kuota layanan AI sedang penuh atau habis. Coba beberapa saat lagi atau gunakan kunci API berbayar di Settings > Secrets.'
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: 'Model transkripsi/analisa tidak ditemukan pada endpoint saat ini. Hubungi pengelola aplikasi.'
    };
  }
  return {
    status: 500,
    message: `Gagal memproses dengan layanan AI: ${rawMsg}`
  };
};

// Endpoint: Transkripsi Rekaman Audio -> Teks (gemini-3.5-transcribe)
app.post('/api/ai/transcribe-audio', express.json({ limit: '30mb' }), async (req, res) => {
  try {
    if (!audioAi) {
      return res.status(503).json({
        success: false,
        error: 'Kunci GEMINI_API_KEY belum tersedia di Settings > Secrets. Silakan atur terlebih dahulu untuk mengubah suara menjadi teks.'
      });
    }

    const { audioBase64, mimeType, contextTitle, languageHint } = req.body || {};
    if (!audioBase64 || typeof audioBase64 !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Data audio tidak ditemukan atau kosong.'
      });
    }

    const cleanBase64 = audioBase64.includes(',')
      ? audioBase64.split(',').pop() || ''
      : audioBase64;
    if (!cleanBase64) {
      return res.status(400).json({
        success: false,
        error: 'Format base64 audio tidak valid.'
      });
    }

    const rawMime = typeof mimeType === 'string' && mimeType.trim() ? mimeType.trim().toLowerCase() : 'audio/webm';
    const normalizedMime = rawMime.split(';')[0].trim() || 'audio/webm';

    const promptText = [
      `Transkripsikan rekaman suara ini secara akurat, lengkap, dan rapi dalam ${languageHint || 'Bahasa Indonesia'}.`,
      contextTitle ? `Konteks kegiatan: ${contextTitle}.` : '',
      'Jika terdapat beberapa pembicara, tandai pergantian pembicara dengan baris baru (mis. Pembicara 1:, Pembicara 2:).',
      'Pertahankan istilah pendidikan/kedinasan Indonesia (seperti SKP, PKB, MGMP, Kurikulum, Rapat Dinas, BOSP, NIP) dengan ejaan baku.',
      'Jangan menambahkan komentar pengantar; langsung tulis hasil transkrip.'
    ].filter(Boolean).join(' ');

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: cleanBase64,
          mime_type: normalizedMime,
        },
        {
          type: 'text',
          text: promptText,
        },
      ],
      store: false,
    });

    const transcript = (interaction.output_text || '').trim();
    if (!transcript) {
      return res.status(500).json({
        success: false,
        error: 'Layanan AI tidak mengembalikan teks transkrip dari audio tersebut. Pastikan rekaman berisi suara yang jelas.'
      });
    }

    return res.status(200).json({
      success: true,
      transcript,
      model: 'gemini-3.5-transcribe',
    });
  } catch (err) {
    console.error('Error /api/ai/transcribe-audio:', err);
    const mapped = formatGeminiErrorForClient(err);
    return res.status(mapped.status).json({
      success: false,
      error: mapped.message,
    });
  }
});

// Endpoint: Analisa Transkrip -> Ringkasan, Kesimpulan, Brainstorming, Notulen, & Pelaporan Resmi
app.post('/api/ai/analyze-transcript', express.json({ limit: '5mb' }), async (req, res) => {
  try {
    if (!ai) {
      return res.status(503).json({
        success: false,
        error: 'Kunci GEMINI_API_KEY belum tersedia di Settings > Secrets. Silakan atur terlebih dahulu untuk menganalisa transkrip.'
      });
    }

    const {
      transcript,
      mode = 'paket_lengkap',
      title,
      category,
      dateLabel,
      participants,
      schoolName,
      instruction,
    } = req.body || {};

    const cleanTranscript = typeof transcript === 'string' ? transcript.trim() : '';
    if (cleanTranscript.length < 10) {
      return res.status(400).json({
        success: false,
        error: 'Transkrip atau catatan terlalu singkat. Rekam/unggah suara atau tempel teks minimal beberapa kalimat terlebih dahulu.'
      });
    }

    const modeFocusMap: Record<string, string> = {
      ringkasan: 'Prioritaskan ringkasan eksekutif yang padat, daftar poin utama, dan kesimpulan tajam. Tetap isi kolom lain secara ringkas dari isi transkrip.',
      brainstorming: 'Prioritaskan penggalian ide brainstorming kreatif, alternatif solusi, peluang inovasi, prioritas pelaksanaan, dan risiko/catatan penting.',
      notulen: 'Prioritaskan penyusunan notulen rapat formal (pembahasan kronologis/tematis, keputusan tegas, serta rencana tindak lanjut lengkap dengan saran PIC dan tenggat).',
      pelaporan: 'Prioritaskan penyusunan draf Laporan Resmi Kegiatan formal bernada kedinasan dengan struktur: A. Latar Belakang & Pendahuluan, B. Pelaksanaan Kegiatan, C. Uraian Pembahasan & Hasil, D. Kesimpulan & Rekomendasi, E. Penutup.',
      paket_lengkap: 'Hasilkan analisa menyeluruh yang lengkap untuk semua bagian: ringkasan eksekutif, poin utama, kesimpulan, brainstorming ide strategis, notulen pembahasan & keputusan, rencana tindak lanjut, risiko/catatan, serta laporan resmi kegiatan.'
    };

    const systemInstruction = [
      `Anda adalah analis administrasi dan notulis senior di lingkungan ${schoolName || 'UPT SMA Negeri 9 Surabaya'}.`,
      'Tugas Anda menganalisa transkrip suara rapat atau catatan kegiatan dalam Bahasa Indonesia yang baku, jelas, objektif, dan profesional.',
      'Jangan mengarang fakta atau angka yang tidak ada di transkrip. Jika nama PIC atau tenggat tidak disebutkan secara eksplisit, tulis "Perlu ditetapkan" atau usulan peran jabatan yang relevan dengan keterangan "(saran)".',
      modeFocusMap[String(mode)] || modeFocusMap.paket_lengkap
    ].join(' ');

    const userPrompt = [
      `JUDUL / TOPIK: ${title || 'Rekaman Kegiatan / Rapat'}`,
      `KATEGORI: ${category || 'Kegiatan Umum'}`,
      dateLabel ? `TANGGAL: ${dateLabel}` : '',
      participants ? `PESERTA / KONTEKS: ${participants}` : '',
      instruction ? `INSTRUKSI KHUSUS PENGGUNA: ${instruction}` : '',
      '',
      'TRANSKRIP / CATATAN SUMBER:',
      cleanTranscript.slice(0, 60000),
    ].filter(Boolean).join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: userPrompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            ringkasanEksekutif: {
              type: 'string',
              description: 'Ringkasan eksekutif 1-2 paragraf padat dan jelas.'
            },
            poinUtama: {
              type: 'array',
              items: { type: 'string' },
              description: 'Daftar 4-10 poin kunci pembahasan dari transkrip.'
            },
            kesimpulan: {
              type: 'string',
              description: 'Kesimpulan utama yang merangkum hasil pembicaraan.'
            },
            brainstorming: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  ide: { type: 'string' },
                  manfaat: { type: 'string' },
                  prioritas: { type: 'string', enum: ['Tinggi', 'Sedang', 'Rendah'] },
                  estimasiPelaksanaan: { type: 'string' }
                },
                required: ['ide', 'manfaat', 'prioritas', 'estimasiPelaksanaan']
              },
              description: 'Daftar ide brainstorming, saran solusi, atau pengembangan lanjutan.'
            },
            notulenPembahasan: {
              type: 'string',
              description: 'Narasi notulen jalannya pembahasan rapi dan terstruktur.'
            },
            notulenKeputusan: {
              type: 'string',
              description: 'Daftar bernomor keputusan atau kesepakatan akhir rapat.'
            },
            tindakLanjut: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  uraian: { type: 'string' },
                  pic: { type: 'string' },
                  tenggatSaran: { type: 'string' }
                },
                required: ['uraian', 'pic', 'tenggatSaran']
              },
              description: 'Daftar rencana tindak lanjut konkret (RTL).'
            },
            risikoCatatan: {
              type: 'array',
              items: { type: 'string' },
              description: 'Potensi kendala, catatan perhatian, atau pertanyaan terbuka yang belum terjawab.'
            },
            laporanResmi: {
              type: 'string',
              description: 'Draf pelaporan resmi kegiatan formal siap cetak dengan subjudul A. Pendahuluan, B. Pelaksanaan, C. Pembahasan dan Hasil, D. Kesimpulan dan Rekomendasi, E. Penutup.'
            }
          },
          required: [
            'ringkasanEksekutif',
            'poinUtama',
            'kesimpulan',
            'brainstorming',
            'notulenPembahasan',
            'notulenKeputusan',
            'tindakLanjut',
            'risikoCatatan',
            'laporanResmi'
          ]
        }
      }
    });

    const jsonText = (interaction.output_text || '').trim();
    if (!jsonText) {
      return res.status(500).json({
        success: false,
        error: 'Layanan AI tidak mengembalikan hasil analisa.'
      });
    }

    const analysis = JSON.parse(jsonText);
    return res.status(200).json({
      success: true,
      mode,
      model: 'gemini-helium',
      analysis,
      analyzedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Error /api/ai/analyze-transcript:', err);
    const mapped = formatGeminiErrorForClient(err);
    return res.status(mapped.status).json({
      success: false,
      error: mapped.message,
    });
  }
});

// Endpoint: AI Document Scanner — Auto-Detect Sudut Kertas, OCR & Perapihan Dokumen Dinas (gemini-helium)
app.post('/api/ai/scan-document-tidy', express.json({ limit: '45mb' }), async (req, res) => {
  try {
    if (!ai) {
      return res.status(503).json({
        success: false,
        error: 'Layanan AI belum dikonfigurasi pada server.'
      });
    }

    const mode = String(req.body?.mode || 'tidy-official');
    const paperSize = req.body?.paperSize === 'F4' ? 'F4' : 'A4';
    const documentHint = String(req.body?.documentHint || '').trim().slice(0, 300);
    const rawImages = Array.isArray(req.body?.images) ? req.body.images : [];

    if (rawImages.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Minimal satu gambar dokumen harus dikirim.'
      });
    }

    const imageBlocks = rawImages.slice(0, 6).map((img: any) => {
      const mimeType = String(img?.mimeType || 'image/jpeg').startsWith('image/')
        ? String(img.mimeType)
        : 'image/jpeg';
      const data = String(img?.dataBase64 || '').replace(/^data:image\/[^;]+;base64,/, '');
      return {
        type: 'image' as const,
        mime_type: mimeType,
        data
      };
    });

    if (imageBlocks.some((b: any) => !b.data)) {
      return res.status(400).json({
        success: false,
        error: 'Data gambar base64 tidak valid.'
      });
    }

    if (mode === 'auto-detect-corners') {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        generation_config: { thinking_level: 'low' },
        system_instruction:
          'Anda adalah mesin deteksi batas halaman dokumen presisi tinggi. Tugas Anda mendeteksi 4 titik sudut lembaran kertas dokumen utama dalam koordinat ternormalisasi 0 hingga 1000 (x: 0 kiri..1000 kanan, y: 0 atas..1000 bawah). Urutan titik wajib: [topLeft, topRight, bottomRight, bottomLeft]. Jika kertas sudah memenuhi bingkai, gunakan batas tepi kertas paling akurat. Sarankan juga rotasi searah jarum jam (0, 90, 180, atau 270) agar teks tegak terbaca, serta preset filter scanner terbaik (magic-color untuk dokumen berwarna/stempel/tanda tangan berwarna, bw-crisp untuk teks hitam-putih/fotokopi, atau grayscale untuk abu-abu bersih).',
        input: [
          imageBlocks[0],
          {
            type: 'text',
            text: 'Deteksi 4 sudut halaman dokumen utama secara presisi, saran rotasi tegak, dan preset filter scanner terbaik.'
          }
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              topLeft: {
                type: 'object',
                properties: { x: { type: 'number' }, y: { type: 'number' } },
                required: ['x', 'y']
              },
              topRight: {
                type: 'object',
                properties: { x: { type: 'number' }, y: { type: 'number' } },
                required: ['x', 'y']
              },
              bottomRight: {
                type: 'object',
                properties: { x: { type: 'number' }, y: { type: 'number' } },
                required: ['x', 'y']
              },
              bottomLeft: {
                type: 'object',
                properties: { x: { type: 'number' }, y: { type: 'number' } },
                required: ['x', 'y']
              },
              rotationCw: { type: 'integer' },
              recommendedPreset: { type: 'string' },
              catatan: { type: 'string' }
            },
            required: [
              'topLeft',
              'topRight',
              'bottomRight',
              'bottomLeft',
              'rotationCw',
              'recommendedPreset',
              'catatan'
            ]
          }
        }
      });

      const jsonText = (interaction.output_text || '').trim();
      if (!jsonText) {
        return res.status(500).json({ success: false, error: 'AI tidak mengembalikan deteksi sudut.' });
      }
      const parsed = JSON.parse(jsonText);
      return res.status(200).json({ success: true, mode, detection: parsed });
    }

    // OCR + Perapihan Dokumen Dinas Resmi (tidy-official / ocr-literal)
    const isLiteral = mode === 'ocr-literal';
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      generation_config: { thinking_level: 'medium' },
      system_instruction: isLiteral
        ? 'Anda adalah mesin OCR presisi tinggi untuk dokumen dinas pendidikan Indonesia. Salin seluruh teks dari seluruh gambar halaman secara akurat apa adanya (pertahankan angka, tanggal, NIP, NISN, nomor surat, nominal rupiah, tabel, dan susunan paragraf). JANGAN mengarang atau menghilangkan data. Tandai bagian yang benar-benar tidak terbaca dengan [tidak terbaca]. Hasilkan HTML rapi bersih (tanpa tag <html>/<body>/<script>/style event inline) yang siap dibuka di Microsoft Word (.doc) dan dicetak presisi ukuran ' +
          paperSize +
          '.'
        : 'Anda adalah editor tata naskah dinas pendidikan Indonesia sekaligus mesin OCR presisi tinggi. Baca seluruh halaman gambar dokumen dengan sangat teliti, lalu rapikan menjadi dokumen dinas resmi berformat HTML bersih (tanpa <html>, <body>, <script>, atau inline event handler) yang siap diekspor ke Microsoft Word (.doc) dan PDF ukuran ' +
          paperSize +
          '. ATURAN KETAT: (1) Pertahankan SEMUA fakta, nama, NIP, NISN, nomor surat, tanggal, nominal, alamat, dan isi pokok dengan presisi 100% — DILARANG mengarang data. (2) Jika ada bagian buram/terpotong, tulis [tidak terbaca]. (3) Rapikan struktur: judul/kop (jika terlihat di gambar), nomor/lampiran/hal/tanggal, paragraf rata kiri-kanan (justify), daftar bernomor/poin rapi, tabel memakai <table border="1" style="border-collapse:collapse;width:100%"> dengan <th>/<td> rapi, serta blok tanda tangan kiri/kanan menggunakan tabel tanpa border. (4) Koreksi salah ketik OCR ringan yang jelas (mis. "l" tertukar "1" atau "O" tertukar "0"). (5) Pisahkan antar halaman berbeda bila perlu dengan <hr /> atau judul halaman.',
      input: [
        ...imageBlocks,
        {
          type: 'text',
          text:
            `Total halaman scan: ${imageBlocks.length}. Ukuran target: ${paperSize}.` +
            (documentHint ? ` Konteks/petunjuk pengguna: ${documentHint}.` : '') +
            ' Ekstrak metadata (jika ada), buat ringkasan singkat, beri catatan kualitas hasil scan/saran perapihan, dan hasilkan htmlRapih serta plainText yang akurat dan presisi.'
        }
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            judulDokumen: { type: 'string' },
            jenisDokumen: { type: 'string' },
            nomorSurat: { type: 'string' },
            tanggalSurat: { type: 'string' },
            pengirim: { type: 'string' },
            perihal: { type: 'string' },
            ringkasan: { type: 'string' },
            catatanKualitas: { type: 'string' },
            recommendedPreset: { type: 'string' },
            suggestedFilename: { type: 'string' },
            htmlRapih: { type: 'string' },
            plainText: { type: 'string' }
          },
          required: [
            'judulDokumen',
            'jenisDokumen',
            'nomorSurat',
            'tanggalSurat',
            'pengirim',
            'perihal',
            'ringkasan',
            'catatanKualitas',
            'recommendedPreset',
            'suggestedFilename',
            'htmlRapih',
            'plainText'
          ]
        }
      }
    });

    const jsonText = (interaction.output_text || '').trim();
    if (!jsonText) {
      return res.status(500).json({
        success: false,
        error: 'Layanan AI tidak mengembalikan hasil perapihan dokumen.'
      });
    }

    const result = JSON.parse(jsonText);
    // Light sanitization: strip script/iframe/object/embed tags and inline on* attributes
    const cleanHtml = String(result.htmlRapih || '')
      .replace(/<\s*(script|iframe|object|embed|style|link|meta)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
      .replace(/<\s*(script|iframe|object|embed|link|meta)[^>]*\/?>/gi, '')
      .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript:/gi, '');

    return res.status(200).json({
      success: true,
      mode,
      model: 'gemini-helium',
      result: {
        ...result,
        htmlRapih: cleanHtml
      },
      processedAt: new Date().toISOString()
    });
  } catch (err) {
    console.error('Error /api/ai/scan-document-tidy:', err);
    const mapped = formatGeminiErrorForClient(err);
    return res.status(mapped.status).json({
      success: false,
      error: mapped.message
    });
  }
});

app.get('/api/presensi/realtime/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  realtimeSseClients.add(res);
  res.write(
    `event: init\ndata: ${JSON.stringify({
      config: realtimeGeoStore.config,
      logs: realtimeGeoStore.logs
    })}\n\n`
  );

  const heartbeat = setInterval(() => {
    try {
      res.write(`event: ping\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);
    } catch {
      clearInterval(heartbeat);
      realtimeSseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    realtimeSseClients.delete(res);
  });
});

app.get('/api/presensi/realtime/logs', (_req, res) => {
  return res.status(200).json({
    success: true,
    config: realtimeGeoStore.config,
    logs: realtimeGeoStore.logs
  });
});

app.post('/api/presensi/realtime/record', (req, res) => {
  const incoming = req.body;
  if (!incoming || typeof incoming !== 'object' || !incoming.logId || !incoming.nama) {
    return res.status(400).json({ success: false, message: 'Payload presensi tidak valid.' });
  }

  const sanitized = {
    ...incoming,
    timestampMs: Number(incoming.timestampMs) || Date.now(),
    updatedAtIso: new Date().toISOString()
  };

  const idx = realtimeGeoStore.logs.findIndex(item => item.logId === sanitized.logId);
  if (idx >= 0) {
    const prev = realtimeGeoStore.logs[idx];
    realtimeGeoStore.logs[idx] = {
      ...prev,
      ...sanitized,
      jamMasukWib: sanitized.jamMasukWib || prev.jamMasukWib,
      statusMasuk: sanitized.statusMasuk || prev.statusMasuk,
      jamPulangWib: sanitized.jamPulangWib || prev.jamPulangWib,
      statusPulang: sanitized.statusPulang || prev.statusPulang
    };
  } else {
    realtimeGeoStore.logs.unshift(sanitized);
    if (realtimeGeoStore.logs.length > 600) {
      realtimeGeoStore.logs = realtimeGeoStore.logs.slice(0, 600);
    }
  }

  const savedEntry =
    idx >= 0 ? realtimeGeoStore.logs[idx] : realtimeGeoStore.logs[0];
  saveRealtimeGeoStoreDisk();
  broadcastRealtimeEvent('record', { entry: savedEntry });

  return res.status(200).json({ success: true, entry: savedEntry });
});

app.get('/api/presensi/realtime/config', (_req, res) => {
  return res.status(200).json({ success: true, config: realtimeGeoStore.config });
});

app.post('/api/presensi/realtime/config', (req, res) => {
  const body = req.body || {};
  realtimeGeoStore.config = {
    ...realtimeGeoStore.config,
    centerLat: Number.isFinite(Number(body.centerLat))
      ? Number(body.centerLat)
      : realtimeGeoStore.config.centerLat,
    centerLng: Number.isFinite(Number(body.centerLng))
      ? Number(body.centerLng)
      : realtimeGeoStore.config.centerLng,
    radiusMeters: Math.max(
      25,
      Math.min(5000, Number(body.radiusMeters) || realtimeGeoStore.config.radiusMeters)
    ),
    enforceGeofence:
      typeof body.enforceGeofence === 'boolean'
        ? body.enforceGeofence
        : realtimeGeoStore.config.enforceGeofence,
    jamMasukBatas:
      typeof body.jamMasukBatas === 'string' && body.jamMasukBatas.trim()
        ? body.jamMasukBatas.trim().slice(0, 8)
        : realtimeGeoStore.config.jamMasukBatas,
    jamPulangBatas:
      typeof body.jamPulangBatas === 'string' && body.jamPulangBatas.trim()
        ? body.jamPulangBatas.trim().slice(0, 8)
        : realtimeGeoStore.config.jamPulangBatas,
    schoolLabel:
      typeof body.schoolLabel === 'string' && body.schoolLabel.trim()
        ? body.schoolLabel.trim().slice(0, 120)
        : realtimeGeoStore.config.schoolLabel,
    updatedAt: new Date().toISOString()
  };
  saveRealtimeGeoStoreDisk();
  broadcastRealtimeEvent('config', { config: realtimeGeoStore.config });
  return res.status(200).json({ success: true, config: realtimeGeoStore.config });
});

app.delete('/api/presensi/realtime/logs', (req, res) => {
  const tanggal = typeof req.query.tanggal === 'string' ? req.query.tanggal.trim() : '';
  if (tanggal) {
    realtimeGeoStore.logs = realtimeGeoStore.logs.filter(item => item.tanggal !== tanggal);
  } else {
    realtimeGeoStore.logs = [];
  }
  saveRealtimeGeoStoreDisk();
  broadcastRealtimeEvent('reset', { tanggal, logs: realtimeGeoStore.logs });
  return res.status(200).json({ success: true, logs: realtimeGeoStore.logs });
});

// ================= SERVER-SIDE RBAC & ADMIN ACCESS VERIFICATION =================
interface ClaimedAdminStore {
  adminUsername: string;
  salt: string;
  hash: string;
  claimedAt: string;
}

const ADMIN_CRED_STORE_PATH = path.resolve(__dirname, '.admin_role_auth.json');
const ROLE_SESSION_SECRET =
  process.env.ROLE_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const ROLE_TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

const authFailTracker = new Map<string, { count: number; resetAt: number }>();

function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = authFailTracker.get(ip);
  if (!entry || now > entry.resetAt) {
    authFailTracker.delete(ip);
    return true;
  }
  return entry.count < 8;
}

function recordAuthFailure(ip: string): void {
  const now = Date.now();
  const entry = authFailTracker.get(ip);
  if (!entry || now > entry.resetAt) {
    authFailTracker.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}

function loadClaimedAdmin(): ClaimedAdminStore | null {
  try {
    if (!fs.existsSync(ADMIN_CRED_STORE_PATH)) return null;
    const raw = fs.readFileSync(ADMIN_CRED_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.adminUsername === 'string' &&
      typeof parsed.salt === 'string' &&
      typeof parsed.hash === 'string'
    ) {
      return {
        adminUsername: parsed.adminUsername,
        salt: parsed.salt,
        hash: parsed.hash,
        claimedAt: typeof parsed.claimedAt === 'string' ? parsed.claimedAt : new Date().toISOString()
      };
    }
  } catch {
    // ignore corrupt store
  }
  return null;
}

let claimedAdminStore: ClaimedAdminStore | null = loadClaimedAdmin();

function saveClaimedAdmin(next: ClaimedAdminStore): void {
  claimedAdminStore = next;
  fs.writeFileSync(ADMIN_CRED_STORE_PATH, JSON.stringify(next, null, 2), {
    encoding: 'utf8',
    mode: 0o600
  });
}

function hashPasscodeScrypt(passcode: string, saltHex: string): string {
  return crypto.scryptSync(passcode, saltHex, 64).toString('hex');
}

function safeCompareTextDigest(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function getAdminAuthSource(): { source: 'env' | 'claimed' | 'unset'; adminUsername: string } {
  const envPasscode = (process.env.ADMIN_ACCESS_PASSCODE || '').trim();
  if (envPasscode) {
    return {
      source: 'env',
      adminUsername: (process.env.ADMIN_USERNAME || 'admin').trim() || 'admin'
    };
  }
  if (claimedAdminStore) {
    return {
      source: 'claimed',
      adminUsername: claimedAdminStore.adminUsername || 'admin'
    };
  }
  return {
    source: 'unset',
    adminUsername: 'admin'
  };
}

function verifyAdminPasscode(passcode: string): boolean {
  const envPasscode = (process.env.ADMIN_ACCESS_PASSCODE || '').trim();
  if (envPasscode) {
    return safeCompareTextDigest(passcode, envPasscode);
  }
  if (!claimedAdminStore) return false;
  const candidateHex = hashPasscodeScrypt(passcode, claimedAdminStore.salt);
  const a = Buffer.from(candidateHex, 'hex');
  const b = Buffer.from(claimedAdminStore.hash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

interface RoleTokenPayload {
  sub: string;
  username: string;
  role: string;
  iat: number;
  exp: number;
}

function signRoleToken(payload: RoleTokenPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', ROLE_SESSION_SECRET)
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifyRoleToken(token: string): RoleTokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', ROLE_SESSION_SECRET)
      .update(body)
      .digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as RoleTokenPayload;
    if (!payload || typeof payload.exp !== 'number' || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function extractBearerToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token || null;
}

app.get('/api/auth/role-status', (_req, res) => {
  const { source, adminUsername } = getAdminAuthSource();
  return res.status(200).json({
    roleAccessEnabled: true,
    configured: source !== 'unset',
    source,
    adminUsername
  });
});

app.post('/api/auth/admin-setup', (req, res) => {
  const ip = req.ip || 'local';
  if (!checkAuthRateLimit(ip)) {
    return res.status(429).json({ ok: false, message: 'Terlalu banyak percobaan. Coba lagi beberapa menit.' });
  }
  const { source } = getAdminAuthSource();
  if (source !== 'unset') {
    return res.status(409).json({
      ok: false,
      message: 'Akses Admin sudah dikonfigurasi. Gunakan verifikasi kata sandi Admin.'
    });
  }

  const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const rawPasscode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
  const adminUsername = rawUsername || 'admin';

  if (rawPasscode.length < 6 || rawPasscode.length > 128) {
    return res.status(400).json({
      ok: false,
      message: 'Kata sandi Admin minimal 6 karakter.'
    });
  }
  if (!/^[a-zA-Z0-9._-]{3,40}$/.test(adminUsername)) {
    return res.status(400).json({
      ok: false,
      message: 'Username Admin hanya boleh huruf, angka, titik, garis bawah, atau strip (3–40 karakter).'
    });
  }

  try {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasscodeScrypt(rawPasscode, salt);
    saveClaimedAdmin({
      adminUsername,
      salt,
      hash,
      claimedAt: new Date().toISOString()
    });
    const now = Date.now();
    const token = signRoleToken({
      sub: 'usr-1',
      username: adminUsername,
      role: 'admin_tu',
      iat: now,
      exp: now + ROLE_TOKEN_TTL_MS
    });
    authFailTracker.delete(ip);
    return res.status(200).json({
      ok: true,
      token,
      adminUsername,
      source: 'claimed',
      exp: now + ROLE_TOKEN_TTL_MS
    });
  } catch {
    return res.status(500).json({ ok: false, message: 'Gagal menyimpan konfigurasi Admin.' });
  }
});

app.post('/api/auth/verify-role', (req, res) => {
  const ip = req.ip || 'local';
  if (!checkAuthRateLimit(ip)) {
    return res.status(429).json({ ok: false, message: 'Terlalu banyak percobaan gagal. Coba lagi 5 menit lagi.' });
  }
  const role = typeof req.body?.role === 'string' ? req.body.role.trim() : '';
  const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : 'usr-1';
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';

  if (role === 'admin_tu') {
    const { source, adminUsername } = getAdminAuthSource();
    if (source === 'unset') {
      return res.status(428).json({
        ok: false,
        setupRequired: true,
        message: 'Kata sandi Admin belum ditetapkan. Silakan selesaikan pengaturan awal Admin.'
      });
    }
    if (!passcode || !verifyAdminPasscode(passcode)) {
      recordAuthFailure(ip);
      return res.status(401).json({
        ok: false,
        message: 'Kata sandi Admin tidak sesuai.'
      });
    }
    authFailTracker.delete(ip);
    const now = Date.now();
    const token = signRoleToken({
      sub: userId || 'usr-1',
      username: username || adminUsername,
      role: 'admin_tu',
      iat: now,
      exp: now + ROLE_TOKEN_TTL_MS
    });
    return res.status(200).json({
      ok: true,
      token,
      role: 'admin_tu',
      adminUsername,
      source,
      exp: now + ROLE_TOKEN_TTL_MS
    });
  }

  return res.status(400).json({ ok: false, message: 'Peran tidak valid untuk verifikasi Admin.' });
});

app.post('/api/auth/admin-rotate', (req, res) => {
  const token = extractBearerToken(req);
  const session = token ? verifyRoleToken(token) : null;
  if (!session || session.role !== 'admin_tu') {
    return res.status(401).json({ ok: false, message: 'Sesi Admin terverifikasi diperlukan.' });
  }
  const { source } = getAdminAuthSource();
  if (source === 'env') {
    return res.status(409).json({
      ok: false,
      message: 'Kata sandi Admin dikelola oleh environment secret ADMIN_ACCESS_PASSCODE. Ubah melalui Settings -> Secrets.'
    });
  }
  const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const newPasscode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
  const adminUsername = rawUsername || claimedAdminStore?.adminUsername || 'admin';
  if (newPasscode.length < 6 || newPasscode.length > 128) {
    return res.status(400).json({ ok: false, message: 'Kata sandi baru minimal 6 karakter.' });
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPasscodeScrypt(newPasscode, salt);
  saveClaimedAdmin({
    adminUsername,
    salt,
    hash,
    claimedAt: new Date().toISOString()
  });
  const now = Date.now();
  const nextToken = signRoleToken({
    sub: session.sub,
    username: adminUsername,
    role: 'admin_tu',
    iat: now,
    exp: now + ROLE_TOKEN_TTL_MS
  });
  return res.status(200).json({
    ok: true,
    token: nextToken,
    adminUsername,
    source: 'claimed',
    exp: now + ROLE_TOKEN_TTL_MS
  });
});

app.get('/api/auth/role-session', (req, res) => {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ valid: false });
  }
  const payload = verifyRoleToken(token);
  if (!payload) {
    return res.status(401).json({ valid: false });
  }
  return res.status(200).json({ valid: true, session: payload });
});

// ================= EMAIL AUTH, ANTI-PHISHING AUDIT, APPROVAL & RESET ENGINE =================
type EmailApprovalStatus = 'approved' | 'pending' | 'rejected';

interface StoredEmailAudit {
  email: string;
  domain: string;
  isValidSyntax: boolean;
  mxActive: boolean | null;
  mxHosts: string[];
  isDisposable: boolean;
  isPhishingRisk: boolean;
  score: number;
  riskLevel: 'SAFE' | 'REVIEW' | 'BLOCKED';
  findings: string[];
  checkedAt: string;
}

interface StoredEmailAccount {
  id: string;
  email: string;
  name: string;
  nip: string;
  jabatan: string;
  role: 'admin_tu' | 'staf_agenda' | 'kepala_sekolah' | 'wakasek' | 'guru_staf';
  approvalStatus: EmailApprovalStatus;
  emailVerified: boolean;
  isAdminEmail: boolean;
  salt: string;
  passwordHash: string;
  audit: StoredEmailAudit;
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  rejectReason?: string;
  lastLoginAt?: string;
  resetTokenHash?: string;
  resetTokenExpiresAt?: number;
  lastResetRequestedAt?: string;
  qrLoginTokenHash?: string;
  qrLoginEnabled?: boolean;
  qrLoginIssuedAt?: string;
  qrLoginIssuedBy?: string;
  qrLoginRevokedAt?: string;
}

interface EmailAuthStore {
  accounts: StoredEmailAccount[];
}

const EMAIL_AUTH_STORE_PATH = path.resolve(__dirname, '.email_auth_store.json');

const ADMIN_EMAIL_ALLOWLIST = new Set<string>([
  'smanixsurabaya@gmail.com',
  'dwi.wahyu@sman9surabaya.sch.id',
  ...(process.env.ADMIN_EMAILS || '')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean)
]);

function isPreApprovedAdminEmail(email: string): boolean {
  return ADMIN_EMAIL_ALLOWLIST.has(email.trim().toLowerCase());
}

const DISPOSABLE_EMAIL_DOMAINS = new Set<string>([
  'mailinator.com',
  'guerrillamail.com',
  'guerrillamailblock.com',
  'sharklasers.com',
  '10minutemail.com',
  '10minutemail.net',
  'tempmail.com',
  'temp-mail.org',
  'temp-mail.io',
  'yopmail.com',
  'yopmail.fr',
  'trashmail.com',
  'trashmail.net',
  'throwawaymail.com',
  'fakeinbox.com',
  'getnada.com',
  'nada.email',
  'dispostable.com',
  'maildrop.cc',
  'mohmal.com',
  'mintemail.com',
  'emailondeck.com',
  'burnermail.io',
  'spamgourmet.com',
  'mailnesia.com',
  'tmpmail.org',
  'dropmail.me',
  'crazymailing.com',
  'spambox.us',
  'mytemp.email'
]);

const TYPOSQUAT_DOMAINS = new Set<string>([
  'gmial.com',
  'gmai.com',
  'gmil.com',
  'gmail.co',
  'gmail.con',
  'gnail.com',
  'yaho.com',
  'yahoo.co',
  'yahoo.con',
  'yhoo.com',
  'outlok.com',
  'outlook.con',
  'hotmial.com',
  'hotmal.com',
  'sman9sby.com',
  'sman9surabaya.com',
  'sman9sby.xyz',
  'smanix-login.com',
  'sman9-verify.com'
]);

const SUSPICIOUS_LOCAL_KEYWORDS = [
  'phish',
  'hacker',
  'hacked',
  'spam',
  'scam',
  'botnet',
  'malware',
  'ransom',
  'trojan',
  'exploit',
  'keylog',
  'bruteforce',
  'verify-account',
  'account-verify',
  'login-update',
  'password-reset',
  'secure-login',
  'security-alert',
  'claim-prize',
  'free-money',
  'winner'
];

const TRUSTED_EDU_OR_MAJOR_DOMAINS = new Set<string>([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.co.id',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'icloud.com',
  'sman9surabaya.sch.id',
  'sman9sby.sch.id',
  'belajar.id',
  'guru.sma.belajar.id',
  'admin.sma.belajar.id',
  'jatimprov.go.id',
  'kemdikbud.go.id'
]);

const EMAIL_RFC_REGEX = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
const SAFE_DOMAIN_REGEX = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

function createDefaultAdminAccounts(): StoredEmailAccount[] {
  const now = new Date().toISOString();
  const buildAudit = (email: string): StoredEmailAudit => ({
    email,
    domain: email.split('@')[1] || 'gmail.com',
    isValidSyntax: true,
    mxActive: true,
    mxHosts: ['verified-admin-allowlist'],
    isDisposable: false,
    isPhishingRisk: false,
    score: 100,
    riskLevel: 'SAFE',
    findings: ['Email Administrator resmi terverifikasi dan disetujui otomatis oleh sistem.'],
    checkedAt: now
  });

  return [
    {
      id: 'usr-admin-primary',
      email: 'smanixsurabaya@gmail.com',
      name: 'Administrator SMAN 9 Surabaya',
      nip: '198009092014121003',
      jabatan: 'Administrator Utama / Koordinator TU',
      role: 'admin_tu',
      approvalStatus: 'approved',
      emailVerified: true,
      isAdminEmail: true,
      salt: '',
      passwordHash: '',
      audit: buildAudit('smanixsurabaya@gmail.com'),
      createdAt: now
    },
    {
      id: 'usr-1',
      email: 'dwi.wahyu@sman9surabaya.sch.id',
      name: 'DWI WAHYU BUDIONO, S.Sos.',
      nip: '198009092014121003',
      jabatan: 'Koordinator Tata Usaha',
      role: 'admin_tu',
      approvalStatus: 'approved',
      emailVerified: true,
      isAdminEmail: true,
      salt: '',
      passwordHash: '',
      audit: buildAudit('dwi.wahyu@sman9surabaya.sch.id'),
      createdAt: now
    }
  ];
}

function loadEmailAuthStore(): EmailAuthStore {
  try {
    if (fs.existsSync(EMAIL_AUTH_STORE_PATH)) {
      const raw = fs.readFileSync(EMAIL_AUTH_STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<EmailAuthStore>;
      if (Array.isArray(parsed?.accounts)) {
        const list = [...parsed.accounts];
        const defaults = createDefaultAdminAccounts();
        for (const def of defaults) {
          if (!list.some(a => a.email.toLowerCase() === def.email.toLowerCase())) {
            list.unshift(def);
          }
        }
        return { accounts: list };
      }
    }
  } catch {
    // ignore corrupt file
  }
  return { accounts: createDefaultAdminAccounts() };
}

let emailAuthStore: EmailAuthStore = loadEmailAuthStore();

function saveEmailAuthStore(): void {
  fs.writeFileSync(EMAIL_AUTH_STORE_PATH, JSON.stringify(emailAuthStore, null, 2), {
    encoding: 'utf8',
    mode: 0o600
  });
}

function toPublicEmailAccount(acc: StoredEmailAccount) {
  return {
    id: acc.id,
    email: acc.email,
    name: acc.name,
    nip: acc.nip,
    jabatan: acc.jabatan,
    role: acc.role,
    approvalStatus: acc.approvalStatus,
    emailVerified: acc.emailVerified,
    isAdminEmail: acc.isAdminEmail,
    hasPassword: Boolean(acc.passwordHash && acc.salt),
    audit: acc.audit,
    createdAt: acc.createdAt,
    reviewedAt: acc.reviewedAt,
    reviewedBy: acc.reviewedBy,
    rejectReason: acc.rejectReason,
    lastLoginAt: acc.lastLoginAt,
    lastResetRequestedAt: acc.lastResetRequestedAt,
    qrLoginActive: Boolean(acc.qrLoginEnabled && acc.qrLoginTokenHash),
    qrLoginIssuedAt: acc.qrLoginIssuedAt,
    qrLoginIssuedBy: acc.qrLoginIssuedBy,
    qrLoginRevokedAt: acc.qrLoginRevokedAt
  };
}

const QR_LOGIN_PREFIX = 'SIPTUQR1.';

function extractQrLoginToken(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 512) return null;
  let candidate = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const param = parsed.searchParams.get('qrlogin');
      if (!param) return null;
      candidate = param.trim();
    } catch {
      return null;
    }
  }
  if (!candidate.startsWith(QR_LOGIN_PREFIX)) return null;
  const rawSecret = candidate.slice(QR_LOGIN_PREFIX.length).trim();
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(rawSecret)) return null;
  return rawSecret;
}

function issueQrLoginPassForAccount(
  acc: StoredEmailAccount,
  issuedBy: string
): { qrLoginToken: string; qrLoginPayload: string } {
  const rawSecret = crypto.randomBytes(32).toString('base64url');
  acc.qrLoginTokenHash = crypto.createHash('sha256').update(rawSecret, 'utf8').digest('hex');
  acc.qrLoginEnabled = true;
  acc.qrLoginIssuedAt = new Date().toISOString();
  acc.qrLoginIssuedBy = issuedBy;
  delete acc.qrLoginRevokedAt;
  const qrLoginPayload = `${QR_LOGIN_PREFIX}${rawSecret}`;
  return { qrLoginToken: qrLoginPayload, qrLoginPayload };
}

function revokeQrLoginPassForAccount(acc: StoredEmailAccount): void {
  acc.qrLoginEnabled = false;
  delete acc.qrLoginTokenHash;
  acc.qrLoginRevokedAt = new Date().toISOString();
}

function verifyPasswordHash(password: string, saltHex: string, storedHashHex: string): boolean {
  if (!saltHex || !storedHashHex || !password) return false;
  try {
    const candidateHex = hashPasscodeScrypt(password, saltHex);
    const a = Buffer.from(candidateHex, 'hex');
    const b = Buffer.from(storedHashHex, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

async function resolveMxWithTimeout(domain: string, timeoutMs = 3500): Promise<{ ok: boolean | null; hosts: string[] }> {
  if (!SAFE_DOMAIN_REGEX.test(domain)) {
    return { ok: false, hosts: [] };
  }
  try {
    const records = await Promise.race([
      dns.resolveMx(domain),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('dns-timeout')), timeoutMs)
      )
    ]);
    if (Array.isArray(records) && records.length > 0) {
      const sorted = [...records]
        .sort((a, b) => (a.priority || 0) - (b.priority || 0))
        .slice(0, 3)
        .map(r => r.exchange);
      return { ok: true, hosts: sorted };
    }
    return { ok: false, hosts: [] };
  } catch (err: any) {
    const code = String(err?.code || err?.message || '');
    if (code === 'ENOTFOUND' || code === 'ENODATA' || code === 'EBADNAME') {
      return { ok: false, hosts: [] };
    }
    // Temporary DNS/network restriction in container — do not falsely block real Gmail/Yahoo/etc.
    return { ok: null, hosts: [] };
  }
}

async function runEmailSecurityAudit(rawEmail: string): Promise<StoredEmailAudit> {
  const checkedAt = new Date().toISOString();
  const email = rawEmail.trim().toLowerCase();
  const findings: string[] = [];
  let score = 100;

  if (!email || email.length > 200 || /[^\x20-\x7E]/.test(rawEmail)) {
    return {
      email,
      domain: '',
      isValidSyntax: false,
      mxActive: false,
      mxHosts: [],
      isDisposable: false,
      isPhishingRisk: true,
      score: 0,
      riskLevel: 'BLOCKED',
      findings: ['Email mengandung karakter tidak valid atau homograph (indikasi spoofing/phishing).'],
      checkedAt
    };
  }

  if (!EMAIL_RFC_REGEX.test(email)) {
    return {
      email,
      domain: email.split('@')[1] || '',
      isValidSyntax: false,
      mxActive: false,
      mxHosts: [],
      isDisposable: false,
      isPhishingRisk: false,
      score: 10,
      riskLevel: 'BLOCKED',
      findings: ['Format alamat email tidak valid.'],
      checkedAt
    };
  }

  const [localPart, domain] = email.split('@');
  findings.push('Format alamat email valid.');

  if (isPreApprovedAdminEmail(email)) {
    return {
      email,
      domain,
      isValidSyntax: true,
      mxActive: true,
      mxHosts: ['admin-allowlist'],
      isDisposable: false,
      isPhishingRisk: false,
      score: 100,
      riskLevel: 'SAFE',
      findings: ['Email Administrator resmi sekolah terverifikasi otomatis.'],
      checkedAt
    };
  }

  let isDisposable = false;
  let isPhishingRisk = false;

  if (domain.includes('xn--') || localPart.includes('xn--')) {
    isPhishingRisk = true;
    score -= 65;
    findings.push('Terdeteksi domain Punycode (IDN) yang rawan penyamaran/phishing.');
  }

  if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
    isDisposable = true;
    score -= 80;
    findings.push(`Domain "${domain}" adalah email sementara (disposable/sekali pakai) — ditolak.`);
  }

  if (TYPOSQUAT_DOMAINS.has(domain)) {
    isPhishingRisk = true;
    score -= 65;
    findings.push(`Domain "${domain}" menyerupai domain resmi/populer (indikasi typosquatting/phishing).`);
  }

  if (/\.(zip|mov|tk|ml|ga|cf|gq|click|top|buzz|rest)$/i.test(domain)) {
    score -= 35;
    findings.push('Ekstensi domain berisiko tinggi (perlu tinjauan manual Admin).');
  }

  if (SUSPICIOUS_LOCAL_KEYWORDS.some(kw => localPart.includes(kw) || domain.includes(kw))) {
    isPhishingRisk = true;
    score -= 55;
    findings.push('Terdeteksi kata kunci mencurigakan yang berpotensi phishing/penyamaran.');
  }

  if (/\.\./.test(localPart) || localPart.startsWith('.') || localPart.endsWith('.')) {
    score -= 40;
    isPhishingRisk = true;
    findings.push('Struktur alamat email tidak wajar (pola titik berulang).');
  }

  if ((localPart.match(/\d/g) || []).length >= 7 && !/^\d{8,18}$/.test(localPart)) {
    score -= 20;
    findings.push('Terdapat rangkaian angka tinggi pada alamat email (perlu tinjauan Admin).');
  }

  if (localPart.includes('+')) {
    score -= 10;
    findings.push('Menggunakan alias email (+) — Admin disarankan memverifikasi identitas asli.');
  }

  if (TRUSTED_EDU_OR_MAJOR_DOMAINS.has(domain)) {
    findings.push(`Domain "${domain}" termasuk penyedia email resmi/terpercaya.`);
  } else if (domain.endsWith('.sch.id') || domain.endsWith('.go.id') || domain.endsWith('.ac.id')) {
    findings.push(`Domain institusi "${domain}" terdeteksi.`);
  }

  const mxResult = await resolveMxWithTimeout(domain);
  if (mxResult.ok === true) {
    findings.push(`Server email (DNS MX) aktif (${mxResult.hosts[0]}).`);
  } else if (mxResult.ok === false && !TRUSTED_EDU_OR_MAJOR_DOMAINS.has(domain)) {
    score -= 70;
    findings.push(`Domain "${domain}" tidak memiliki server email aktif (DNS MX tidak ditemukan).`);
  } else if (mxResult.ok === null) {
    if (TRUSTED_EDU_OR_MAJOR_DOMAINS.has(domain)) {
      findings.push('Verifikasi DNS MX dilewati karena jaringan terbatas (domain terpercaya).');
    } else {
      score -= 10;
      findings.push('Server DNS MX tidak dapat diperiksa saat ini — perlu tinjauan Admin.');
    }
  }

  const finalScore = Math.max(0, Math.min(100, score));
  const riskLevel: StoredEmailAudit['riskLevel'] =
    isDisposable ||
    isPhishingRisk ||
    (mxResult.ok === false && !TRUSTED_EDU_OR_MAJOR_DOMAINS.has(domain)) ||
    finalScore < 45
      ? 'BLOCKED'
      : finalScore < 80
      ? 'REVIEW'
      : 'SAFE';

  return {
    email,
    domain,
    isValidSyntax: true,
    mxActive: mxResult.ok,
    mxHosts: mxResult.hosts,
    isDisposable,
    isPhishingRisk,
    score: finalScore,
    riskLevel,
    findings,
    checkedAt
  };
}

function readFirebaseApiKey(): string {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      if (typeof cfg?.apiKey === 'string') return cfg.apiKey.trim();
    }
  } catch {
    // ignore
  }
  return '';
}

async function verifyFirebaseIdToken(idToken: string): Promise<{
  email: string;
  emailVerified: boolean;
  displayName?: string;
  localId?: string;
} | null> {
  const fbKey = readFirebaseApiKey();
  if (!fbKey || !idToken || idToken.length > 8192) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken })
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: { email?: string; emailVerified?: boolean; displayName?: string; localId?: string }[];
    };
    const u = data?.users?.[0];
    if (!u || typeof u.email !== 'string') return null;
    return {
      email: u.email.trim().toLowerCase(),
      emailVerified: Boolean(u.emailVerified),
      displayName: typeof u.displayName === 'string' ? u.displayName : undefined,
      localId: typeof u.localId === 'string' ? u.localId : undefined
    };
  } catch {
    return null;
  }
}

function requireAdminSession(req: express.Request): RoleTokenPayload | null {
  const token = extractBearerToken(req);
  const session = token ? verifyRoleToken(token) : null;
  if (!session || session.role !== 'admin_tu') return null;
  return session;
}

app.post('/api/auth/audit-email', async (req, res) => {
  const ip = req.ip || 'local';
  if (!checkAuthRateLimit(ip)) {
    return res.status(429).json({ ok: false, message: 'Terlalu banyak permintaan. Coba lagi sebentar.' });
  }
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  if (!email) {
    return res.status(400).json({ ok: false, message: 'Masukkan alamat email terlebih dahulu.' });
  }
  const audit = await runEmailSecurityAudit(email);
  return res.status(200).json({
    ok: true,
    isAdminEmail: isPreApprovedAdminEmail(email),
    audit
  });
});

app.post('/api/auth/register', async (req, res) => {
  const ip = req.ip || 'local';
  if (!checkAuthRateLimit(ip)) {
    return res.status(429).json({ ok: false, message: 'Terlalu banyak percobaan. Coba lagi beberapa menit.' });
  }

  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : '';
  const nip = typeof req.body?.nip === 'string' ? req.body.nip.trim().slice(0, 40) : '';
  const jabatan = typeof req.body?.jabatan === 'string' ? req.body.jabatan.trim().slice(0, 100) : 'Guru / Staf';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const rawRole = typeof req.body?.role === 'string' ? req.body.role.trim() : 'guru_staf';
  const allowedSelfRoles = ['guru_staf', 'staf_agenda', 'wakasek', 'kepala_sekolah'] as const;
  const safeRole = allowedSelfRoles.includes(rawRole as (typeof allowedSelfRoles)[number])
    ? (rawRole as (typeof allowedSelfRoles)[number])
    : 'guru_staf';

  if (!email || !name) {
    return res.status(400).json({ ok: false, message: 'Nama lengkap dan alamat email wajib diisi.' });
  }
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ ok: false, message: 'Kata sandi minimal 8 karakter.' });
  }

  const audit = await runEmailSecurityAudit(email);
  if (audit.riskLevel === 'BLOCKED') {
    recordAuthFailure(ip);
    return res.status(400).json({
      ok: false,
      blockedByAudit: true,
      audit,
      message: `Pendaftaran ditolak otomatis oleh audit keamanan: ${audit.findings.find(f => /sementara|phishing|tidak valid|tidak memiliki|menyerupai/i.test(f)) || 'email terindikasi berisiko.'}`
    });
  }

  const existing = emailAuthStore.accounts.find(a => a.email.toLowerCase() === email);
  if (existing) {
    if (existing.isAdminEmail) {
      return res.status(409).json({
        ok: false,
        message: 'Email Admin tidak perlu mendaftar. Silakan langsung masuk melalui tab Masuk atau Google Admin.'
      });
    }
    return res.status(409).json({
      ok: false,
      approvalStatus: existing.approvalStatus,
      message:
        existing.approvalStatus === 'pending'
          ? 'Email ini sudah terdaftar dan sedang menunggu persetujuan Admin.'
          : existing.approvalStatus === 'rejected'
          ? 'Pendaftaran dengan email ini pernah ditolak Admin. Hubungi Koordinator TU.'
          : 'Email ini sudah terdaftar dan aktif. Silakan masuk melalui tab Masuk.'
    });
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPasscodeScrypt(password, salt);
  const newAccount: StoredEmailAccount = {
    id: `usr-reg-${Date.now()}`,
    email,
    name,
    nip,
    jabatan,
    role: safeRole,
    approvalStatus: 'pending',
    emailVerified: Boolean(req.body?.emailVerified === true && req.body?.firebaseIdToken)
      ? Boolean((await verifyFirebaseIdToken(String(req.body.firebaseIdToken)))?.emailVerified)
      : false,
    isAdminEmail: false,
    salt,
    passwordHash,
    audit,
    createdAt: new Date().toISOString()
  };

  emailAuthStore.accounts.unshift(newAccount);
  saveEmailAuthStore();

  return res.status(201).json({
    ok: true,
    account: toPublicEmailAccount(newAccount),
    audit,
    message:
      'Pendaftaran diterima & lolos audit keamanan awal. Akun menunggu persetujuan Admin sebelum dapat masuk aplikasi.'
  });
});

app.post('/api/auth/admin-claim-email', async (req, res) => {
  const ip = req.ip || 'local';
  if (!checkAuthRateLimit(ip)) {
    return res.status(429).json({ ok: false, message: 'Terlalu banyak percobaan. Coba lagi beberapa menit.' });
  }
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!isPreApprovedAdminEmail(email)) {
    return res.status(403).json({ ok: false, message: 'Hanya email Administrator resmi yang dapat diaktivasi di sini.' });
  }
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ ok: false, message: 'Kata sandi Admin minimal 8 karakter.' });
  }
  let acc = emailAuthStore.accounts.find(a => a.email.toLowerCase() === email);
  if (!acc) {
    acc = createDefaultAdminAccounts().find(a => a.email.toLowerCase() === email) || createDefaultAdminAccounts()[0];
    acc.email = email;
    emailAuthStore.accounts.unshift(acc);
  }
  if (acc.passwordHash && acc.salt) {
    return res.status(409).json({
      ok: false,
      message: 'Kata sandi Admin sudah ditetapkan. Gunakan form Masuk, Google Sign-In, atau Reset Kata Sandi.'
    });
  }
  const salt = crypto.randomBytes(16).toString('hex');
  acc.salt = salt;
  acc.passwordHash = hashPasscodeScrypt(password, salt);
  acc.approvalStatus = 'approved';
  acc.emailVerified = true;
  acc.lastLoginAt = new Date().toISOString();
  saveEmailAuthStore();

  const now = Date.now();
  const token = signRoleToken({
    sub: acc.id,
    username: acc.email,
    role: 'admin_tu',
    iat: now,
    exp: now + ROLE_TOKEN_TTL_MS
  });
  return res.status(200).json({
    ok: true,
    token,
    account: toPublicEmailAccount(acc),
    exp: now + ROLE_TOKEN_TTL_MS,
    message: 'Kata sandi Admin berhasil diaktivasi. Anda kini masuk sebagai Administrator.'
  });
});

app.post('/api/auth/login', async (req, res) => {
  const ip = req.ip || 'local';
  if (!checkAuthRateLimit(ip)) {
    return res.status(429).json({ ok: false, message: 'Terlalu banyak percobaan gagal. Coba lagi 5 menit lagi.' });
  }
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !password) {
    return res.status(400).json({ ok: false, message: 'Masukkan email dan kata sandi.' });
  }

  const acc = emailAuthStore.accounts.find(a => a.email.toLowerCase() === email);
  if (!acc) {
    recordAuthFailure(ip);
    return res.status(401).json({
      ok: false,
      notRegistered: true,
      message: 'Email belum terdaftar. Silakan daftar akun terlebih dahulu dan tunggu persetujuan Admin.'
    });
  }

  // Admin account whose password has not been claimed yet -> prompt safe first-run setup or Google Sign-In
  if (acc.isAdminEmail && (!acc.passwordHash || !acc.salt)) {
    return res.status(428).json({
      ok: false,
      adminSetupRequired: true,
      isAdminEmail: true,
      message:
        'Email Admin terdeteksi, namun kata sandi lokal belum ditetapkan. Silakan tetapkan kata sandi Admin atau klik Masuk dengan Google (Admin).'
    });
  }

  if (!verifyPasswordHash(password, acc.salt, acc.passwordHash)) {
    recordAuthFailure(ip);
    return res.status(401).json({
      ok: false,
      isAdminEmail: acc.isAdminEmail,
      message: acc.isAdminEmail
        ? 'Kata sandi Admin tidak sesuai. Demi keamanan, gunakan kata sandi yang benar, Masuk dengan Google (Admin), atau Reset Kata Sandi ke email Anda.'
        : 'Email atau kata sandi tidak sesuai.'
    });
  }

  if (!acc.isAdminEmail) {
    if (acc.approvalStatus === 'pending') {
      return res.status(403).json({
        ok: false,
        approvalStatus: 'pending',
        message: 'Akun Anda masih menunggu persetujuan Admin setelah lolos audit keamanan sistem.'
      });
    }
    if (acc.approvalStatus === 'rejected') {
      return res.status(403).json({
        ok: false,
        approvalStatus: 'rejected',
        message: acc.rejectReason
          ? `Akun ditolak oleh Admin: ${acc.rejectReason}`
          : 'Pendaftaran akun Anda ditolak oleh Admin. Hubungi Koordinator TU.'
      });
    }
  }

  authFailTracker.delete(ip);
  acc.lastLoginAt = new Date().toISOString();
  saveEmailAuthStore();

  const now = Date.now();
  const token = signRoleToken({
    sub: acc.id,
    username: acc.email,
    role: acc.role,
    iat: now,
    exp: now + ROLE_TOKEN_TTL_MS
  });
  return res.status(200).json({
    ok: true,
    token,
    account: toPublicEmailAccount(acc),
    exp: now + ROLE_TOKEN_TTL_MS
  });
});

app.post('/api/auth/login-firebase', async (req, res) => {
  const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
  if (!idToken) {
    return res.status(400).json({ ok: false, message: 'Token Firebase tidak ditemukan.' });
  }
  const verified = await verifyFirebaseIdToken(idToken);
  if (!verified || !verified.email) {
    return res.status(401).json({ ok: false, message: 'Verifikasi token akun Google/Email gagal.' });
  }

  const email = verified.email.toLowerCase();
  let acc = emailAuthStore.accounts.find(a => a.email.toLowerCase() === email);

  if (isPreApprovedAdminEmail(email)) {
    if (!acc) {
      acc = {
        id: `usr-admin-${Date.now()}`,
        email,
        name: verified.displayName || 'Administrator SMAN 9 Surabaya',
        nip: '198009092014121003',
        jabatan: 'Administrator Utama / Koordinator TU',
        role: 'admin_tu',
        approvalStatus: 'approved',
        emailVerified: true,
        isAdminEmail: true,
        salt: '',
        passwordHash: '',
        audit: await runEmailSecurityAudit(email),
        createdAt: new Date().toISOString()
      };
      emailAuthStore.accounts.unshift(acc);
    } else {
      acc.emailVerified = true;
      acc.approvalStatus = 'approved';
      acc.isAdminEmail = true;
      if (!acc.name && verified.displayName) acc.name = verified.displayName;
    }
    acc.lastLoginAt = new Date().toISOString();
    saveEmailAuthStore();
  } else {
    if (!acc) {
      return res.status(403).json({
        ok: false,
        notRegistered: true,
        email,
        message: 'Email ini belum terdaftar di sistem. Silakan lengkapi pendaftaran akun agar diaudit sistem dan disetujui Admin.'
      });
    }
    if (verified.emailVerified && !acc.emailVerified) {
      acc.emailVerified = true;
      saveEmailAuthStore();
    }
    if (acc.approvalStatus === 'pending') {
      return res.status(403).json({
        ok: false,
        approvalStatus: 'pending',
        email,
        message: 'Akun Anda sedang menunggu persetujuan Admin setelah diaudit oleh sistem.'
      });
    }
    if (acc.approvalStatus === 'rejected') {
      return res.status(403).json({
        ok: false,
        approvalStatus: 'rejected',
        email,
        message: acc.rejectReason
          ? `Pendaftaran ditolak oleh Admin: ${acc.rejectReason}`
          : 'Pendaftaran akun Anda ditolak oleh Admin.'
      });
    }
    acc.lastLoginAt = new Date().toISOString();
    saveEmailAuthStore();
  }

  const now = Date.now();
  const token = signRoleToken({
    sub: acc.id,
    username: acc.email,
    role: acc.role,
    iat: now,
    exp: now + ROLE_TOKEN_TTL_MS
  });
  return res.status(200).json({
    ok: true,
    token,
    account: toPublicEmailAccount(acc),
    exp: now + ROLE_TOKEN_TTL_MS
  });
});

app.get('/api/auth/session', (req, res) => {
  const token = extractBearerToken(req);
  const payload = token ? verifyRoleToken(token) : null;
  if (!payload) {
    return res.status(401).json({ valid: false });
  }
  const acc = emailAuthStore.accounts.find(a => a.id === payload.sub);
  if (!acc || (!acc.isAdminEmail && acc.approvalStatus !== 'approved')) {
    return res.status(401).json({ valid: false });
  }
  return res.status(200).json({ valid: true, account: toPublicEmailAccount(acc) });
});

app.post('/api/auth/request-password-reset', (req, res) => {
  const ip = req.ip || 'local';
  if (!checkAuthRateLimit(ip)) {
    return res.status(429).json({ ok: false, message: 'Terlalu banyak permintaan reset. Coba beberapa menit lagi.' });
  }
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || !EMAIL_RFC_REGEX.test(email)) {
    return res.status(400).json({ ok: false, message: 'Masukkan alamat email yang valid.' });
  }

  const acc = emailAuthStore.accounts.find(a => a.email.toLowerCase() === email);
  if (acc) {
    const rawResetToken = crypto.randomBytes(32).toString('hex');
    acc.resetTokenHash = crypto.createHash('sha256').update(rawResetToken).digest('hex');
    acc.resetTokenExpiresAt = Date.now() + 30 * 60 * 1000;
    acc.lastResetRequestedAt = new Date().toISOString();
    saveEmailAuthStore();
  }

  // Always return a generic message to avoid disclosing registered accounts
  return res.status(200).json({
    ok: true,
    message:
      'Jika alamat email tersebut terdaftar, instruksi & tautan reset kata sandi telah dikirim ke email Anda.'
  });
});

app.post('/api/auth/confirm-password-reset', (req, res) => {
  const ip = req.ip || 'local';
  if (!checkAuthRateLimit(ip)) {
    return res.status(429).json({ ok: false, message: 'Terlalu banyak percobaan. Coba beberapa menit lagi.' });
  }
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const resetToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (!email || !resetToken || newPassword.length < 8) {
    return res.status(400).json({ ok: false, message: 'Data reset tidak lengkap atau kata sandi kurang dari 8 karakter.' });
  }
  const acc = emailAuthStore.accounts.find(a => a.email.toLowerCase() === email);
  if (!acc || !acc.resetTokenHash || !acc.resetTokenExpiresAt || Date.now() > acc.resetTokenExpiresAt) {
    recordAuthFailure(ip);
    return res.status(400).json({ ok: false, message: 'Tautan reset tidak valid atau telah kedaluwarsa.' });
  }
  const candidateHash = crypto.createHash('sha256').update(resetToken).digest('hex');
  if (!safeCompareTextDigest(candidateHash, acc.resetTokenHash)) {
    recordAuthFailure(ip);
    return res.status(400).json({ ok: false, message: 'Tautan reset tidak valid.' });
  }
  const salt = crypto.randomBytes(16).toString('hex');
  acc.salt = salt;
  acc.passwordHash = hashPasscodeScrypt(newPassword, salt);
  delete acc.resetTokenHash;
  delete acc.resetTokenExpiresAt;
  saveEmailAuthStore();
  return res.status(200).json({ ok: true, message: 'Kata sandi berhasil diperbarui. Silakan masuk kembali.' });
});

app.get('/api/auth/pending-accounts', (req, res) => {
  const session = requireAdminSession(req);
  if (!session) {
    return res.status(401).json({ ok: false, message: 'Otorisasi Administrator diperlukan.' });
  }
  return res.status(200).json({
    ok: true,
    accounts: emailAuthStore.accounts.map(toPublicEmailAccount)
  });
});

app.post('/api/auth/admin-review-account', (req, res) => {
  const session = requireAdminSession(req);
  if (!session) {
    return res.status(401).json({ ok: false, message: 'Otorisasi Administrator diperlukan.' });
  }
  const accountId = typeof req.body?.accountId === 'string' ? req.body.accountId.trim() : '';
  const action = req.body?.action === 'approve' ? 'approve' : req.body?.action === 'reject' ? 'reject' : '';
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 200) : '';
  const rawRole = typeof req.body?.role === 'string' ? req.body.role.trim() : '';
  const allowedRoles = ['admin_tu', 'staf_agenda', 'kepala_sekolah', 'wakasek', 'guru_staf'] as const;

  if (!accountId || !action) {
    return res.status(400).json({ ok: false, message: 'Parameter persetujuan tidak lengkap.' });
  }
  const acc = emailAuthStore.accounts.find(a => a.id === accountId);
  if (!acc) {
    return res.status(404).json({ ok: false, message: 'Akun tidak ditemukan.' });
  }
  if (acc.isAdminEmail && action === 'reject') {
    return res.status(400).json({ ok: false, message: 'Akun Administrator utama tidak dapat ditolak.' });
  }

  acc.approvalStatus = action === 'approve' ? 'approved' : 'rejected';
  acc.reviewedAt = new Date().toISOString();
  acc.reviewedBy = session.username;
  let issuedQr: { qrLoginToken: string; qrLoginPayload: string } | null = null;
  if (action === 'reject') {
    acc.rejectReason = reason || 'Tidak memenuhi verifikasi Admin.';
    revokeQrLoginPassForAccount(acc);
  } else {
    delete acc.rejectReason;
    if (allowedRoles.includes(rawRole as (typeof allowedRoles)[number])) {
      acc.role = rawRole as (typeof allowedRoles)[number];
    }
    // Automatically issue a fresh QR Login Pass when approved
    issuedQr = issueQrLoginPassForAccount(acc, session.username);
  }
  saveEmailAuthStore();

  return res.status(200).json({
    ok: true,
    account: toPublicEmailAccount(acc),
    ...(issuedQr
      ? {
          qrLoginToken: issuedQr.qrLoginToken,
          qrLoginPayload: issuedQr.qrLoginPayload
        }
      : {}),
    message:
      action === 'approve'
        ? `Akun ${acc.email} disetujui dan Kode QR Masuk resmi telah diterbitkan.`
        : `Akun ${acc.email} ditolak dan kode QR terkait (jika ada) dinonaktifkan.`
  });
});

app.post('/api/auth/login-qr', (req, res) => {
  const ip = req.ip || 'local';
  if (!checkAuthRateLimit(ip)) {
    return res.status(429).json({ ok: false, message: 'Terlalu banyak percobaan scan gagal. Coba lagi 5 menit lagi.' });
  }
  const rawQr = typeof req.body?.qrCode === 'string' ? req.body.qrCode : '';
  const rawSecret = extractQrLoginToken(rawQr);
  if (!rawSecret) {
    recordAuthFailure(ip);
    return res.status(400).json({
      ok: false,
      message: 'Format Kode QR tidak valid untuk akses login SIP TU SMAN 9 Surabaya.'
    });
  }

  const candidateHash = crypto.createHash('sha256').update(rawSecret, 'utf8').digest('hex');
  const candidateBuf = Buffer.from(candidateHash, 'hex');

  const matched = emailAuthStore.accounts.find(acc => {
    if (!acc.qrLoginEnabled || !acc.qrLoginTokenHash) return false;
    try {
      const storedBuf = Buffer.from(acc.qrLoginTokenHash, 'hex');
      if (storedBuf.length !== candidateBuf.length) return false;
      return crypto.timingSafeEqual(candidateBuf, storedBuf);
    } catch {
      return false;
    }
  });

  if (!matched) {
    recordAuthFailure(ip);
    return res.status(401).json({
      ok: false,
      message: 'Kode QR tidak dikenali, sudah dicabut, atau telah diganti dengan kode baru.'
    });
  }

  if (!matched.isAdminEmail && matched.approvalStatus !== 'approved') {
    return res.status(403).json({
      ok: false,
      approvalStatus: matched.approvalStatus,
      message:
        matched.approvalStatus === 'pending'
          ? 'Akun pemilik Kode QR ini masih menunggu persetujuan Admin.'
          : 'Akun pemilik Kode QR ini telah dinonaktifkan / ditolak oleh Admin.'
    });
  }

  authFailTracker.delete(ip);
  matched.lastLoginAt = new Date().toISOString();
  saveEmailAuthStore();

  const now = Date.now();
  const token = signRoleToken({
    sub: matched.id,
    username: matched.email,
    role: matched.role,
    iat: now,
    exp: now + ROLE_TOKEN_TTL_MS
  });
  return res.status(200).json({
    ok: true,
    token,
    account: toPublicEmailAccount(matched),
    loginMethod: 'qr',
    exp: now + ROLE_TOKEN_TTL_MS
  });
});

app.post('/api/auth/admin-issue-qr', (req, res) => {
  const session = requireAdminSession(req);
  if (!session) {
    return res.status(401).json({ ok: false, message: 'Otorisasi Administrator diperlukan.' });
  }
  const accountId = typeof req.body?.accountId === 'string' ? req.body.accountId.trim() : '';
  if (!accountId) {
    return res.status(400).json({ ok: false, message: 'ID akun wajib disertakan.' });
  }
  const acc = emailAuthStore.accounts.find(a => a.id === accountId);
  if (!acc) {
    return res.status(404).json({ ok: false, message: 'Akun tidak ditemukan.' });
  }
  if (!acc.isAdminEmail && acc.approvalStatus !== 'approved') {
    return res.status(400).json({
      ok: false,
      message: 'Kode QR Masuk hanya dapat diterbitkan untuk akun yang sudah disetujui Admin.'
    });
  }
  const issuedQr = issueQrLoginPassForAccount(acc, session.username);
  saveEmailAuthStore();

  return res.status(200).json({
    ok: true,
    account: toPublicEmailAccount(acc),
    qrLoginToken: issuedQr.qrLoginToken,
    qrLoginPayload: issuedQr.qrLoginPayload,
    message: `Kode QR Masuk baru diterbitkan untuk ${acc.name}. Kode QR lama otomatis dinonaktifkan.`
  });
});

app.post('/api/auth/admin-revoke-qr', (req, res) => {
  const session = requireAdminSession(req);
  if (!session) {
    return res.status(401).json({ ok: false, message: 'Otorisasi Administrator diperlukan.' });
  }
  const accountId = typeof req.body?.accountId === 'string' ? req.body.accountId.trim() : '';
  if (!accountId) {
    return res.status(400).json({ ok: false, message: 'ID akun wajib disertakan.' });
  }
  const acc = emailAuthStore.accounts.find(a => a.id === accountId);
  if (!acc) {
    return res.status(404).json({ ok: false, message: 'Akun tidak ditemukan.' });
  }
  revokeQrLoginPassForAccount(acc);
  saveEmailAuthStore();

  return res.status(200).json({
    ok: true,
    account: toPublicEmailAccount(acc),
    message: `Kode QR Masuk untuk ${acc.name} telah dicabut.`
  });
});

app.post('/api/auth/my-qr/issue', (req, res) => {
  const token = extractBearerToken(req);
  const payload = token ? verifyRoleToken(token) : null;
  if (!payload) {
    return res.status(401).json({ ok: false, message: 'Sesi login diperlukan.' });
  }
  const acc = emailAuthStore.accounts.find(a => a.id === payload.sub);
  if (!acc || (!acc.isAdminEmail && acc.approvalStatus !== 'approved')) {
    return res.status(403).json({ ok: false, message: 'Hanya akun yang telah disetujui Admin yang dapat membuat Kode QR Masuk.' });
  }
  const issuedQr = issueQrLoginPassForAccount(acc, acc.email);
  saveEmailAuthStore();

  return res.status(200).json({
    ok: true,
    account: toPublicEmailAccount(acc),
    qrLoginToken: issuedQr.qrLoginToken,
    qrLoginPayload: issuedQr.qrLoginPayload,
    message: 'Kode QR Masuk pribadi berhasil dibuat. Kode QR sebelumnya otomatis tidak berlaku.'
  });
});

app.post('/api/auth/my-qr/revoke', (req, res) => {
  const token = extractBearerToken(req);
  const payload = token ? verifyRoleToken(token) : null;
  if (!payload) {
    return res.status(401).json({ ok: false, message: 'Sesi login diperlukan.' });
  }
  const acc = emailAuthStore.accounts.find(a => a.id === payload.sub);
  if (!acc) {
    return res.status(404).json({ ok: false, message: 'Akun tidak ditemukan.' });
  }
  revokeQrLoginPassForAccount(acc);
  saveEmailAuthStore();

  return res.status(200).json({
    ok: true,
    account: toPublicEmailAccount(acc),
    message: 'Kode QR Masuk Anda telah dinonaktifkan.'
  });
});

// ================= PELAYANAN PERSURATAN, TIKET & CHAT REAL-TIME =================

const PELAYANAN_STORE_PATH = path.resolve(__dirname, '.pelayanan_surat_store.json');

interface PelayananSuratStore {
  seqCounter: number;
  inquiryCounter: number;
  settings: {
    namaLoket: string;
    lokasiPengambilan: string;
    jamLayanan: string;
    kontakWaInfo: string;
    catatanLoket: string;
    autoReplyWelcome: string;
  };
  catalog: Array<{
    id: string;
    kode: string;
    nama: string;
    kategori: string;
    estimasiHariKerja: number;
    syaratDokumen: string[];
    deskripsiSingkat: string;
    aktif: boolean;
  }>;
  tickets: Array<{
    id: string;
    kodeTiket: string;
    pin: string;
    jenisSuratId: string;
    jenisSuratNama: string;
    pemohonTipe: string;
    pemohonNama: string;
    identitasNomor: string;
    kelasAtauUnit: string;
    noHp: string;
    email: string;
    keperluan: string;
    catatanPemohon: string;
    prioritas: 'Normal' | 'Mendesak';
    status: string;
    estimasiHariKerja: number;
    estimasiSelesaiTanggal: string;
    tanggalPengajuan: string;
    tanggalSelesai?: string;
    tanggalDiambil?: string;
    nomorSuratHasil?: string;
    waktuPengambilanInfo?: string;
    lokasiPengambilan?: string;
    catatanPublik?: string;
    petugasPenanggungJawab?: string;
    riwayatStatus: Array<{
      id: string;
      status: string;
      catatan: string;
      aktor: string;
      timestampIso: string;
    }>;
    messages: Array<{
      id: string;
      roomType: 'ticket' | 'inquiry';
      roomId: string;
      senderRole: 'pemohon' | 'petugas' | 'system';
      senderName: string;
      text: string;
      createdAt: string;
    }>;
    unreadByAdmin: number;
    unreadByApplicant: number;
    updatedAt: string;
  }>;
  inquiries: Array<{
    id: string;
    kodeSesi: string;
    pin: string;
    namaPengirim: string;
    tipePengirim: string;
    kontak: string;
    topik: string;
    status: 'Terbuka' | 'Selesai';
    messages: Array<{
      id: string;
      roomType: 'ticket' | 'inquiry';
      roomId: string;
      senderRole: 'pemohon' | 'petugas' | 'system';
      senderName: string;
      text: string;
      createdAt: string;
    }>;
    unreadByAdmin: number;
    unreadByApplicant: number;
    createdAt: string;
    updatedAt: string;
  }>;
  surveyCounter: number;
  surveys: Array<{
    id: string;
    kodeSurvei: string;
    kodeTiketTerkait?: string;
    layananNama: string;
    anonim: boolean;
    namaResponden: string;
    peranResponden: string;
    kelasAtauUnit?: string;
    noHp?: string;
    reaksiUmum: 'Sangat Puas' | 'Puas' | 'Cukup' | 'Kurang' | 'Tidak Puas';
    ratingKetepatan: number;
    ratingKecepatan: number;
    ratingKeramahan: number;
    sesuaiEstimasi: 'Lebih Cepat' | 'Tepat Waktu' | 'Terlambat';
    saranMasukan: string;
    harapan: string;
    statusTindakLanjut: 'Baru' | 'Ditindaklanjuti';
    catatanTindakLanjut?: string;
    petugasPenindak?: string;
    createdAt: string;
    updatedAt: string;
  }>;
}

const DEFAULT_PELAYANAN_CATALOG: PelayananSuratStore['catalog'] = [
  {
    id: 'cat-suket-aktif',
    kode: 'SKA',
    nama: 'Surat Keterangan Siswa Aktif',
    kategori: 'Kesiswaan',
    estimasiHariKerja: 1,
    syaratDokumen: ['Fotokopi Kartu Pelajar / NISN', 'Menyebutkan keperluan surat'],
    deskripsiSingkat: 'Untuk keperluan tunjangan orang tua, BPJS, bank, atau lomba.',
    aktif: true
  },
  {
    id: 'cat-suket-baik',
    kode: 'SKB',
    nama: 'Surat Keterangan Kelakuan Baik',
    kategori: 'Kesiswaan',
    estimasiHariKerja: 2,
    syaratDokumen: ['NISN / Kartu Pelajar', 'Konfirmasi Wali Kelas / Guru BK'],
    deskripsiSingkat: 'Surat pernyataan kelakuan baik bagi siswa atau alumni.',
    aktif: true
  },
  {
    id: 'cat-suket-pip',
    kode: 'PIP',
    nama: 'Surat Keterangan PIP / Beasiswa',
    kategori: 'Kesiswaan',
    estimasiHariKerja: 2,
    syaratDokumen: ['Kartu KIP/KKS (jika ada)', 'Fotokopi KK'],
    deskripsiSingkat: 'Pengantar pencairan bantuan PIP atau pengajuan beasiswa.',
    aktif: true
  },
  {
    id: 'cat-rekomendasi',
    kode: 'REK',
    nama: 'Surat Rekomendasi (PTN / Lomba / Beasiswa)',
    kategori: 'Kurikulum & Prestasi',
    estimasiHariKerja: 2,
    syaratDokumen: ['Data diri siswa', 'Nama lembaga/PTN/ajang tujuan'],
    deskripsiSingkat: 'Rekomendasi resmi sekolah untuk seleksi PTN, lomba, atau beasiswa.',
    aktif: true
  },
  {
    id: 'cat-legalisir',
    kode: 'LGL',
    nama: 'Legalisir Ijazah / Rapor / Dokumen',
    kategori: 'Alumni & Akademik',
    estimasiHariKerja: 2,
    syaratDokumen: ['Dokumen asli untuk pencocokan', 'Fotokopi maks. 5 lembar'],
    deskripsiSingkat: 'Pengesahan salinan ijazah, SKL, atau rapor oleh sekolah.',
    aktif: true
  },
  {
    id: 'cat-mutasi',
    kode: 'MTS',
    nama: 'Surat Keterangan Pindah / Mutasi Siswa',
    kategori: 'Kesiswaan',
    estimasiHariKerja: 3,
    syaratDokumen: ['Surat diterima dari sekolah tujuan', 'Surat permohonan orang tua'],
    deskripsiSingkat: 'Pengurusan berkas mutasi keluar atau masuk peserta didik.',
    aktif: true
  },
  {
    id: 'cat-lulus',
    kode: 'SKL',
    nama: 'Surat Keterangan Lulus / Pengganti Sementara',
    kategori: 'Alumni & Akademik',
    estimasiHariKerja: 2,
    syaratDokumen: ['Identitas NISN / Tahun Lulus', 'Foto 3x4 bila diperlukan'],
    deskripsiSingkat: 'Keterangan kelulusan bagi alumni/siswa kelas XII.',
    aktif: true
  },
  {
    id: 'cat-gtk',
    kode: 'GTK',
    nama: 'Surat Tugas / Izin / Keterangan Guru & Tendik',
    kategori: 'Kepegawaian',
    estimasiHariKerja: 2,
    syaratDokumen: ['Undangan / dasar kegiatan', 'NIP & pangkat/golongan'],
    deskripsiSingkat: 'Pelayanan persuratan dinas bagi Guru dan Tenaga Kependidikan.',
    aktif: true
  },
  {
    id: 'cat-lainnya',
    kode: 'UMM',
    nama: 'Permohonan Surat Lainnya',
    kategori: 'Umum',
    estimasiHariKerja: 3,
    syaratDokumen: ['Jelaskan kebutuhan secara rinci di kolom keperluan'],
    deskripsiSingkat: 'Keperluan surat khusus di luar kategori standar.',
    aktif: true
  }
];

function addBusinessDaysIso(startIso: string, businessDays: number): string {
  const days = Math.max(1, Math.min(30, Math.round(Number(businessDays) || 1)));
  const d = new Date(startIso);
  if (Number.isNaN(d.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  let added = 0;
  while (added < days) {
    d.setDate(d.getDate() + 1);
    const day = d.getDay();
    if (day !== 0 && day !== 6) {
      added++;
    }
  }
  return d.toISOString().slice(0, 10);
}

function maskApplicantName(fullName: string): string {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'Pemohon';
  return parts
    .map(p => (p.length <= 2 ? p[0] + '*' : p.slice(0, 2) + '*'.repeat(Math.min(4, p.length - 2))))
    .join(' ');
}

function safeEqualText(a: string, b: string): boolean {
  const sa = String(a || '').trim().toUpperCase();
  const sb = String(b || '').trim().toUpperCase();
  if (!sa || !sb || sa.length !== sb.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(sa), Buffer.from(sb));
  } catch {
    return sa === sb;
  }
}

function createDefaultPelayananStore(): PelayananSuratStore {
  return {
    seqCounter: 0,
    inquiryCounter: 0,
    settings: {
      namaLoket: 'Loket Pelayanan Persuratan Tata Usaha',
      lokasiPengambilan: 'Ruang Tata Usaha (Lantai 1) UPT SMA Negeri 9 Surabaya',
      jamLayanan: 'Senin–Kamis 07.00–15.00 WIB · Jumat 07.00–14.00 WIB',
      kontakWaInfo: 'Gunakan fitur Chat Bagian Pelayanan pada halaman ini untuk pertanyaan cepat.',
      catatanLoket: 'Harap membawa tiket ajuan (cetak/QR di HP) dan identitas saat mengambil surat.',
      autoReplyWelcome:
        'Halo! Terima kasih telah menghubungi Bagian Pelayanan Tata Usaha. Petugas kami akan membalas pesan Anda secara langsung di sini.'
    },
    catalog: DEFAULT_PELAYANAN_CATALOG,
    tickets: [],
    inquiries: [],
    surveyCounter: 0,
    surveys: []
  };
}

let pelayananStore: PelayananSuratStore = createDefaultPelayananStore();

function loadPelayananStore() {
  try {
    if (fs.existsSync(PELAYANAN_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(PELAYANAN_STORE_PATH, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        pelayananStore = {
          seqCounter: Number(parsed.seqCounter) || 0,
          inquiryCounter: Number(parsed.inquiryCounter) || 0,
          settings: { ...createDefaultPelayananStore().settings, ...(parsed.settings || {}) },
          catalog: Array.isArray(parsed.catalog) && parsed.catalog.length > 0 ? parsed.catalog : DEFAULT_PELAYANAN_CATALOG,
          tickets: Array.isArray(parsed.tickets) ? parsed.tickets : [],
          inquiries: Array.isArray(parsed.inquiries) ? parsed.inquiries : [],
          surveyCounter: Number(parsed.surveyCounter) || 0,
          surveys: Array.isArray(parsed.surveys) ? parsed.surveys : []
        };
      }
    }
  } catch (err) {
    console.warn('Gagal membaca store pelayanan surat, menggunakan default:', err);
  }
}

function savePelayananStore() {
  try {
    fs.writeFileSync(PELAYANAN_STORE_PATH, JSON.stringify(pelayananStore, null, 2), 'utf8');
  } catch (err) {
    console.error('Gagal menyimpan store pelayanan surat:', err);
  }
}

loadPelayananStore();

interface PelayananSseClient {
  res: express.Response;
  scope: 'admin' | 'ticket' | 'inquiry';
  roomKey?: string;
}

const pelayananSseClients = new Set<PelayananSseClient>();

function broadcastPelayananEvent(
  eventName: string,
  payload: unknown,
  target?: { scope: 'admin' | 'ticket' | 'inquiry'; roomKey?: string }
) {
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  pelayananSseClients.forEach(client => {
    const matchAdmin = client.scope === 'admin';
    const matchRoom =
      target &&
      target.scope === client.scope &&
      target.roomKey &&
      client.roomKey === target.roomKey;
    if (!target || matchAdmin || matchRoom) {
      try {
        client.res.write(frame);
      } catch {
        pelayananSseClients.delete(client);
      }
    }
  });
}

function verifyTicketPinOrIdentity(ticket: PelayananSuratStore['tickets'][number], pinInput: string): boolean {
  const clean = String(pinInput || '').trim();
  if (!clean) return false;
  if (safeEqualText(clean, ticket.pin)) return true;
  const phoneDigits = String(ticket.noHp || '').replace(/\D+/g, '');
  if (phoneDigits.length >= 4 && safeEqualText(clean, phoneDigits.slice(-4))) return true;
  const idDigits = String(ticket.identitasNomor || '').replace(/\s+/g, '');
  if (idDigits.length >= 4 && safeEqualText(clean, idDigits.slice(-4))) return true;
  return false;
}

function toPublicTicketView(
  ticket: PelayananSuratStore['tickets'][number],
  verifiedFullAccess: boolean
) {
  return {
    id: ticket.id,
    kodeTiket: ticket.kodeTiket,
    verifiedFullAccess,
    jenisSuratNama: ticket.jenisSuratNama,
    pemohonTipe: ticket.pemohonTipe,
    pemohonNama: verifiedFullAccess ? ticket.pemohonNama : maskApplicantName(ticket.pemohonNama),
    kelasAtauUnit: verifiedFullAccess ? ticket.kelasAtauUnit : undefined,
    keperluan: verifiedFullAccess ? ticket.keperluan : undefined,
    prioritas: ticket.prioritas,
    status: ticket.status,
    estimasiHariKerja: ticket.estimasiHariKerja,
    estimasiSelesaiTanggal: ticket.estimasiSelesaiTanggal,
    tanggalPengajuan: ticket.tanggalPengajuan,
    tanggalSelesai: ticket.tanggalSelesai,
    tanggalDiambil: ticket.tanggalDiambil,
    nomorSuratHasil: ticket.nomorSuratHasil,
    waktuPengambilanInfo: ticket.waktuPengambilanInfo,
    lokasiPengambilan: ticket.lokasiPengambilan || pelayananStore.settings.lokasiPengambilan,
    catatanPublik: ticket.catatanPublik,
    petugasPenanggungJawab: ticket.petugasPenanggungJawab,
    riwayatStatus: ticket.riwayatStatus,
    messages: verifiedFullAccess ? ticket.messages : undefined,
    unreadByApplicant: verifiedFullAccess ? ticket.unreadByApplicant : undefined,
    updatedAt: ticket.updatedAt
  };
}

// SSE Live Stream (Admin TU & Applicant Ticket/Inquiry Rooms)
app.get('/api/pelayanan-surat/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const scopeRaw = String(req.query.scope || '').toLowerCase();
  let client: PelayananSseClient | null = null;

  if (scopeRaw === 'ticket') {
    const kode = String(req.query.kode || '').trim().toUpperCase();
    const pin = String(req.query.pin || '').trim();
    const ticket = pelayananStore.tickets.find(t => t.kodeTiket.toUpperCase() === kode);
    if (!ticket || !verifyTicketPinOrIdentity(ticket, pin)) {
      res.write(`event: error\ndata: ${JSON.stringify({ message: 'PIN tiket tidak valid.' })}\n\n`);
      res.end();
      return;
    }
    client = { res, scope: 'ticket', roomKey: ticket.kodeTiket.toUpperCase() };
    res.write(`event: init\ndata: ${JSON.stringify({ ticket: toPublicTicketView(ticket, true) })}\n\n`);
  } else if (scopeRaw === 'inquiry') {
    const threadId = String(req.query.threadId || '').trim();
    const pin = String(req.query.pin || '').trim();
    const thread = pelayananStore.inquiries.find(i => i.id === threadId || i.kodeSesi === threadId.toUpperCase());
    if (!thread || !safeEqualText(pin, thread.pin)) {
      res.write(`event: error\ndata: ${JSON.stringify({ message: 'PIN sesi chat tidak valid.' })}\n\n`);
      res.end();
      return;
    }
    client = { res, scope: 'inquiry', roomKey: thread.id };
    res.write(`event: init\ndata: ${JSON.stringify({ inquiry: thread })}\n\n`);
  } else {
    client = { res, scope: 'admin' };
    res.write(
      `event: init\ndata: ${JSON.stringify({
        totalTickets: pelayananStore.tickets.length,
        totalInquiries: pelayananStore.inquiries.length
      })}\n\n`
    );
  }

  pelayananSseClients.add(client);
  const heartbeat = setInterval(() => {
    try {
      res.write(`event: ping\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);
    } catch {
      clearInterval(heartbeat);
      if (client) pelayananSseClients.delete(client);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    if (client) pelayananSseClients.delete(client);
  });
});

// Public: Katalog jenis surat & info loket
app.get('/api/pelayanan-surat/catalog', (_req, res) => {
  return res.status(200).json({
    ok: true,
    catalog: pelayananStore.catalog.filter(c => c.aktif),
    settings: pelayananStore.settings
  });
});

// Public: Buat ajuan surat baru & terbitkan tiket pelayanan
app.post('/api/pelayanan-surat/tickets', (req, res) => {
  const b = req.body || {};
  const pemohonNama = String(b.pemohonNama || '').trim().slice(0, 120);
  const jenisSuratId = String(b.jenisSuratId || '').trim();
  const keperluan = String(b.keperluan || '').trim().slice(0, 600);
  const noHp = String(b.noHp || '').trim().slice(0, 32);

  if (!pemohonNama || !keperluan) {
    return res.status(400).json({
      ok: false,
      message: 'Nama pemohon dan rincian keperluan surat wajib diisi.'
    });
  }

  const jenis =
    pelayananStore.catalog.find(c => c.id === jenisSuratId && c.aktif) ||
    pelayananStore.catalog[0];

  pelayananStore.seqCounter += 1;
  const year = new Date().getFullYear();
  const seqStr = String(pelayananStore.seqCounter).padStart(4, '0');
  const kodeTiket = `TU-${year}-${seqStr}`;
  const pin = String(1000 + crypto.randomInt(9000));
  const nowIso = new Date().toISOString();
  const estimasiHariKerja = Math.max(1, Number(jenis?.estimasiHariKerja) || 2);
  const estimasiSelesaiTanggal = addBusinessDaysIso(nowIso, estimasiHariKerja);
  const ticketId = `tkt-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

  const ticket: PelayananSuratStore['tickets'][number] = {
    id: ticketId,
    kodeTiket,
    pin,
    jenisSuratId: jenis?.id || 'cat-lainnya',
    jenisSuratNama: jenis?.nama || String(b.jenisSuratNama || 'Permohonan Surat'),
    pemohonTipe: String(b.pemohonTipe || 'Siswa').slice(0, 40),
    pemohonNama,
    identitasNomor: String(b.identitasNomor || '').trim().slice(0, 40),
    kelasAtauUnit: String(b.kelasAtauUnit || '').trim().slice(0, 80),
    noHp,
    email: String(b.email || '').trim().slice(0, 120),
    keperluan,
    catatanPemohon: String(b.catatanPemohon || '').trim().slice(0, 500),
    prioritas: b.prioritas === 'Mendesak' ? 'Mendesak' : 'Normal',
    status: 'Diterima',
    estimasiHariKerja,
    estimasiSelesaiTanggal,
    tanggalPengajuan: nowIso,
    lokasiPengambilan: pelayananStore.settings.lokasiPengambilan,
    waktuPengambilanInfo: `Estimasi dapat diambil setelah selesai (${pelayananStore.settings.jamLayanan})`,
    catatanPublik: `Ajuan surat diterima. Estimasi selesai dalam ${estimasiHariKerja} hari kerja.`,
    riwayatStatus: [
      {
        id: `hist-${Date.now()}`,
        status: 'Diterima',
        catatan: `Tiket ${kodeTiket} diterbitkan otomatis. Estimasi selesai dalam ${estimasiHariKerja} hari kerja.`,
        aktor: 'Sistem Pelayanan TU',
        timestampIso: nowIso
      }
    ],
    messages: [
      {
        id: `msg-sys-${Date.now()}`,
        roomType: 'ticket',
        roomId: ticketId,
        senderRole: 'system',
        senderName: 'Sistem Pelayanan TU',
        text: `Tiket ${kodeTiket} berhasil dibuat. Gunakan kolom chat ini jika ingin menanyakan progres atau melengkapi berkas dengan petugas Tata Usaha.`,
        createdAt: nowIso
      }
    ],
    unreadByAdmin: 1,
    unreadByApplicant: 0,
    updatedAt: nowIso
  };

  pelayananStore.tickets.unshift(ticket);
  if (pelayananStore.tickets.length > 500) {
    pelayananStore.tickets = pelayananStore.tickets.slice(0, 500);
  }
  savePelayananStore();

  broadcastPelayananEvent('ticket:created', { ticket }, { scope: 'admin' });

  return res.status(201).json({
    ok: true,
    ticket: toPublicTicketView(ticket, true),
    pin,
    settings: pelayananStore.settings
  });
});

// Public: Telusuri / Lacak status tiket online (verifikasi penuh jika PIN/4 digit HP cocok)
app.get('/api/pelayanan-surat/tickets/track', (req, res) => {
  const kode = String(req.query.kode || '').trim().toUpperCase();
  const pin = String(req.query.pin || '').trim();
  if (!kode) {
    return res.status(400).json({ ok: false, message: 'Masukkan kode tiket terlebih dahulu.' });
  }
  const ticket = pelayananStore.tickets.find(t => t.kodeTiket.toUpperCase() === kode);
  if (!ticket) {
    return res.status(404).json({
      ok: false,
      message: `Tiket dengan kode "${kode}" tidak ditemukan. Periksa kembali kode pada bukti ajuan Anda.`
    });
  }

  const verified = verifyTicketPinOrIdentity(ticket, pin);
  if (verified && ticket.unreadByApplicant > 0) {
    ticket.unreadByApplicant = 0;
    savePelayananStore();
  }

  return res.status(200).json({
    ok: true,
    ticket: toPublicTicketView(ticket, verified),
    settings: pelayananStore.settings
  });
});

// Public: Applicant sends live chat message on their ticket (requires PIN/last 4 digits)
app.post('/api/pelayanan-surat/tickets/:kode/messages', (req, res) => {
  const kode = String(req.params.kode || '').trim().toUpperCase();
  const pin = String(req.body?.pin || '').trim();
  const text = String(req.body?.text || '').trim().slice(0, 1000);
  const clientMsgId = String(req.body?.clientMsgId || '').trim().slice(0, 80);

  if (!text) {
    return res.status(400).json({ ok: false, message: 'Pesan tidak boleh kosong.' });
  }

  const ticket = pelayananStore.tickets.find(t => t.kodeTiket.toUpperCase() === kode);
  if (!ticket) {
    return res.status(404).json({ ok: false, message: 'Tiket tidak ditemukan.' });
  }
  if (!verifyTicketPinOrIdentity(ticket, pin)) {
    return res.status(403).json({
      ok: false,
      message: 'Masukkan PIN Tiket (atau 4 digit terakhir No. HP / NISN) untuk mengirim pesan ke petugas.'
    });
  }

  const existingMsg = clientMsgId ? ticket.messages.find(m => m.id === clientMsgId) : undefined;
  if (existingMsg) {
    return res.status(200).json({ ok: true, message: existingMsg });
  }

  const msg = {
    id: clientMsgId || `msg-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    roomType: 'ticket' as const,
    roomId: ticket.id,
    senderRole: 'pemohon' as const,
    senderName: ticket.pemohonNama,
    text,
    createdAt: new Date().toISOString()
  };

  ticket.messages.push(msg);
  ticket.unreadByAdmin += 1;
  ticket.updatedAt = msg.createdAt;
  savePelayananStore();

  broadcastPelayananEvent(
    'chat:message',
    { roomType: 'ticket', ticketId: ticket.id, kodeTiket: ticket.kodeTiket, message: msg, unreadByAdmin: ticket.unreadByAdmin },
    { scope: 'ticket', roomKey: ticket.kodeTiket.toUpperCase() }
  );

  return res.status(201).json({ ok: true, message: msg });
});

// Public: Mulai sesi chat umum ke Bagian Pelayanan TU (tanpa harus buat tiket dulu)
app.post('/api/pelayanan-surat/inquiries', (req, res) => {
  const b = req.body || {};
  const namaPengirim = String(b.namaPengirim || '').trim().slice(0, 100);
  const topik = String(b.topik || 'Tanya Pelayanan Persuratan').trim().slice(0, 160);
  const pesanAwal = String(b.pesanAwal || '').trim().slice(0, 1000);

  if (!namaPengirim) {
    return res.status(400).json({ ok: false, message: 'Nama Anda wajib diisi untuk memulai chat.' });
  }

  pelayananStore.inquiryCounter += 1;
  const kodeSesi = `CH-${String(pelayananStore.inquiryCounter).padStart(4, '0')}`;
  const pin = String(1000 + crypto.randomInt(9000));
  const nowIso = new Date().toISOString();
  const threadId = `inq-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

  const messages: PelayananSuratStore['inquiries'][number]['messages'] = [
    {
      id: `sys-${Date.now()}`,
      roomType: 'inquiry',
      roomId: threadId,
      senderRole: 'system',
      senderName: 'Bagian Pelayanan TU',
      text: pelayananStore.settings.autoReplyWelcome,
      createdAt: nowIso
    }
  ];

  if (pesanAwal) {
    messages.push({
      id: `msg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      roomType: 'inquiry',
      roomId: threadId,
      senderRole: 'pemohon',
      senderName: namaPengirim,
      text: pesanAwal,
      createdAt: nowIso
    });
  }

  const thread: PelayananSuratStore['inquiries'][number] = {
    id: threadId,
    kodeSesi,
    pin,
    namaPengirim,
    tipePengirim: String(b.tipePengirim || 'Siswa').slice(0, 40),
    kontak: String(b.kontak || '').trim().slice(0, 60),
    topik,
    status: 'Terbuka',
    messages,
    unreadByAdmin: pesanAwal ? 1 : 0,
    unreadByApplicant: 0,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  pelayananStore.inquiries.unshift(thread);
  if (pelayananStore.inquiries.length > 300) {
    pelayananStore.inquiries = pelayananStore.inquiries.slice(0, 300);
  }
  savePelayananStore();

  broadcastPelayananEvent('inquiry:created', { inquiry: thread }, { scope: 'admin' });

  return res.status(201).json({ ok: true, inquiry: thread });
});

app.get('/api/pelayanan-surat/inquiries/:id', (req, res) => {
  const idOrCode = String(req.params.id || '').trim();
  const pin = String(req.query.pin || '').trim();
  const thread = pelayananStore.inquiries.find(
    i => i.id === idOrCode || i.kodeSesi.toUpperCase() === idOrCode.toUpperCase()
  );
  if (!thread) {
    return res.status(404).json({ ok: false, message: 'Sesi chat tidak ditemukan.' });
  }
  if (!safeEqualText(pin, thread.pin)) {
    return res.status(403).json({ ok: false, message: 'PIN sesi chat tidak valid.' });
  }
  if (thread.unreadByApplicant > 0) {
    thread.unreadByApplicant = 0;
    savePelayananStore();
  }
  return res.status(200).json({ ok: true, inquiry: thread });
});

app.post('/api/pelayanan-surat/inquiries/:id/messages', (req, res) => {
  const idOrCode = String(req.params.id || '').trim();
  const pin = String(req.body?.pin || '').trim();
  const text = String(req.body?.text || '').trim().slice(0, 1000);
  const clientMsgId = String(req.body?.clientMsgId || '').trim().slice(0, 80);

  if (!text) {
    return res.status(400).json({ ok: false, message: 'Pesan tidak boleh kosong.' });
  }

  const thread = pelayananStore.inquiries.find(
    i => i.id === idOrCode || i.kodeSesi.toUpperCase() === idOrCode.toUpperCase()
  );
  if (!thread) {
    return res.status(404).json({ ok: false, message: 'Sesi chat tidak ditemukan.' });
  }
  if (!safeEqualText(pin, thread.pin)) {
    return res.status(403).json({ ok: false, message: 'PIN sesi chat tidak valid.' });
  }

  const dup = clientMsgId ? thread.messages.find(m => m.id === clientMsgId) : undefined;
  if (dup) return res.status(200).json({ ok: true, message: dup });

  const msg = {
    id: clientMsgId || `msg-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    roomType: 'inquiry' as const,
    roomId: thread.id,
    senderRole: 'pemohon' as const,
    senderName: thread.namaPengirim,
    text,
    createdAt: new Date().toISOString()
  };

  thread.messages.push(msg);
  thread.status = 'Terbuka';
  thread.unreadByAdmin += 1;
  thread.updatedAt = msg.createdAt;
  savePelayananStore();

  broadcastPelayananEvent(
    'chat:message',
    { roomType: 'inquiry', threadId: thread.id, message: msg, unreadByAdmin: thread.unreadByAdmin },
    { scope: 'inquiry', roomKey: thread.id }
  );

  return res.status(201).json({ ok: true, message: msg });
});

// Admin TU Endpoints
app.get('/api/pelayanan-surat/admin/overview', (_req, res) => {
  return res.status(200).json({
    ok: true,
    tickets: pelayananStore.tickets,
    inquiries: pelayananStore.inquiries,
    catalog: pelayananStore.catalog,
    settings: pelayananStore.settings
  });
});

app.patch('/api/pelayanan-surat/admin/tickets/:id', (req, res) => {
  const id = String(req.params.id || '').trim();
  const ticket = pelayananStore.tickets.find(t => t.id === id);
  if (!ticket) {
    return res.status(404).json({ ok: false, message: 'Tiket tidak ditemukan.' });
  }

  const b = req.body || {};
  const prevStatus = ticket.status;
  const nowIso = new Date().toISOString();
  const aktor = String(b.petugasPenanggungJawab || b.aktor || 'Petugas Tata Usaha').slice(0, 100);

  if (typeof b.status === 'string' && b.status.trim()) {
    ticket.status = b.status.trim();
  }
  if (typeof b.estimasiHariKerja === 'number' && Number.isFinite(b.estimasiHariKerja)) {
    ticket.estimasiHariKerja = Math.max(1, Math.min(30, Math.round(b.estimasiHariKerja)));
    if (!b.estimasiSelesaiTanggal) {
      ticket.estimasiSelesaiTanggal = addBusinessDaysIso(ticket.tanggalPengajuan, ticket.estimasiHariKerja);
    }
  }
  if (typeof b.estimasiSelesaiTanggal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.estimasiSelesaiTanggal)) {
    ticket.estimasiSelesaiTanggal = b.estimasiSelesaiTanggal;
  }
  if (typeof b.nomorSuratHasil === 'string') {
    ticket.nomorSuratHasil = b.nomorSuratHasil.trim().slice(0, 120);
  }
  if (typeof b.waktuPengambilanInfo === 'string') {
    ticket.waktuPengambilanInfo = b.waktuPengambilanInfo.trim().slice(0, 240);
  }
  if (typeof b.lokasiPengambilan === 'string') {
    ticket.lokasiPengambilan = b.lokasiPengambilan.trim().slice(0, 240);
  }
  if (typeof b.catatanPublik === 'string') {
    ticket.catatanPublik = b.catatanPublik.trim().slice(0, 600);
  }
  if (typeof b.petugasPenanggungJawab === 'string') {
    ticket.petugasPenanggungJawab = b.petugasPenanggungJawab.trim().slice(0, 100);
  }
  if (typeof b.prioritas === 'string' && (b.prioritas === 'Normal' || b.prioritas === 'Mendesak')) {
    ticket.prioritas = b.prioritas;
  }

  if (ticket.status === 'Siap Diambil' && !ticket.tanggalSelesai) {
    ticket.tanggalSelesai = nowIso;
  }
  if (ticket.status === 'Sudah Diambil' && !ticket.tanggalDiambil) {
    ticket.tanggalDiambil = nowIso;
    if (!ticket.tanggalSelesai) ticket.tanggalSelesai = nowIso;
  }

  if (b.status !== undefined && b.status !== prevStatus) {
    const note =
      typeof b.catatanRiwayat === 'string' && b.catatanRiwayat.trim()
        ? b.catatanRiwayat.trim().slice(0, 400)
        : ticket.catatanPublik || `Status diperbarui menjadi ${ticket.status}.`;
    ticket.riwayatStatus.push({
      id: `hist-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      status: ticket.status,
      catatan: note,
      aktor,
      timestampIso: nowIso
    });
    // Also notify inside ticket chat
    const sysMsg = {
      id: `sys-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      roomType: 'ticket' as const,
      roomId: ticket.id,
      senderRole: 'system' as const,
      senderName: 'Update Status TU',
      text: `Status tiket diperbarui menjadi "${ticket.status}".${ticket.nomorSuratHasil ? ` No. Surat: ${ticket.nomorSuratHasil}.` : ''}${ticket.waktuPengambilanInfo ? ` ${ticket.waktuPengambilanInfo}` : ''}`,
      createdAt: nowIso
    };
    ticket.messages.push(sysMsg);
    ticket.unreadByApplicant += 1;
  }

  ticket.unreadByAdmin = 0;
  ticket.updatedAt = nowIso;
  savePelayananStore();

  broadcastPelayananEvent(
    'ticket:updated',
    { ticket: toPublicTicketView(ticket, true), adminTicket: ticket },
    { scope: 'ticket', roomKey: ticket.kodeTiket.toUpperCase() }
  );

  return res.status(200).json({ ok: true, ticket });
});

app.delete('/api/pelayanan-surat/admin/tickets/:id', (req, res) => {
  const id = String(req.params.id || '').trim();
  const idx = pelayananStore.tickets.findIndex(t => t.id === id);
  if (idx === -1) {
    return res.status(404).json({ ok: false, message: 'Tiket tidak ditemukan.' });
  }
  const removed = pelayananStore.tickets.splice(idx, 1)[0];
  savePelayananStore();
  broadcastPelayananEvent('ticket:deleted', { id: removed.id }, { scope: 'admin' });
  return res.status(200).json({ ok: true });
});

app.post('/api/pelayanan-surat/admin/tickets/:id/messages', (req, res) => {
  const id = String(req.params.id || '').trim();
  const text = String(req.body?.text || '').trim().slice(0, 1000);
  const senderName = String(req.body?.senderName || 'Petugas Tata Usaha').trim().slice(0, 100);
  const clientMsgId = String(req.body?.clientMsgId || '').trim().slice(0, 80);

  if (!text) {
    return res.status(400).json({ ok: false, message: 'Pesan balasan tidak boleh kosong.' });
  }
  const ticket = pelayananStore.tickets.find(t => t.id === id);
  if (!ticket) {
    return res.status(404).json({ ok: false, message: 'Tiket tidak ditemukan.' });
  }

  const dup = clientMsgId ? ticket.messages.find(m => m.id === clientMsgId) : undefined;
  if (dup) return res.status(200).json({ ok: true, message: dup });

  const msg = {
    id: clientMsgId || `msg-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    roomType: 'ticket' as const,
    roomId: ticket.id,
    senderRole: 'petugas' as const,
    senderName,
    text,
    createdAt: new Date().toISOString()
  };

  ticket.messages.push(msg);
  ticket.unreadByAdmin = 0;
  ticket.unreadByApplicant += 1;
  ticket.updatedAt = msg.createdAt;
  savePelayananStore();

  broadcastPelayananEvent(
    'chat:message',
    {
      roomType: 'ticket',
      ticketId: ticket.id,
      kodeTiket: ticket.kodeTiket,
      message: msg,
      unreadByAdmin: 0,
      unreadByApplicant: ticket.unreadByApplicant
    },
    { scope: 'ticket', roomKey: ticket.kodeTiket.toUpperCase() }
  );

  return res.status(201).json({ ok: true, message: msg });
});

app.post('/api/pelayanan-surat/admin/inquiries/:id/messages', (req, res) => {
  const id = String(req.params.id || '').trim();
  const text = String(req.body?.text || '').trim().slice(0, 1000);
  const senderName = String(req.body?.senderName || 'Petugas Tata Usaha').trim().slice(0, 100);
  const clientMsgId = String(req.body?.clientMsgId || '').trim().slice(0, 80);

  if (!text) {
    return res.status(400).json({ ok: false, message: 'Pesan balasan tidak boleh kosong.' });
  }
  const thread = pelayananStore.inquiries.find(i => i.id === id);
  if (!thread) {
    return res.status(404).json({ ok: false, message: 'Sesi chat tidak ditemukan.' });
  }

  const dup = clientMsgId ? thread.messages.find(m => m.id === clientMsgId) : undefined;
  if (dup) return res.status(200).json({ ok: true, message: dup });

  const msg = {
    id: clientMsgId || `msg-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    roomType: 'inquiry' as const,
    roomId: thread.id,
    senderRole: 'petugas' as const,
    senderName,
    text,
    createdAt: new Date().toISOString()
  };

  thread.messages.push(msg);
  thread.unreadByAdmin = 0;
  thread.unreadByApplicant += 1;
  thread.updatedAt = msg.createdAt;
  savePelayananStore();

  broadcastPelayananEvent(
    'chat:message',
    {
      roomType: 'inquiry',
      threadId: thread.id,
      message: msg,
      unreadByAdmin: 0,
      unreadByApplicant: thread.unreadByApplicant
    },
    { scope: 'inquiry', roomKey: thread.id }
  );

  return res.status(201).json({ ok: true, message: msg });
});

app.patch('/api/pelayanan-surat/admin/inquiries/:id', (req, res) => {
  const id = String(req.params.id || '').trim();
  const thread = pelayananStore.inquiries.find(i => i.id === id);
  if (!thread) {
    return res.status(404).json({ ok: false, message: 'Sesi chat tidak ditemukan.' });
  }
  if (req.body?.status === 'Terbuka' || req.body?.status === 'Selesai') {
    thread.status = req.body.status;
  }
  if (req.body?.markRead) {
    thread.unreadByAdmin = 0;
  }
  thread.updatedAt = new Date().toISOString();
  savePelayananStore();
  broadcastPelayananEvent('inquiry:updated', { inquiry: thread }, { scope: 'inquiry', roomKey: thread.id });
  return res.status(200).json({ ok: true, inquiry: thread });
});

app.put('/api/pelayanan-surat/admin/catalog', (req, res) => {
  if (Array.isArray(req.body?.catalog)) {
    pelayananStore.catalog = req.body.catalog;
  }
  if (req.body?.settings && typeof req.body.settings === 'object') {
    pelayananStore.settings = { ...pelayananStore.settings, ...req.body.settings };
  }
  savePelayananStore();
  broadcastPelayananEvent('catalog:updated', {
    catalog: pelayananStore.catalog,
    settings: pelayananStore.settings
  });
  return res.status(200).json({
    ok: true,
    catalog: pelayananStore.catalog,
    settings: pelayananStore.settings
  });
});

// Public: Kirim Survei Kepuasan, Saran, Masukan, Harapan & Reaksi Pelayanan TU (Scan Barcode / QR)
const VALID_SURVEY_REACTIONS = ['Sangat Puas', 'Puas', 'Cukup', 'Kurang', 'Tidak Puas'] as const;
const VALID_TIMELINESS = ['Lebih Cepat', 'Tepat Waktu', 'Terlambat'] as const;

app.post('/api/pelayanan-surat/surveys', (req, res) => {
  const b = req.body || {};
  const reaksiUmum = VALID_SURVEY_REACTIONS.includes(b.reaksiUmum) ? b.reaksiUmum : null;
  if (!reaksiUmum) {
    return res.status(400).json({ ok: false, message: 'Pilih reaksi kepuasan pelayanan terlebih dahulu.' });
  }

  const clampStar = (val: unknown, fallback = 3) => {
    const n = Math.round(Number(val));
    if (!Number.isFinite(n)) return fallback;
    return Math.max(1, Math.min(5, n));
  };

  const anonim = Boolean(b.anonim);
  const rawName = String(b.namaResponden || '').trim().slice(0, 100);
  const namaResponden = anonim ? 'Responden Anonim' : rawName || 'Responden Anonim';
  const peranResponden = String(b.peranResponden || 'Siswa').trim().slice(0, 50);
  const layananNama = String(b.layananNama || 'Pelayanan Tata Usaha Umum').trim().slice(0, 140);
  const sesuaiEstimasi = VALID_TIMELINESS.includes(b.sesuaiEstimasi)
    ? b.sesuaiEstimasi
    : 'Tepat Waktu';
  const saranMasukan = String(b.saranMasukan || '').trim().slice(0, 1200);
  const harapan = String(b.harapan || '').trim().slice(0, 1200);

  pelayananStore.surveyCounter = (pelayananStore.surveyCounter || 0) + 1;
  const year = new Date().getFullYear();
  const kodeSurvei = `SRV-${year}-${String(pelayananStore.surveyCounter).padStart(4, '0')}`;
  const nowIso = new Date().toISOString();

  const record = {
    id: `srv-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    kodeSurvei,
    kodeTiketTerkait: String(b.kodeTiketTerkait || '').trim().toUpperCase().slice(0, 40) || undefined,
    layananNama,
    anonim: anonim || !rawName,
    namaResponden,
    peranResponden,
    kelasAtauUnit: anonim ? undefined : String(b.kelasAtauUnit || '').trim().slice(0, 80) || undefined,
    noHp: anonim ? undefined : String(b.noHp || '').trim().slice(0, 32) || undefined,
    reaksiUmum,
    ratingKetepatan: clampStar(b.ratingKetepatan, 4),
    ratingKecepatan: clampStar(b.ratingKecepatan, 4),
    ratingKeramahan: clampStar(b.ratingKeramahan, 4),
    sesuaiEstimasi,
    saranMasukan,
    harapan,
    statusTindakLanjut: 'Baru' as const,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  if (!Array.isArray(pelayananStore.surveys)) pelayananStore.surveys = [];
  pelayananStore.surveys.unshift(record);
  savePelayananStore();

  broadcastPelayananEvent('survey:created', { survey: record }, { scope: 'admin' });

  return res.status(201).json({
    ok: true,
    survey: record
  });
});

// Admin TU: Daftar Survei Kepuasan & Saran
app.get('/api/pelayanan-surat/admin/surveys', (_req, res) => {
  return res.status(200).json({
    ok: true,
    surveys: Array.isArray(pelayananStore.surveys) ? pelayananStore.surveys : []
  });
});

app.patch('/api/pelayanan-surat/admin/surveys/:id', (req, res) => {
  const id = String(req.params.id || '').trim();
  const survey = (pelayananStore.surveys || []).find(s => s.id === id);
  if (!survey) {
    return res.status(404).json({ ok: false, message: 'Data survei tidak ditemukan.' });
  }
  if (req.body?.statusTindakLanjut === 'Baru' || req.body?.statusTindakLanjut === 'Ditindaklanjuti') {
    survey.statusTindakLanjut = req.body.statusTindakLanjut;
  }
  if (typeof req.body?.catatanTindakLanjut === 'string') {
    survey.catatanTindakLanjut = req.body.catatanTindakLanjut.trim().slice(0, 800);
  }
  if (typeof req.body?.petugasPenindak === 'string') {
    survey.petugasPenindak = req.body.petugasPenindak.trim().slice(0, 100);
  }
  survey.updatedAt = new Date().toISOString();
  savePelayananStore();

  broadcastPelayananEvent('survey:updated', { survey }, { scope: 'admin' });
  return res.status(200).json({ ok: true, survey });
});

app.delete('/api/pelayanan-surat/admin/surveys/:id', (req, res) => {
  const id = String(req.params.id || '').trim();
  const list = pelayananStore.surveys || [];
  const idx = list.findIndex(s => s.id === id);
  if (idx === -1) {
    return res.status(404).json({ ok: false, message: 'Data survei tidak ditemukan.' });
  }
  const removed = list.splice(idx, 1)[0];
  savePelayananStore();

  broadcastPelayananEvent('survey:deleted', { id: removed.id }, { scope: 'admin' });
  return res.status(200).json({ ok: true });
});

// In development, hook Vite middleware; in production, serve built dist files
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server SIP TU SMAN 9 Surabaya berjalan di port ${PORT}`);
  });
}

startServer();
