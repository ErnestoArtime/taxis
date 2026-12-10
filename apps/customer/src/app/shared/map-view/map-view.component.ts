import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, ViewChild } from '@angular/core';
import { NgIf } from '@angular/common';
import type * as Leaflet from 'leaflet';
import type { Coordinates } from '@taxi/maps';
import { NominatimMapProvider } from '@taxi/maps';

@Component({
  selector: 'app-map-view',
  standalone: true,
  imports: [NgIf],
  template: '<div #mapContainer class="map-container"></div><p *ngIf="error" role="status">{{error}}</p>',
  styles: ['.map-container{width:100%;height:100%;min-height:220px;border-radius:8px}p{font-size:12px;color:#70562b}']
})
export class MapViewComponent implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('mapContainer', { static: true }) container!: ElementRef<HTMLDivElement>;
  @Input() originAddress = '';
  @Input() destinationAddress = '';
  @Input() originCoords: Coordinates | null = null;
  @Input() destinationCoords: Coordinates | null = null;
  @Input() driverCoords: Coordinates | null = null;
  @Input() interactive = true;
  @Input() zoom = 14;
  error = '';
  private L: typeof Leaflet | null = null;
  private map: Leaflet.Map | null = null;
  private markers: Leaflet.LayerGroup | null = null;
  private route: Leaflet.Polyline | null = null;
  private provider = new NominatimMapProvider();
  private dead = false;
  private routeKey = '';
  private resize?: ResizeObserver;
  async ngAfterViewInit(): Promise<void> {
    try {
      this.L = await import('leaflet');
      if (this.dead) return;
      const c = this.originCoords ?? this.driverCoords ?? { lat: 23.1136, lng: -82.3666 };
      this.map = this.L.map(this.container.nativeElement, {
        center: [c.lat, c.lng],
        zoom: this.zoom,
        zoomControl: this.interactive,
        dragging: this.interactive,
        scrollWheelZoom: this.interactive
      });
      this.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19
      }).addTo(this.map);
      this.markers = this.L.layerGroup().addTo(this.map);
      this.resize = new ResizeObserver(() => this.map?.invalidateSize());
      this.resize.observe(this.container.nativeElement);
      this.render();
    } catch {
      this.error = 'El mapa no está disponible. Las direcciones del viaje siguen visibles.';
    }
  }
  ngOnChanges(): void {
    this.render();
  }
  ngOnDestroy(): void {
    this.dead = true;
    this.resize?.disconnect();
    this.map?.remove();
    this.map = null;
  }
  private render(): void {
    if (!this.L || !this.map || !this.markers) return;
    this.markers.clearLayers();
    const points: Leaflet.LatLngTuple[] = [];
    for (const [point, label, color] of [
      [this.originCoords, 'Salida', '#0f766e'],
      [this.destinationCoords, 'Destino', '#4f46e5'],
      [this.driverCoords, 'Chofer', '#d97706']
    ] as const) {
      if (!point) continue;
      const p: Leaflet.LatLngTuple = [point.lat, point.lng];
      points.push(p);
      const icon = this.L.divIcon({
        className: 'taxi-marker',
        html:
          '<span style="background:' +
          color +
          ';color:white;padding:5px 9px;border-radius:5px;font:600 12px sans-serif;white-space:nowrap">' +
          label +
          '</span>',
        iconSize: [70, 26],
        iconAnchor: [35, 13]
      });
      this.L.marker(p, { icon }).addTo(this.markers);
    }
    const key = JSON.stringify([this.originCoords, this.destinationCoords]);
    if (key !== this.routeKey) {
      this.routeKey = key;
      if (points.length > 1) this.map.fitBounds(this.L.latLngBounds(points).pad(0.15));
      else if (points[0]) this.map.setView(points[0], this.zoom);
      if (this.route) {
        this.route.remove();
        this.route = null;
      }
      if (this.originCoords && this.destinationCoords)
        void this.drawRoute(this.originCoords, this.destinationCoords, key);
    }
  }
  private async drawRoute(origin: Coordinates, destination: Coordinates, key: string): Promise<void> {
    try {
      const route = await this.provider.getRoute({ origin, destination });
      if (this.dead || key !== this.routeKey || !this.L || !this.map || !route?.polyline) return;
      const geo = JSON.parse(route.polyline) as { coordinates?: Array<[number, number]> };
      if (geo.coordinates)
        this.route = this.L.polyline(
          geo.coordinates.map(([lng, lat]) => [lat, lng]),
          { color: '#4f46e5', weight: 4 }
        ).addTo(this.map);
    } catch {
      /* Route calculation is optional; endpoints and driver remain visible. */
    }
  }
}
