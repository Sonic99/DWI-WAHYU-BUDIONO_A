import {
  Guru,
  KontrakKerjaPasal,
  KontrakKerjaRecord,
  SchoolProfile,
  Tendik
} from '../types';
import {
  formatPegawaiTempatTanggalLahir,
  formatTanggalIndoPanjang
} from './cutiSkPresets';
import { formatNamaGelarTu } from './programKerjaTuPresets';

const NAMA_HARI_INDO = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu'
];

export const getNamaHariFromIsoDate = (isoDate?: string): string => {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 'Rabu';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  if (Number.isNaN(dt.getTime())) return 'Rabu';
  return NAMA_HARI_INDO[dt.getDay()] || 'Rabu';
};

export const formatAlamatDapodik = (person?: Guru | Tendik | null): string => {
  if (!person) return '';
  const parts: string[] = [];
  if (person.alamatJalan) parts.push(person.alamatJalan.trim());
  const rtRw: string[] = [];
  if (person.rt) rtRw.push(`RT.${person.rt.padStart(2, '0')}`);
  if (person.rw) rtRw.push(`RW.${person.rw.padStart(2, '0')}`);
  if (rtRw.length > 0) parts.push(rtRw.join('/'));
  if (person.desaKelurahan) parts.push(person.desaKelurahan.trim());
  if (person.kecamatan) parts.push(person.kecamatan.trim());
  return parts.join(', ').replace(/, ,/g, ',');
};

export const formatJenisKelaminKontrak = (jk?: string): string => {
  if (jk === 'P' || (jk || '').toLowerCase().startsWith('perempuan')) return 'Perempuan';
  return 'Laki - Laki';
};

