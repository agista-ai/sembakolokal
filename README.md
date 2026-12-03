# SembakoLokal — Direktori Geospasial UMKM Sembako Terdekat

Aplikasi web informasi lokasi toko UMKM sembako terdekat menggunakan React, Tailwind CSS, Express.js, Leaflet, dan MySQL 8.4 (tipe data spasial `POINT SRID 4326`).

## Struktur Folder
- `database/db_umkm_toko.sql` — Skema & data awal MySQL 8.4.3 (`kategori_umkm`, `kecamatan`, `umkm`, `admin_users`).
- `backend/` — API server Express.js + `mysql2` (berjalan di port `5000`).
- `frontend/` — Antarmuka React + Vite + Tailwind CSS + Leaflet (berjalan di port `5173`).

## Cara Menjalankan Secara Terpisah (2 Terminal)

### 1. Impor Database MySQL (Laragon / phpMyAdmin)
1. Jalankan MySQL di Laragon.
2. Buka phpMyAdmin atau MySQL CLI, lalu impor file `database/db_umkm_toko.sql`.

### 2. Terminal 1 — Menjalankan Back-End (`backend/`)
```bash
cd backend
cp .env.example .env
npm install
npm run dev
```
Server API Express berjalan pada `http://localhost:5000`.

### 3. Terminal 2 — Menjalankan Front-End (`frontend/`)
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Aplikasi web berjalan pada `http://localhost:5173`.
