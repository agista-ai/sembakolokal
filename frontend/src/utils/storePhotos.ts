import type { UmkmItem } from '../types';

export interface StorePhotoMatch {
  src: string;
  alt: string;
  caption: string;
  imageClass: string;
  frameClass: string;
  availableItems: string[];
}

interface PhotoProfile {
  id: string;
  src: string;
  caption: string;
  imageClass: string;
  categoryHints: string[];
  keywords: Array<{ term: string; weight: number }>;
}

const PHOTO_PROFILES: PhotoProfile[] = [
  {
    id: 'witri-sayur',
    src: '/src/assets/images/category_fresh_market_1796304165218.jpg',
    caption: 'Sayuran Segar Pagi, Cabai, Bawang & Tempe Tahu',
    imageClass: 'object-center',
    categoryHints: ['sayur', 'segar'],
    keywords: [
      { term: 'witri', weight: 10 },
      { term: 'sayur', weight: 6 },
      { term: 'cabai', weight: 5 },
      { term: 'tempe', weight: 5 },
      { term: 'ikan segar', weight: 5 },
      { term: 'santan', weight: 4 },
    ],
  },
  {
    id: 'eko-agen-gas',
    src: '/src/assets/images/stok_agen_beras_gas_1796315063839.jpg',
    caption: 'Agen Beras Karungan, Gas LPG 3kg & 12kg, Jerigen & Galon',
    imageClass: 'object-center',
    categoryHints: ['agen beras'],
    keywords: [
      { term: 'eko', weight: 10 },
      { term: '12kg', weight: 6 },
      { term: 'jerigen', weight: 6 },
      { term: 'grosir', weight: 5 },
      { term: 'gas lpg', weight: 4 },
    ],
  },
  {
    id: 'husni-depot-beras',
    src: '/src/assets/images/foto_husni_karungan_terigu_1796315242408.jpg',
    caption: 'Beras Karungan Berbagai Jenis, Terigu, Gula & Tabung Gas 3kg',
    imageClass: 'object-center',
    categoryHints: [],
    keywords: [
      { term: 'husni', weight: 10 },
      { term: 'berbagai ukuran', weight: 6 },
      { term: 'terigu', weight: 3 },
      { term: 'karungan', weight: 4 },
    ],
  },
  {
    id: 'ilham-dapur-gas',
    src: '/src/assets/images/foto_ilham_dapur_gas_1796315240447.jpg',
    caption: 'Kebutuhan Dapur Lengkap, Telur Ayam, Kecap & Gas LPG 3kg',
    imageClass: 'object-center',
    categoryHints: [],
    keywords: [
      { term: 'ilham', weight: 10 },
      { term: 'kebutuhan dapur sehari-hari', weight: 6 },
      { term: 'lpg 3kg', weight: 4 },
      { term: 'telur ayam', weight: 3 },
    ],
  },
  {
    id: 'septi-galon-tepung',
    src: '/src/assets/images/foto_septi_galon_tepung_1796315239443.jpg',
    caption: 'Beras 5kg/10kg, Tepung Terigu, Kecap, Kopi & Galon Isi Ulang',
    imageClass: 'object-center',
    categoryHints: [],
    keywords: [
      { term: 'septi', weight: 10 },
      { term: '5kg/10kg', weight: 7 },
      { term: 'kopi', weight: 3 },
      { term: 'isi ulang', weight: 4 },
    ],
  },
  {
    id: 'rosidah-jajanan-pagi',
    src: '/src/assets/images/foto_rosidah_jajanan_pagi_1796315239290.jpg',
    caption: 'Jajanan Pasar Pagi, Gula Merah, Garam, Teh & Minyak Goreng',
    imageClass: 'object-center',
    categoryHints: [],
    keywords: [
      { term: 'rosidah', weight: 10 },
      { term: 'jajanan pasar', weight: 8 },
      { term: 'teh', weight: 5 },
      { term: 'gula merah', weight: 3 },
    ],
  },
  {
    id: 'rejab-eceran-gang',
    src: '/src/assets/images/foto_rejab_eceran_galon_1796315241092.jpg',
    caption: 'Beras Eceran, Minyak Goreng, Mie Instan & Air Mineral Galon',
    imageClass: 'object-center',
    categoryHints: [],
    keywords: [
      { term: 'rejab', weight: 10 },
      { term: 'beras eceran', weight: 7 },
      { term: 'gang mahoni', weight: 6 },
    ],
  },
  {
    id: 'elizah-kios-simpang',
    src: '/src/assets/images/foto_elizah_kios_simpang_1796315241242.jpg',
    caption: 'Minuman Dingin, Kopi, Roti, Telur & Sembako Praktis',
    imageClass: 'object-center',
    categoryHints: [],
    keywords: [
      { term: 'elizah', weight: 10 },
      { term: 'roti', weight: 7 },
      { term: 'simpang 3', weight: 6 },
      { term: 'air minum', weight: 5 },
    ],
  },
  {
    id: 'ucu-kelontong-24',
    src: '/src/assets/images/stok_kelontong_kos_1796315064390.jpg',
    caption: 'Mie Instan, Telur, Beras 1kg, Galon & Token Listrik 24 Jam',
    imageClass: 'object-center',
    categoryHints: ['24 jam'],
    keywords: [
      { term: 'ucu', weight: 10 },
      { term: 'gerbang', weight: 6 },
      { term: 'token listrik', weight: 4 },
      { term: 'mie instan', weight: 3 },
    ],
  },
  {
    id: 'apsah-rumah-tangga',
    src: '/src/assets/images/stok_rumah_tangga_sembako_1796315065402.jpg',
    caption: 'Beras, Minyak, Gula, Sabun, Deterjen & Kebutuhan Rumah Tangga',
    imageClass: 'object-center',
    categoryHints: [],
    keywords: [
      { term: 'apsah', weight: 10 },
      { term: 'sabun', weight: 6 },
      { term: 'deterjen', weight: 6 },
      { term: 'rumah tangga', weight: 5 },
    ],
  },
  {
    id: 'yuni-kos-alat-mandi',
    src: '/src/assets/images/stok_rumah_tangga_sembako_1796315065402.jpg',
    caption: 'Alat Mandi, Beras 1kg-5kg, Minyak Mini, Mie Instan & Token Listrik',
    imageClass: 'object-[16%_18%] scale-125',
    categoryHints: [],
    keywords: [
      { term: 'yuni', weight: 10 },
      { term: 'alat mandi', weight: 7 },
      { term: 'minyak goreng mini', weight: 7 },
      { term: '1kg-5kg', weight: 6 },
    ],
  },
  {
    id: 'siti-bumbu-sarden',
    src: '/src/assets/images/stok_bumbu_dapur_sembako_1796315063792.jpg',
    caption: 'Beras, Gula Merah, Garam, Kecap, Sarden & Bumbu Dapur',
    imageClass: 'object-center',
    categoryHints: [],
    keywords: [
      { term: 'siti', weight: 10 },
      { term: 'sarden', weight: 8 },
      { term: 'gula merah', weight: 4 },
      { term: 'kecap', weight: 3 },
    ],
  },
  {
    id: 'pasundan-warung-nusantara',
    src: '/src/assets/images/hero_tropical_warung_1796304166679.jpg',
    caption: 'Sembako Harian, Bumbu Nusantara, Telur & Camilan Khas Sunda',
    imageClass: 'object-center',
    categoryHints: [],
    keywords: [
      { term: 'pasundan', weight: 10 },
      { term: 'nusantara', weight: 8 },
      { term: 'khas sunda', weight: 8 },
      { term: 'makanan ringan', weight: 5 },
    ],
  },
  {
    id: 'dani-sembako-pokok',
    src: '/src/assets/images/category_sembako_rice_1796304165294.jpg',
    caption: 'Beras Pulen, Minyak Kemasan & Curah, Telur Ayam & Gula Pasir',
    imageClass: 'object-center',
    categoryHints: ['warung sembako'],
    keywords: [
      { term: 'dani', weight: 10 },
      { term: 'beras pulen', weight: 7 },
      { term: 'curah', weight: 6 },
      { term: 'gula pasir', weight: 3 },
    ],
  },
];

