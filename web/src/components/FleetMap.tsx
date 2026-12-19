import L from 'leaflet';
import { useEffect, useRef } from 'react';
import { ActiveTrip, RouteItem } from '../types';

interface FleetMapProps {
  school?: { name: string; latitude: number; longitude: number } | null;
  routes?: RouteItem[];
  trips?: ActiveTrip[];
  liveLocations?: Record<string, { lat: number; lng: number; speedKmh?: number; routeDeviation?: boolean; lastLocationAt?: string }>;
  heightClass?: string;
}

export function FleetMap({
  school,
  routes = [],
  trips = [],
  liveLocations = {},
  heightClass = 'h-[440px]',
}: FleetMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const centerLat = school?.latitude ?? 23.0365;
    const centerLng = school?.longitude ?? 72.528;
    const map = L.map(containerRef.current, {
      center: [centerLat, centerLng],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;
    layerGroupRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [school?.latitude, school?.longitude]);

  useEffect(() => {
    const group = layerGroupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;

    group.clearLayers();
    const boundsPoints: L.LatLngExpression[] = [];

    if (school) {
      boundsPoints.push([school.latitude, school.longitude]);
      const schoolIcon = L.divIcon({
        className: 'custom-school-pin',
        html: `<div style="background:#0f766e;color:#fff;padding:4px 8px;border-radius:999px;font-weight:700;font-size:11px;white-space:nowrap;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);">🏫 ${school.name}</div>`,
        iconSize: [140, 26],
        iconAnchor: [70, 13],
      });
      L.marker([school.latitude, school.longitude], { icon: schoolIcon })
        .bindPopup(`<b>${school.name}</b><br/>Campus Hub`)
        .addTo(group);
    }

    // Plot routes and stop geofences
    for (const route of routes) {
      const color = route.direction === 'MORNING' ? '#0284c7' : '#7c3aed';
      const pts: L.LatLngExpression[] = [
        [route.start_lat, route.start_lng],
        ...(route.stops || []).map((s) => [s.latitude, s.longitude] as L.LatLngExpression),
        [route.dest_lat, route.dest_lng],
      ];
      pts.forEach((p) => boundsPoints.push(p));

      L.polyline(pts, {
        color,
        weight: 3,
        opacity: 0.65,
        dashArray: route.direction === 'AFTERNOON' ? '6 6' : undefined,
      })
        .bindPopup(`<b>${route.name}</b><br/>${route.direction} · ${route.vehicle_reg || ''}`)
        .addTo(group);

      for (const stop of route.stops || []) {
        L.circle([stop.latitude, stop.longitude], {
          radius: stop.geofence_radius_m || 75,
          color,
          fillColor: color,
          fillOpacity: 0.14,
          weight: 1.5,
        })
          .bindPopup(
            `<b>Stop #${stop.stop_order}: ${stop.stop_name}</b><br/>Geofence Radius: ${stop.geofence_radius_m}m<br/>ETA: ${stop.expected_arrival_time}`,
          )
          .addTo(group);
      }
    }

    // Plot active vehicles
    for (const trip of trips) {
      const override = liveLocations[trip.id];
      const lat = override?.lat ?? trip.current_lat ?? trip.start_lat;
      const lng = override?.lng ?? trip.current_lng ?? trip.start_lng;
      if (lat == null || lng == null) continue;

      boundsPoints.push([lat, lng]);
      const isDeviation = override?.routeDeviation ?? trip.route_deviation_detected;
      const bg = trip.status !== 'IN_PROGRESS' ? '#64748b' : isDeviation ? '#e11d48' : '#2563eb';
      const busIcon = L.divIcon({
        className: 'custom-vehicle-pin',
        html: `<div style="background:${bg};color:#fff;padding:4px 9px;border-radius:999px;font-weight:700;font-size:11px;white-space:nowrap;border:2px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.35);">🚌 ${trip.registration_number}</div>`,
        iconSize: [120, 26],
        iconAnchor: [60, 13],
      });

      const speed = override?.speedKmh ?? trip.current_speed_kmh ?? 0;
      const lastUpdate = override?.lastLocationAt ?? trip.last_location_at;

      L.marker([lat, lng], { icon: busIcon })
        .bindPopup(
          `<div style="min-width:190px">
            <b>${trip.registration_number}</b> (${trip.status})<br/>
            Route: ${trip.route_name}<br/>
            Driver: ${trip.driver_name}<br/>
            Speed: ${Math.round(speed)} km/h<br/>
            ${isDeviation ? '<span style="color:#e11d48;font-weight:700">⚠ Route Deviation</span><br/>' : ''}
            ${lastUpdate ? `Updated: ${new Date(lastUpdate).toLocaleTimeString()}` : ''}
          </div>`,
        )
        .addTo(group);
    }

    if (boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36], maxZoom: 15 });
    }
  }, [school, routes, trips, liveLocations]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-xl border border-slate-200 overflow-hidden shadow-sm`}
    />
  );
}
