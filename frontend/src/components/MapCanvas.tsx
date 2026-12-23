'use client';

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { LocationPoint, NearbyDriver } from '@/lib/types';

interface MapCanvasProps {
  pickup?: LocationPoint | null;
  dropoff?: LocationPoint | null;
  stops?: LocationPoint[];
  driverLocation?: { lat: number; lng: number } | null;
  nearbyDrivers?: NearbyDriver[];
  onMapClick?: (lat: number, lng: number) => void;
  pickModeLabel?: string;
  heightClass?: string;
}

export default function MapCanvas({
  pickup,
  dropoff,
  stops = [],
  driverLocation,
  nearbyDrivers = [],
  onMapClick,
  pickModeLabel,
  heightClass = 'h-[520px] lg:h-[calc(100vh-88px)]',
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const driverMarkerRef = useRef<L.Marker | null>(null);
  const onMapClickRef = useRef(onMapClick);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [12.9716, 77.6066],
      zoom: 12,
      zoomControl: false,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 19,
    }).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    map.on('click', (e: L.LeafletMouseEvent) => {
      if (onMapClickRef.current) {
        onMapClickRef.current(e.latlng.lat, e.latlng.lng);
      }
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      driverMarkerRef.current = null;
    };
  }, []);

  // Update markers and route line when pickup/dropoff/stops/nearbyDrivers change
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints: L.LatLngExpression[] = [];

    // Nearby drivers
    nearbyDrivers
      .filter((d) => d.isOnline)
      .forEach((d) => {
        const icon = L.divIcon({
          className: '',
          html: `<div style="width:30px;height:30px;border-radius:999px;background:#0b0f19;border:2px solid #fff;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(0,0,0,0.28);font-size:14px;">🚗</div>`,
          iconSize: [30, 30],
          iconAnchor: [15, 15],
        });
        L.marker([d.currentLat, d.currentLng], { icon })
          .bindPopup(
            `<div style="min-width:140px;"><strong>${d.name}</strong><br/><span style="font-size:12px;color:#475569;">${d.vehicleMake} ${d.vehicleModel}</span><br/><span style="font-size:12px;color:#059669;font-weight:700;">★ ${d.ratingAvg.toFixed(1)} • ${d.plateNumber}</span></div>`
          )
          .addTo(group);
      });

    // Pickup marker
    if (pickup?.lat && pickup?.lng) {
      const icon = L.divIcon({
        className: '',
        html: `<div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
          <span class="cab-pulse" style="position:absolute;inset:0;border-radius:999px;background:rgba(16,185,129,0.45);"></span>
          <span style="width:14px;height:14px;border-radius:999px;background:#10b981;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></span>
        </div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      L.marker([pickup.lat, pickup.lng], { icon })
        .bindPopup(`<strong>Pickup</strong><br/>${pickup.address}`)
        .addTo(group);
      boundsPoints.push([pickup.lat, pickup.lng]);
    }

    // Stops markers
    stops.forEach((s, idx) => {
      if (!s?.lat || !s?.lng) return;
      const icon = L.divIcon({
        className: '',
        html: `<div style="width:24px;height:24px;border-radius:999px;background:#f59e0b;color:#fff;border:2.5px solid #fff;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;box-shadow:0 2px 8px rgba(0,0,0,0.3);">${idx + 1}</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      L.marker([s.lat, s.lng], { icon })
        .bindPopup(`<strong>Stop ${idx + 1}</strong><br/>${s.address}`)
        .addTo(group);
      boundsPoints.push([s.lat, s.lng]);
    });

    // Dropoff marker
    if (dropoff?.lat && dropoff?.lng) {
      const icon = L.divIcon({
        className: '',
        html: `<div style="width:22px;height:22px;border-radius:6px;background:#0b0f19;border:3px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;">
          <div style="width:6px;height:6px;background:#10b981;border-radius:1px;"></div>
        </div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });
      L.marker([dropoff.lat, dropoff.lng], { icon })
        .bindPopup(`<strong>Drop-off</strong><br/>${dropoff.address}`)
        .addTo(group);
      boundsPoints.push([dropoff.lat, dropoff.lng]);
    }

    // Route polyline
    if (boundsPoints.length >= 2) {
      // Soft halo
      L.polyline(boundsPoints, {
        color: '#10b981',
        weight: 8,
        opacity: 0.18,
        lineJoin: 'round',
      }).addTo(group);
      // Main line
      L.polyline(boundsPoints, {
        color: '#0b0f19',
        weight: 4,
        opacity: 0.9,
        dashArray: stops.length > 0 ? '8 6' : undefined,
        lineJoin: 'round',
      }).addTo(group);

      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [60, 60], maxZoom: 14 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 13);
    }
  }, [pickup, dropoff, stops, nearbyDrivers]);

  // Smoothly update active live driver marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!driverLocation?.lat || !driverLocation?.lng) {
      if (driverMarkerRef.current) {
        driverMarkerRef.current.remove();
        driverMarkerRef.current = null;
      }
      return;
    }

    const icon = L.divIcon({
      className: '',
      html: `<div style="position:relative;width:42px;height:42px;display:flex;align-items:center;justify-content:center;">
        <span class="cab-pulse" style="position:absolute;inset:0;border-radius:999px;background:rgba(16,185,129,0.5);"></span>
        <div style="width:34px;height:34px;border-radius:999px;background:#10b981;border:3px solid #0b0f19;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 16px rgba(0,0,0,0.35);font-size:17px;">🚖</div>
      </div>`,
      iconSize: [42, 42],
      iconAnchor: [21, 21],
    });

    if (driverMarkerRef.current) {
      driverMarkerRef.current.setLatLng([driverLocation.lat, driverLocation.lng]);
    } else {
      driverMarkerRef.current = L.marker([driverLocation.lat, driverLocation.lng], {
        icon,
        zIndexOffset: 1000,
      })
        .bindPopup('<strong>Your Driver (Live GPS)</strong>')
        .addTo(map);
    }
  }, [driverLocation]);

  return (
    <div className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-slate-200 shadow-sm`}>
      <div ref={containerRef} className="w-full h-full" />
      {pickModeLabel && (
        <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-[400] rounded-full bg-slate-950/90 px-4 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-sm border border-emerald-500/50">
          📍 Click anywhere on the map to set <span className="text-emerald-400">{pickModeLabel}</span>
        </div>
      )}
    </div>
  );
}
