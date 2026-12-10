import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild
} from '@angular/core';
import type * as Leaflet from 'leaflet';
import type { CarPreview, MapPoint } from './ruta-habana';

@Component({
  selector: 'app-route-preview-map',
  standalone: true,
  template: `
    <div #canvas class="canvas" role="region" aria-label="Mapa con el origen, el destino y la ruta prevista"></div>
    @if (unavailable) {
      <p role="status">No se pudo cargar el fondo del mapa. Las direcciones siguen disponibles.</p>
    }
    @if (picking) {
      <button type="button" (click)="pickCenter()" [disabled]="!ready">Elegir centro del mapa</button>
    } @else {
      <button type="button" (click)="fit()" [disabled]="!ready">Centrar trayecto</button>
    }
  `,
  styles: [
    `
      .canvas {
        width: 100%;
        height: clamp(13rem, 40vw, 20rem);
        border-radius: 0.65rem;
        overflow: hidden;
        background: #e7eee9;
        z-index: 0;
      }
      :host(.picking) .canvas {
        cursor: crosshair;
      }
      button {
        margin-top: 0.4rem;
        min-height: 44px;
        color: inherit;
        background: transparent;
        text-decoration: underline;
        cursor: pointer;
      }
    `
  ]
})
export class RoutePreviewMapComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() pickup: MapPoint | null = null;
  @Input() destination: MapPoint | null = null;
  @Input() preview: CarPreview | null = null;
  @Input() picking = false;
  @Output() pointPicked = new EventEmitter<MapPoint>();
  @ViewChild('canvas', { static: true }) canvas!: ElementRef<HTMLDivElement>;
  unavailable = false;
  ready = false;
  private dead = false;
  private L?: typeof Leaflet;
  private map?: Leaflet.Map;
  private overlay?: Leaflet.LayerGroup;
  private observer?: ResizeObserver;

  async ngAfterViewInit(): Promise<void> {
    try {
      const leaf = await import('leaflet');
      const L = typeof leaf.map === 'function' ? leaf : leaf.default;
      if (this.dead) return;
      this.L = L;
      this.map = L.map(this.canvas.nativeElement, { center: [23.12, -82.39], zoom: 12, scrollWheelZoom: false });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19
      })
        .on('tileerror', () => {
          this.unavailable = true;
        })
        .addTo(this.map);
      this.map.on('click', event => {
        if (this.picking) this.pointPicked.emit({ lat: event.latlng.lat, lng: event.latlng.lng });
      });
      this.overlay = L.layerGroup().addTo(this.map);
      this.observer = new ResizeObserver(() => this.map?.invalidateSize({ pan: false }));
      this.observer.observe(this.canvas.nativeElement);
      this.ready = true;
      this.render();
    } catch {
      this.unavailable = true;
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if ('pickup' in changes || 'destination' in changes || 'preview' in changes) this.render();
  }
  ngOnDestroy(): void {
    this.dead = true;
    this.observer?.disconnect();
    this.map?.remove();
  }

  pickCenter(): void {
    const point = this.map?.getCenter();
    if (point && this.picking) this.pointPicked.emit({ lat: point.lat, lng: point.lng });
  }

  fit(): void {
    if (!this.L || !this.map) return;
    const points: Leaflet.LatLngTuple[] = [...(this.preview?.line ?? [])];
    for (const point of [this.pickup, this.destination]) if (point) points.push([point.lat, point.lng]);
    if (points.length === 1) this.map.setView(points[0], 16, { animate: false });
    if (points.length > 1)
      this.map.fitBounds(this.L.latLngBounds(points), { padding: [22, 22], maxZoom: 17, animate: false });
  }

  private render(): void {
    if (!this.L || !this.overlay) return;
    this.overlay.clearLayers();
    if (this.preview) this.L.polyline(this.preview.line, { weight: 5, color: '#284dcb' }).addTo(this.overlay);
    for (const [point, label, color] of [
      [this.pickup, 'A · Origen', '#087360'],
      [this.destination, 'B · Destino', '#5539b2']
    ] as const) {
      if (point)
        this.L.circleMarker([point.lat, point.lng], {
          radius: 8,
          color: '#fff',
          weight: 2,
          fillOpacity: 1,
          fillColor: color
        })
          .bindTooltip(label)
          .addTo(this.overlay);
    }
    this.fit();
  }
}
