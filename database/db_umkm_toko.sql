-- =============================================================================
-- Basis Data Spasial UMKM & Toko Sembako Lokal (MySQL 8.4.3 / Laragon)
-- Wilayah Fokus: Desa Balunijuk, Kec. Merawang, Kab. Bangka
-- Nama Database: db_umkm_toko
-- Standar Koordinat: SRID 4326 (WGS 84 - GPS / Leaflet / Google Maps)
-- =============================================================================

CREATE DATABASE IF NOT EXISTS `db_umkm_toko`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `db_umkm_toko`;

-- -----------------------------------------------------------------------------
-- 1. Tabel Kategori UMKM
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `kategori_umkm` (
  `id_kategori` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `nama_kategori` VARCHAR(100) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_kategori`),
  UNIQUE KEY `uq_nama_kategori` (`nama_kategori`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 2. Tabel Kecamatan (Wilayah Balunijuk & Kab. Bangka)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `kecamatan` (
  `id_kecamatan` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `nama_kecamatan` VARCHAR(100) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_kecamatan`),
  UNIQUE KEY `uq_nama_kecamatan` (`nama_kecamatan`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 3. Tabel UMKM (14 Toko Sembako & Kelontong di Desa Balunijuk)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `umkm` (
  `id_umkm` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `nama_umkm` VARCHAR(150) NOT NULL,
  `id_kategori` INT UNSIGNED NOT NULL,
  `id_kecamatan` INT UNSIGNED NOT NULL,
  `pemilik` VARCHAR(120) NOT NULL,
  `no_wa` VARCHAR(25) NOT NULL,
  `jam_operasional` VARCHAR(100) NOT NULL,
  `alamat` VARCHAR(255) NOT NULL,
  `deskripsi` TEXT NOT NULL,
  `status_buka` TINYINT(1) NOT NULL DEFAULT 1,
  `lokasi` POINT NOT NULL SRID 4326,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_umkm`),
  KEY `idx_umkm_kategori` (`id_kategori`),
  KEY `idx_umkm_kecamatan` (`id_kecamatan`),
  SPATIAL INDEX `idx_umkm_lokasi` (`lokasi`),
  CONSTRAINT `fk_umkm_kategori`
    FOREIGN KEY (`id_kategori`) REFERENCES `kategori_umkm` (`id_kategori`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_umkm_kecamatan`
    FOREIGN KEY (`id_kecamatan`) REFERENCES `kecamatan` (`id_kecamatan`)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 4. Tabel Admin (Super Admin & 1 Admin Khusus per Toko)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `admin_users` (
  `id_admin` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(60) NOT NULL,
  `nama_lengkap` VARCHAR(120) NOT NULL,
  `role` ENUM('super_admin', 'store_admin') NOT NULL DEFAULT 'super_admin',
  `id_umkm` INT UNSIGNED DEFAULT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_admin`),
  UNIQUE KEY `uq_admin_username` (`username`),
  UNIQUE KEY `uq_admin_umkm` (`id_umkm`),
  CONSTRAINT `fk_admin_umkm`
    FOREIGN KEY (`id_umkm`) REFERENCES `umkm` (`id_umkm`)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 5. Tabel Chat Pembeli & Penjual (Pesan Langsung Dalam Aplikasi)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `chat_messages` (
  `id_pesan` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_umkm` INT UNSIGNED NOT NULL,
  `room_id` VARCHAR(100) NOT NULL,
  `client_msg_id` VARCHAR(80) DEFAULT NULL,
  `sender_role` ENUM('pembeli', 'penjual') NOT NULL,
  `sender_name` VARCHAR(80) NOT NULL,
  `pesan` TEXT NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_pesan`),
  KEY `idx_chat_room_created` (`room_id`, `created_at`),
  KEY `idx_chat_umkm` (`id_umkm`),
  UNIQUE KEY `uq_chat_client_msg` (`room_id`, `client_msg_id`),
  CONSTRAINT `fk_chat_umkm`
    FOREIGN KEY (`id_umkm`) REFERENCES `umkm` (`id_umkm`)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Data Awal Kategori UMKM
-- -----------------------------------------------------------------------------
INSERT INTO `kategori_umkm` (`id_kategori`, `nama_kategori`) VALUES
  (1, 'Warung Sembako'),
  (2, 'Agen Beras & Gas'),
  (3, 'Toko Kelontong 24 Jam'),
  (4, 'Pasar Segar & Sayur')
ON DUPLICATE KEY UPDATE `nama_kategori` = VALUES(`nama_kategori`);

-- -----------------------------------------------------------------------------
-- Data Awal Kecamatan di Daerah Balunijuk (Kab. Bangka)
-- -----------------------------------------------------------------------------
INSERT INTO `kecamatan` (`id_kecamatan`, `nama_kecamatan`) VALUES
  (1, 'Merawang (Desa Balunijuk)'),
  (2, 'Mendo Barat'),
  (3, 'Pemali'),
  (4, 'Sungailiat'),
  (5, 'Puding Besar')
ON DUPLICATE KEY UPDATE `nama_kecamatan` = VALUES(`nama_kecamatan`);

-- -----------------------------------------------------------------------------
-- Data Toko UMKM Sembako Khusus Wilayah Desa Balunijuk, Kec. Merawang
-- -----------------------------------------------------------------------------
INSERT INTO `umkm` (
  `id_umkm`, `nama_umkm`, `id_kategori`, `id_kecamatan`, `pemilik`,
  `no_wa`, `jam_operasional`, `alamat`, `deskripsi`, `status_buka`, `lokasi`
) VALUES
  (
    1,
    'Toko Dani Balunijuk',
    1,
    1,
    'Bapak Dani',
    '6281271001122',
    '06:00 - 21:30 WIB',
    'Jl. Raya Balunijuk RT 04, Dusun III, Desa Balunijuk, Kec. Merawang',
    'Menyediakan beras pulen, minyak goreng kemasan & curah, telur ayam, gula pasir, mie instan, serta bumbu dapur lengkap untuk warga Dusun III Balunijuk.',
    1,
    ST_GeomFromText('POINT(-2.063800 106.082100)', 4326)
  ),
  (
    2,
    'Toko Sembako Septi',
    1,
    1,
    'Ibu Septi',
    '6281373445566',
    '06:30 - 21:00 WIB',
    'Dusun I, RT/RW 002, Desa Balunijuk, Kec. Merawang',
    'Sembako harian keluarga dan anak kos sekitar Balunijuk: beras 5kg/10kg, minyak goreng, tepung terigu, kecap, kopi, dan air galon isi ulang.',
    1,
    ST_GeomFromText('POINT(-2.068100 106.079400)', 4326)
  ),
  (
    3,
    'Kedai Ucu Gerbang UBB',
    3,
    1,
    'Bang Ucu',
    '6285268112233',
    'Buka 24 Jam',
    'Dusun I, Area Gerbang Masuk Kampus Terpadu UBB, Desa Balunijuk, Kec. Merawang',
    'Toko kelontong andalan mahasiswa UBB & warga sekitar kampus: mie instan, telur, beras kemasan 1kg, galon air mineral, token listrik, dan kebutuhan harian.',
    1,
    ST_GeomFromText('POINT(-2.069500 106.077900)', 4326)
  ),
  (
    4,
    'Toko Rosidah',
    1,
    1,
    'Ibu Rosidah',
    '6281929003344',
    '06:00 - 20:30 WIB',
    'RT 005 Dusun II, Desa Balunijuk, Kec. Merawang',
    'Warung sembako warga Dusun II Balunijuk menyediakan bahan pokok harian, gula merah, garam, minyak goreng, teh, serta jajanan pasar pagi.',
    1,
    ST_GeomFromText('POINT(-2.061500 106.084800)', 4326)
  ),
  (
    5,
    'Sembako Eko Balunijuk',
    2,
    1,
    'Bapak Eko Sugiarto',
    '6281278904455',
    '07:00 - 20:00 WIB',
    'Dusun II, RT/RW 004, Jl. Raya Balunijuk, Desa Balunijuk, Kec. Merawang',
    'Agen eceran dan grosir beras karungan, tukar tabung gas LPG 3kg dan 12kg, minyak goreng jerigen, serta galon air mineral siap antar area Balunijuk.',
    1,
    ST_GeomFromText('POINT(-2.060200 106.086500)', 4326)
  ),
  (
    6,
    'Toko Kelontong Apsah',
    1,
    1,
    'Ibu Apsah',
    '6285377889900',
    '06:00 - 21:00 WIB',
    'Jl. Dusun III, Desa Balunijuk, Kec. Merawang',
    'Toko kelontong kebutuhan pokok harian warga Dusun III Balunijuk: beras, minyak goreng, gula pasir, sabun, deterjen, dan perlengkapan rumah tangga.',
    1,
    ST_GeomFromText('POINT(-2.058900 106.087900)', 4326)
  ),
  (
    7,
    'Toko Ilham Balunijuk',
    1,
    1,
    'Bapak Ilham',
    '6281288112299',
    '06:30 - 21:00 WIB',
    'Dusun I, RT 002, Desa Balunijuk, Kec. Merawang',
    'Menyediakan sembako lengkap untuk kebutuhan dapur sehari-hari, telur ayam, tepung terigu, kecap, serta gas LPG 3kg.',
    1,
    ST_GeomFromText('POINT(-2.067200 106.080300)', 4326)
  ),
  (
    8,
    'Toko Rejab',
    1,
    1,
    'Bapak Rejab',
    '6285788990011',
    '06:00 - 21:30 WIB',
    'Dusun I, Sekitar Gang Mahoni, Desa Balunijuk, Kec. Merawang',
    'Warung kelontong keluarga dan mahasiswa di sekitar Gang Mahoni menyediakan beras eceran, minyak goreng, mie instan, dan air mineral galon.',
    1,
    ST_GeomFromText('POINT(-2.066400 106.078500)', 4326)
  ),
  (
    9,
    'Perdagangan Elizah',
    3,
    1,
    'Ibu Elizah',
    '6281366778801',
    'Buka 24 Jam',
    'Dusun I, Simpang 3 Kampus UBB, Desa Balunijuk, Kec. Merawang',
    'Kios kebutuhan harian di Simpang 3 Kampus UBB: air minum, kopi, roti, telur, minyak goreng kemasan, serta sembako praktis untuk anak kos.',
    1,
    ST_GeomFromText('POINT(-2.070400 106.076400)', 4326)
  ),
  (
    10,
    'Agen Sayur & Sembako Witri',
    4,
    1,
    'Ibu Witri',
    '6285267114422',
    '05:30 - 17:00 WIB',
    'Dusun III, Desa Balunijuk, Kec. Merawang',
    'Sayuran segar pagi hari, cabai, bawang merah/putih, tempe tahu, ikan segar, santan kelapa, dan bumbu dapur untuk warga Balunijuk.',
    1,
    ST_GeomFromText('POINT(-2.057400 106.089400)', 4326)
  ),
  (
    11,
    'Toko Husni Balunijuk',
    2,
    1,
    'Bapak Husni',
    '6281990112255',
    '07:00 - 20:30 WIB',
    'Jl. Raya Balunijuk, Dusun I, Desa Balunijuk, Kec. Merawang',
    'Menyediakan beras karungan berbagai ukuran, minyak goreng, gula pasir, terigu, serta tukar tabung gas LPG 3kg dan galon isi ulang.',
    1,
    ST_GeomFromText('POINT(-2.065300 106.081100)', 4326)
  ),
  (
    12,
    'Toko Yuni',
    3,
    1,
    'Ibu Yuni',
    '6285678901122',
    '06:00 - 23:00 WIB',
    'Dusun I, Kawasan Kos Mahasiswa UBB, Desa Balunijuk, Kec. Merawang',
    'Warung kelontong ramah mahasiswa menyediakan beras kemasan 1kg-5kg, telur, minyak goreng mini, mie instan, alat mandi, dan token listrik.',
    1,
    ST_GeomFromText('POINT(-2.071200 106.078800)', 4326)
  ),
  (
    13,
    'Toko Siti Balunijuk',
    1,
    1,
    'Ibu Siti',
    '6281271223344',
    '06:30 - 20:30 WIB',
    'Jl. Desa Balunijuk, Dusun II, Desa Balunijuk, Kec. Merawang',
    'Toko sembako harian menyediakan bahan pokok rumah tangga: beras, gula merah, garam, minyak goreng, kecap, sarden, dan kebutuhan dapur.',
    1,
    ST_GeomFromText('POINT(-2.062600 106.083700)', 4326)
  ),
  (
    14,
    'Kedai Pasundan Balunijuk',
    1,
    1,
    'Kang Asep',
    '6285388997766',
    '07:00 - 21:00 WIB',
    'Dusun I, Jl. Raya Balunijuk, Desa Balunijuk, Kec. Merawang',
    'Menyediakan sembako harian, bumbu masakan Nusantara, telur, beras, minyak goreng, serta makanan ringan khas Sunda untuk warga dan mahasiswa.',
    1,
    ST_GeomFromText('POINT(-2.068800 106.076900)', 4326)
  )
ON DUPLICATE KEY UPDATE
  `nama_umkm` = VALUES(`nama_umkm`),
  `id_kecamatan` = VALUES(`id_kecamatan`),
  `alamat` = VALUES(`alamat`),
  `lokasi` = VALUES(`lokasi`);