export const buildDefaultKontrakPasalList = (opts?: {
  tahunAnggaran?: number;
  masaMulai?: string;
  masaSelesai?: string;
  potonganHarianLabel?: string;
  namaSekolah?: string;
}): KontrakKerjaPasal[] => {
  const tahun = opts?.tahunAnggaran || 2026;
  const mulaiLabel = formatTanggalIndoPanjang(opts?.masaMulai || '2026-01-01');
  const selesaiLabel = formatTanggalIndoPanjang(opts?.masaSelesai || '2026-12-31');
  const potongan = (opts?.potonganHarianLabel || '100 rb / hari').trim();
  const sekolah = (opts?.namaSekolah || 'SMA Negeri 9 Surabaya').trim();

  return [
    {
      id: 'pasal-1',
      nomor: 1,
      poinList: [
        {
          id: 'p1-1',
          text: 'Pihak Pertama bersedia memberi pekerjaan kepada Pihak Kedua di Sekolah / Lembaga Mitra Kerja Pihak Pertama.'
        },
        {
          id: 'p1-2',
          text: 'Pihak Kedua bersedia menerima dan melaksanakan tugas pekerjaan yang diberikan Pihak Pertama.'
        },
        {
          id: 'p1-3',
          text: 'Pihak Kedua bersedia dimutasi atau alih tugas sesuai dengan kebutuhan dan perintah dari Pihak Pertama.'
        }
      ]
    },
    {
      id: 'pasal-2',
      nomor: 2,
      poinList: [
        {
          id: 'p2-1',
          text: `Kesepakatan kerja ini berlaku untuk masa Tahun Anggaran ${tahun}, terhitung berlaku sejak tanggal ${mulaiLabel} sampai dengan tanggal ${selesaiLabel}.`
        },
        {
          id: 'p2-2',
          text: 'Pihak Kedua dalam melaksanakan pekerjaan yang diberikan oleh Pihak Pertama wajib berdisiplin serta menaati seluruh petunjuk / instruksi dan perintah atasannya atau Pihak Pertama.'
        },
        {
          id: 'p2-3',
          text: `Pihak Kedua wajib menaati seluruh peraturan yang berlaku di ${sekolah}.`
        },
        {
          id: 'p2-4',
          text: `Apabila sampai dengan tanggal ${selesaiLabel} belum diberikan surat kontrak baru atau Surat Keputusan Kepala Sekolah Individu dan SKPBM maka dinyatakan tidak diperpanjang masa kontraknya, dan dapat diperpanjang lagi berdasarkan Evaluasi Kinerja Guru dan Analisis Kebutuhan Guru.`
        }
      ]
    },
    {
      id: 'pasal-3',
      nomor: 3,
      poinList: [
        {
          id: 'p3-1',
          text: 'Pihak Kedua bersedia bekerja sesuai dengan jam kerja yang diatur Pihak Pertama.'
        },
        {
          id: 'p3-2',
          text: 'Dalam keadaan tertentu Pihak Kedua bersedia bekerja di luar jam pekerjaan rutin atas perintah Pihak Pertama.'
        }
      ]
    },
    {
      id: 'pasal-4',
      nomor: 4,
      pengantar:
        'Pihak Pertama akan membayar upah Pihak Kedua jika Pihak Kedua melakukan pekerjaan sesuai dengan jam kerja yang dilakukan oleh Pihak Kedua atas perintah Pihak Pertama dengan ketentuan sebagai berikut :',
      poinList: [
        {
          id: 'p4-1',
          text: 'Pihak Kedua berhak mendapatkan upah atas pekerjaan yang telah dilaksanakan dari Pihak Pertama yang akan dibayarkan setiap satu bulan sekali.'
        },
        {
          id: 'p4-2',
          text: `Upah Pihak Kedua akan dipotong ( ${potongan} ) oleh Pihak Pertama jika Pihak Kedua tidak masuk kerja dengan alasan apapun kecuali sakit yang dibuktikan dengan surat keterangan dokter.`
        }
      ]
    },
    {
      id: 'pasal-5',
      nomor: 5,
      poinList: [
        {
          id: 'p5-1',
          text: 'Perjanjian kerja ini berakhir dengan sendirinya jika waktu perjanjian ( sesuai dengan Pasal 2 ayat 1 ) telah berakhir, dan Pihak Pertama tidak mempunyai kewajiban apapun termasuk uang pesangon dan ganti rugi lainnya.'
        },
        {
          id: 'p5-2',
          text: 'Pihak Pertama dapat mengakhiri perjanjian kerja ini jika Pihak Kedua tidak memenuhi standar kerja / tidak sesuai standar yang telah ditetapkan oleh Pihak Pertama, dan Pihak Pertama tidak mempunyai kewajiban apapun termasuk uang pesangon atau ganti rugi lainnya.'
        },
        {
          id: 'p5-3',
          text: 'Pihak Pertama dapat mengakhiri perjanjian ini secara sepihak dengan Pihak Kedua, jika Pihak Kedua melakukan kesalahan sebagai berikut :',
          subPoints: [
            {
              id: 'p5-3-a',
              text: 'Memberikan keterangan palsu atau dipalsukan pada saat perjanjian kerja ini diadakan.'
            },
            {
              id: 'p5-3-b',
              text: 'Mabuk, madat, memakai obat-obatan terlarang/narkotik di tempat kerja maupun di lingkungan kerja ( sekolah ).'
            },
            {
              id: 'p5-3-c',
              text: 'Mengancam, menghina, tidak menghormati atau menganiaya pimpinan/atasan/keluarga.'
            },
            {
              id: 'p5-3-d',
              text: 'Mencuri, menggelapkan, menipu, atau kejahatan lainnya.'
            },
            {
              id: 'p5-3-e',
              text: 'Melakukan perbuatan yang bertentangan dengan hukum atau kesusilaan di tempat atau di lingkungan sekolah.'
            },
            {
              id: 'p5-3-f',
              text: 'Dengan sengaja atau kecerobohannya merusak atau membiarkan dalam keadaan bahaya milik lembaga/sekolah.'
            },
            {
              id: 'p5-3-g',
              text: 'Sengaja membiarkan dirinya atau teman sekerjanya dalam keadaan bahaya milik lembaga/sekolah.'
            },
            {
              id: 'p5-3-h',
              text: 'Menjelekkan nama sekolah ke publik.'
            },
            {
              id: 'p5-3-i',
              text: 'Telah mendapatkan peringatan ke-3 tetapi masih melakukan kesalahan yang bobotnya sama.'
            },
            {
              id: 'p5-3-j',
              text: 'Pihak Kedua ditahan oleh pihak yang berwajib.'
            },
            {
              id: 'p5-3-k',
              text: 'Pihak Kedua terlibat perkelahian dengan teman sekerja.'
            },
            {
              id: 'p5-3-l',
              text: 'Pihak Kedua terlibat permasalahan di luar lembaga/sekolah yang mengakibatkan Pihak Kedua ditahan oleh pihak berwajib.'
            }
          ]
        },
        {
          id: 'p5-4',
          text: 'Apabila pengakhiran perjanjian ini terdapat Pihak Kedua karena melakukan kesalahan seperti pada ayat 3 di atas, maka Pihak Pertama tidak berkewajiban membayar gaji atau ganti rugi apapun.'
        }
      ]
    },
    {
      id: 'pasal-6',
      nomor: 6,
      poinList: [
        {
          id: 'p6-1',
          text: 'Perjanjian ini dapat dibatalkan sepihak oleh Pihak Pertama, apabila :',
          subPoints: [
            {
              id: 'p6-1-a',
              text: 'Pihak Kedua meninggal dunia.'
            },
            {
              id: 'p6-1-b',
              text: 'Pihak Kedua tidak bekerja selama 5 hari berturut-turut tanpa keterangan yang dapat dipertanggungjawabkan dan telah dipanggil 2 (dua) kali secara patut dan tertulis, maka kesepakatan ini dibatalkan sepihak oleh Pihak Pertama karena diskualifikasikan / mengundurkan diri.'
            },
            {
              id: 'p6-1-c',
              text: 'Bahwa jika Pihak Kedua melakukan mogok atau mengikuti kerja yang tidak prosedural, maka kesepakatan ini dibatalkan sepihak oleh Pihak Pertama.'
            }
          ]
        },
        {
          id: 'p6-2',
          text: 'Jika Pihak Kedua memenuhi ketentuan dalam ayat 1 di atas, maka Pihak Pertama tidak berkewajiban memberi ganti rugi apapun.'
        }
      ]
    },
    {
      id: 'pasal-7',
      nomor: 7,
      poinList: [
        {
          id: 'p7-1',
          text: 'Pihak Kedua dalam menandatangani Perjanjian Kerja Tertentu ini dilakukan tanpa paksaan oleh pihak manapun juga, serta dalam keadaan sehat jasmani dan rohani, dan setelah membaca dan menjelaskan isi perjanjian ini telah dimengerti dan menyetujui seluruh isi perjanjian kerja waktu tertentu.'
        },
        {
          id: 'p7-2',
          text: 'Apabila dalam jangka waktu 1 minggu setelah surat kontrak ini diberikan belum/tidak menyerahkan surat Perjanjian Kerja yang telah ditandatangani, maka dinyatakan mengundurkan diri.'
        }
      ]
    },
    {
      id: 'pasal-8',
      nomor: 8,
      poinList: [
        {
          id: 'p8-1',
          text: 'Hal-hal lain mengenai syarat, hak, kewajiban dan sebagainya belum tercantum dalam Perjanjian Kerja ini akan mengikuti ketentuan-ketentuan yang telah diatur dalam peraturan yang berlaku di lingkungan lembaga/sekolah Pihak Pertama.'
        },
        {
          id: 'p8-2',
          text: 'Masalah-masalah yang timbul selama masa berlakunya Perjanjian Kerja ini akan diselesaikan oleh Para Pihak secara musyawarah.'
        }
      ]
    }
  ];
};

