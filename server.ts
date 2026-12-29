import express from 'express';
import crypto from 'crypto';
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
  res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self)');
  next();
});

// Initialize Google GenAI SDK (Server-Side)
const apiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;

if (apiKey) {
  ai = new GoogleGenAI({
    apiKey: apiKey,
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