const MATERIAL_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bberas(\s+pulen|\s+karungan|\s+kemasan|\s+eceran)?\b/i, label: 'Beras' },
  { pattern: /\bminyak\s+goreng\b/i, label: 'Minyak Goreng' },
  { pattern: /\btelur(\s+ayam)?\b/i, label: 'Telur Ayam' },
  { pattern: /\bgula\s+pasir\b/i, label: 'Gula Pasir' },
  { pattern: /\bgula\s+merah\b/i, label: 'Gula Merah' },
  { pattern: /\bgaram\b/i, label: 'Garam' },
  { pattern: /\btepung\s+terigu\b/i, label: 'Tepung Terigu' },
  { pattern: /\bmie\s+instan\b/i, label: 'Mie Instan' },
  { pattern: /\bkecap\b/i, label: 'Kecap' },
  { pattern: /\bsarden\b/i, label: 'Sarden' },
  { pattern: /\bgas\s+lpg|\blpg\b|\btabung\s+gas\b/i, label: 'Gas LPG' },
  { pattern: /\bgalon\b|\bair\s+mineral\b|\bair\s+minum\b/i, label: 'Air Galon & Mineral' },
  { pattern: /\bsayur(an)?\b/i, label: 'Sayuran Segar' },
  { pattern: /\bcabai\b/i, label: 'Cabai' },
  { pattern: /\bbawang\b/i, label: 'Bawang Merah/Putih' },
  { pattern: /\btempe\b|\btahu\b/i, label: 'Tempe & Tahu' },
  { pattern: /\bikan\s+segar\b/i, label: 'Ikan Segar' },
  { pattern: /\bsantan\b/i, label: 'Santan Kelapa' },
  { pattern: /\bbumbu\b/i, label: 'Bumbu Dapur' },
  { pattern: /\bkopi\b/i, label: 'Kopi' },
  { pattern: /\bteh\b/i, label: 'Teh' },
  { pattern: /\broti\b/i, label: 'Roti' },
  { pattern: /\bsabun\b|\bdeterjen\b|\balat\s+mandi\b/i, label: 'Sabun & Alat Mandi' },
  { pattern: /\btoken\s+listrik\b/i, label: 'Token Listrik' },
  { pattern: /\bjajanan\b|\bmakanan\s+ringan\b/i, label: 'Jajanan & Snack' },
];