export const DEFAULT_KONTRAK_PEMBUKA =
  'Pihak Pertama dan Pihak Kedua secara bersama-sama selanjutnya disebut sebagai “Para Pihak”. Para Pihak dengan ini menerangkan dan menyatakan hal-hal sebagai berikut :';

export const DEFAULT_KONTRAK_PENUTUP =
  'Demikian Surat Perjanjian Kerja Tertentu ini dibuat tanpa paksaan oleh pihak manapun juga, serta dalam keadaan sehat jasmani dan rohani, dan setelah membaca dan menjelaskan isi perjanjian ini telah dimengerti dan menyetujui seluruh isi perjanjian kerja waktu tertentu.';

export const DEFAULT_KONTRAK_TEMBUSAN: string[] = [
  'Sdr. Kepala SMAN 9 Surabaya',
  'Sdr. Waka Kurikulum, Waka Kesiswaan, Waka Humas, Waka Sarana Prasarana',
  'Komite Sekolah',
  'Arsip Sekolah',
  'Yang bersangkutan'
];

export const createInitialKontrakKerjaRecords = (
  profile?: SchoolProfile | null
): KontrakKerjaRecord[] => {
  const sekolahNama = profile?.namaSekolah || 'SMA Negeri 9 Surabaya';
  const ksNamaRaw = profile?.kepalaSekolah || 'Tri Kurniawati, M.Pd.';
  const ksParts = ksNamaRaw.split(',');
  const ksFormatted =
    ksParts.length > 1
      ? formatNamaGelarTu(ksParts[0], ksParts.slice(1).join(',').trim())
      : formatNamaGelarTu(ksNamaRaw);
  const ksNip = profile?.nipKepalaSekolah || '197203251997032003';
  const alamatSekolah = profile?.alamat
    ? `${profile.alamat} ${profile.kota || 'Surabaya'}`.replace(/\s+/g, ' ').trim()
    : 'Jalan Wijayakusuma Nomor 48 Surabaya';

  return [
    {
      id: 'pkwt-sman9-2026-001',
      judulDokumen: 'SURAT PERJANJIAN KONTRAK KERJA TERTENTU',
      nomorKontrak: '',
      tahunAnggaran: 2026,
      hari: 'Rabu',
      tanggalPembuatan: '2025-12-17',
      waktuPukul: '09.05 WIB',
      tempatKesepakatan: 'Ruang Kepala Sekolah',
      masaMulai: '2026-01-01',
      masaSelesai: '2026-12-31',
      potonganHarianLabel: '100 rb / hari',
      status: 'Aktif',
      pihakPertama: {
        nama: ksFormatted.includes('TRI KURNIAWATI') ? ksFormatted : 'TRI KURNIAWATI, M.Pd.',
        nip: ksNip || '197203251997032003',
        pangkatGolongan: 'IV/b – Pembina Tk. I / Guru Madya',
        jabatan: `Kepala ${sekolahNama}`,
        unitKerja: sekolahNama,
        keteranganKuasa: `Dalam hal ini mewakili dan bertindak untuk dan atas nama ${sekolahNama}, beralamat di ${alamatSekolah}.`
      },
      pihakKedua: {
        sourceKategori: 'manual',
        nama: 'ADJIE ADITYA SANJAYA, S.Hum., M.A., Gr.',
        jenisKelamin: 'Laki - Laki',
        tempatTanggalLahir: 'Aceh Selatan, 18 Mei 1998',
        jabatan: 'Guru Kontrak Sekolah',
        alamatKtp: 'Jalan Simo Katrungan Kidul Langgar 17 Surabaya, RT.05/RW.01',
        alamatDomisili: 'Jalan Simo Katrungan Kidul Langgar 17 Surabaya, RT.05/RW.01',
        noHp: '081330683678'
      },
      teksPembukaParaPihak: DEFAULT_KONTRAK_PEMBUKA,
      pasalList: buildDefaultKontrakPasalList({
        tahunAnggaran: 2026,
        masaMulai: '2026-01-01',
        masaSelesai: '2026-12-31',
        potonganHarianLabel: '100 rb / hari',
        namaSekolah: sekolahNama
      }),
      teksPenutup: DEFAULT_KONTRAK_PENUTUP,
      kotaTtd: profile?.kota || 'Surabaya',
      tanggalTtd: '2025-12-17',
      tampilkanMeterai: true,
      labelMeterai: 'Meterai Tempel\nRp. 10.000',
      tampilkanTtdStempelKs: false,
      tampilkanTtdSaksi: false,
      saksi1: {
        nama: 'DWI WAHYU BUDIONO, S.Sos.',
        nip: '198009092014121003',
        jabatan: 'Koordinator Tata Usaha'
      },
      tampilkanSaksi2: false,
      tembusanList: [...DEFAULT_KONTRAK_TEMBUSAN],
      modeHalaman: 'dua_halaman_presisi',
      recordedToSuratKeluar: false,
      catatanInternal: 'Kontrak Guru Kontrak Sekolah Tahun Anggaran 2026',
      updatedAt: new Date().toISOString()
    }
  ];
};

