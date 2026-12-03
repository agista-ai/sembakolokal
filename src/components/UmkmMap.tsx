import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { UmkmItem } from '../types';
import { formatJarak } from '../types';

interface UmkmMapProps {
  stores: UmkmItem[];
  selectedId: number | null;
  userPoint: { lat: number; lng: number } | null;
  pickMode: boolean;
  onSelectStore: (store: UmkmItem) => void;
  onPickPoint: (lat: number, lng: number) => void;
}

function createStoreIcon(isSelected: boolean, isOpen: boolean): L.DivIcon {
  const fill = isSelected ? '#112A1B' : isOpen ? '#76D347' : '#8CA394';
  const stroke = isSelected ? '#9AE66E' : '#112A1B';
  const size = isSelected ? 42 : 34;

  return L.divIcon({
    className: 'umkm-pin-wrapper',
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size + 4],
    html: `
      <svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M18 3C11.3726 3 6 8.37258 6 15C6 23.25 18 33 18 33C18 33 30 23.25 30 15C30 8.37258 24.6274 3 18 3Z" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>
        <circle cx="18" cy="14.5" r="5" fill="#FFFFFF"/>
      </svg>
    `,
  });
}

function createUserIcon(): L.DivIcon {
  return L.divIcon({
    className: 'umkm-pin-wrapper',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `
      <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="14" cy="14" r="12" fill="#236B1A" fill-opacity="0.22"/>
        <circle cx="14" cy="14" r="7" fill="#236B1A" stroke="#FFFFFF" stroke-width="3"/>
      </svg>
    `,
  });
}

function buildSafePopupNode(store: UmkmItem): HTMLElement {
  const container = document.createElement('div');
  container.style.minWidth = '210px';

  const title = document.createElement('p');
  title.textContent = store.nama_umkm;
  title.style.fontWeight = '700';
  title.style.fontSize = '16px';
  title.style.margin = '0 0 4px 0';
  title.style.color = '#112A1B';

  const meta = document.createElement('p');
  meta.textContent = `${store.nama_kategori} · Kec. ${store.nama_kecamatan}`;
  meta.style.fontSize = '13px';
  meta.style.margin = '0 0 6px 0';
  meta.style.color = '#42604D';

  const hours = document.createElement('p');
  hours.textContent = `${store.status_buka ? 'Buka' : 'Tutup'} · ${store.jam_operasional}`;
  hours.style.fontSize = '13px';
  hours.style.fontWeight = '600';
  hours.style.margin = '0';
  hours.style.color = store.status_buka ? '#236B1A' : '#8C3B2B';

  container.appendChild(title);
  container.appendChild(meta);
  container.appendChild(hours);

  if (store.jarak_meter !== null) {
    const dist = document.createElement('p');
    dist.textContent = `Jarak: ${formatJarak(store.jarak_meter)}`;
    dist.style.fontSize = '13px';
    dist.style.fontWeight = '700';
    dist.style.margin = '4px 0 0 0';
    dist.style.color = '#112A1B';
    container.appendChild(dist);
  }

  return container;
}

export function UmkmMap({
  stores,
  selectedId,
  userPoint,
  pickMode,
  onSelectStore,
  onPickPoint,
}: UmkmMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onPickRef = useRef(onPickPoint);
  const pickModeRef = useRef(pickMode);

  onPickRef.current = onPickPoint;
  pickModeRef.current = pickMode;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [-2.0648, 106.082],
      zoom: 15,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; Kontributor OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (pickModeRef.current) {
        onPickRef.current(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.style.cursor = pickMode ? 'crosshair' : '';
  }, [pickMode]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (userPoint) {
      const userMarker = L.marker([userPoint.lat, userPoint.lng], {
        icon: createUserIcon(),
        zIndexOffset: 500,
      });
      const tip = document.createElement('span');
      tip.textContent = 'Titik Lokasi Anda';
      tip.style.fontWeight = '600';
      userMarker.bindPopup(tip);
      userMarker.addTo(group);
    }

    let selectedStore: UmkmItem | undefined;
    for (const store of stores) {
      const isSelected = store.id_umkm === selectedId;
      if (isSelected) selectedStore = store;

      const marker = L.marker([store.latitude, store.longitude], {
        icon: createStoreIcon(isSelected, store.status_buka),
        zIndexOffset: isSelected ? 400 : 100,
      });

      marker.bindPopup(buildSafePopupNode(store));
      marker.on('click', () => {
        onSelectStore(store);
      });
      marker.addTo(group);

      if (isSelected) {
        marker.openPopup();
      }
    }

    if (userPoint && selectedStore) {
      L.polyline(
        [
          [userPoint.lat, userPoint.lng],
          [selectedStore.latitude, selectedStore.longitude],
        ],
        {
          color: '#236B1A',
          weight: 3,
          dashArray: '8 8',
          opacity: 0.75,
        },
      ).addTo(group);
    }

    if (selectedStore) {
      map.panTo([selectedStore.latitude, selectedStore.longitude], { animate: true });
    }
  }, [stores, selectedId, userPoint, onSelectStore]);

  return (
    <div className="relative isolate z-0 h-full w-full overflow-hidden rounded-3xl border border-[#CBE2CB] bg-[#E9F3EA]">
      <div ref={containerRef} className="h-[460px] w-full lg:h-[620px]" />
      {pickMode && (
        <div className="pointer-events-none absolute top-4 left-1/2 z-[400] -translate-x-1/2 rounded-2xl border border-[#236B1A] bg-[#112A1B] px-5 py-2.5 text-base font-semibold text-[#9AE66E] shadow-md">
          Klik di mana saja pada peta untuk menentukan titik lokasi Anda
        </div>
      )}
    </div>
  );
}