export function extractAvailableMaterials(deskripsi: string): string[] {
  const found: string[] = [];
  for (const item of MATERIAL_PATTERNS) {
    if (item.pattern.test(deskripsi) && !found.includes(item.label)) {
      found.push(item.label);
    }
  }
  return found.length > 0 ? found : ['Sembako Harian'];
}

function getCategoryFrameClass(categoryName: string): string {
  const lower = categoryName.toLowerCase();
  if (lower.includes('agen') || lower.includes('gas')) {
    return 'border-[#76D347]';
  }
  if (lower.includes('sayur') || lower.includes('segar')) {
    return 'border-[#236B1A]';
  }
  if (lower.includes('24 jam')) {
    return 'border-[#9AE66E]';
  }
  return 'border-[#CBE2CB]';
}

export function resolveStorePhoto(
  store: Pick<UmkmItem, 'id_umkm' | 'nama_umkm' | 'nama_kategori' | 'deskripsi' | 'alamat'>,
): StorePhotoMatch {
  const combinedText = `${store.nama_umkm} ${store.deskripsi} ${store.alamat}`.toLowerCase();
  const cat = (store.nama_kategori || '').toLowerCase();

  let bestProfile = PHOTO_PROFILES[PHOTO_PROFILES.length - 1];
  let bestScore = -1;

  for (const profile of PHOTO_PROFILES) {
    let score = 0;
    for (const hint of profile.categoryHints) {
      if (cat.includes(hint)) score += 2;
    }
    for (const kw of profile.keywords) {
      if (combinedText.includes(kw.term)) {
        score += kw.weight;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestProfile = profile;
    }
  }

  const availableItems = extractAvailableMaterials(store.deskripsi);
  const summary = availableItems.slice(0, 4).join(', ');

  return {
    src: bestProfile.src,
    caption: bestProfile.caption,
    imageClass: bestProfile.imageClass,
    frameClass: getCategoryFrameClass(store.nama_kategori),
    alt: `Foto stok ${summary} di ${store.nama_umkm}`,
    availableItems,
  };
}