export const buildBlankKontrakRecord = (
  profile: SchoolProfile,
  person?: (Guru | Tendik) & { _category?: 'guru' | 'tendik' },
  existingSample?: KontrakKerjaRecord
): KontrakKerjaRecord => {
  const base = existingSample || createInitialKontrakKerjaRecords(profile)[0];
  const nowYear = new Date().getFullYear();
  const targetYear = base.tahunAnggaran || nowYear;
  const isoToday = new Date().toISOString().slice(0, 10);
  const alamat = person ? formatAlamatDapodik(person) : '';
  const defaultJabatan =
    person?._category === 'tendik'
      ? person.jabatan || 'Tenaga Kependidikan Kontrak Sekolah'
      : 'Guru Kontrak Sekolah';

  return {
    ...base,
    id: `pkwt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    nomorKontrak: '',
    hari: getNamaHariFromIsoDate(isoToday),
    tanggalPembuatan: isoToday,
    tanggalTtd: isoToday,
    status: 'Draf',
    pihakKedua: person
      ? {
          sourceGtkId: person.id,
          sourceKategori: person._category || 'guru',
          nama: formatNamaGelarTu(person.nama, person.gelar),
          jenisKelamin: formatJenisKelaminKontrak(person.jenisKelamin),
          tempatTanggalLahir: formatPegawaiTempatTanggalLahir(person),
          jabatan: defaultJabatan,
          alamatKtp: alamat || '-',
          alamatDomisili: alamat || '-',
          noHp: person.noHp || person.hp || person.telepon || '-'
        }
      : {
          sourceKategori: 'manual',
          nama: '',
          jenisKelamin: 'Laki - Laki',
          tempatTanggalLahir: '',
          jabatan: 'Guru Kontrak Sekolah',
          alamatKtp: '',
          alamatDomisili: '',
          noHp: ''
        },
    pasalList: buildDefaultKontrakPasalList({
      tahunAnggaran: targetYear,
      masaMulai: base.masaMulai,
      masaSelesai: base.masaSelesai,
      potonganHarianLabel: base.potonganHarianLabel,
      namaSekolah: profile.namaSekolah
    }),
    recordedToSuratKeluar: false,
    updatedAt: new Date().toISOString()
  };
};

export const applyGtkToPihakKedua = (
  person: Guru | Tendik,
  category: 'guru' | 'tendik'
) => {
  const alamat = formatAlamatDapodik(person);
  return {
    sourceGtkId: person.id,
    sourceKategori: category,
    nama: formatNamaGelarTu(person.nama, person.gelar),
    jenisKelamin: formatJenisKelaminKontrak(person.jenisKelamin),
    tempatTanggalLahir: formatPegawaiTempatTanggalLahir(person),
    jabatan:
      category === 'tendik'
        ? person.jabatan || 'Tenaga Kependidikan Kontrak Sekolah'
        : 'Guru Kontrak Sekolah',
    alamatKtp: alamat || '-',
    alamatDomisili: alamat || '-',
    noHp: person.noHp || person.hp || person.telepon || '-'
  };
};
