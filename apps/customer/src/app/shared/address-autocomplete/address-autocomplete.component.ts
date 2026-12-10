import { Component, Input, Output, EventEmitter, OnInit, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgIf, NgFor } from '@angular/common';
import { IonInput, IonItem, IonLabel, IonNote, IonList, IonSpinner, IonButton } from '@ionic/angular/standalone';
import { NominatimMapProvider, Place } from '@taxi/maps';

@Component({
  selector: 'app-address-autocomplete',
  standalone: true,
  imports: [FormsModule, NgIf, NgFor, IonInput, IonItem, IonLabel, IonNote, IonList, IonSpinner, IonButton],
  template: `
    <ion-item>
      <ion-input
        [label]="label"
        labelPlacement="stacked"
        [(ngModel)]="query"
        (ionInput)="onInput()"
        (ionBlur)="closeSuggestions()"
        [placeholder]="placeholder"
        autocomplete="off"
      ></ion-input>
      <ion-button
        *ngIf="searchEnabled"
        slot="end"
        fill="outline"
        (click)="searchPlaces()"
        [disabled]="loading || query.trim().length < 3"
        >Buscar dirección</ion-button
      >
    </ion-item>

    <div class="suggestions-wrapper" *ngIf="showDropdown">
      <ion-list class="suggestions-list">
        <ion-item *ngIf="loading" class="suggestion-loading">
          <ion-spinner name="crescent" slot="start"></ion-spinner>
          <ion-label>Buscando direcciones...</ion-label>
        </ion-item>

        <ion-item *ngFor="let place of suggestions" (click)="selectPlace(place)" class="suggestion-item" button>
          <ion-label>
            <p class="suggestion-address">{{ place.address }}</p>
          </ion-label>
        </ion-item>

        <ion-item
          *ngIf="!loading && suggestions.length === 0 && query.length >= 3 && !errorMsg"
          class="suggestion-empty"
        >
          <ion-label>No se encontraron direcciones</ion-label>
        </ion-item>

        <ion-item *ngIf="errorMsg" class="suggestion-error">
          <ion-note color="danger">{{ errorMsg }}</ion-note>
        </ion-item>
      </ion-list>
    </div>
  `,
  styles: [
    `
      .suggestions-wrapper {
        position: relative;
        z-index: var(--z-raised);
      }

      .suggestions-list {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        max-height: 280px;
        overflow-y: auto;
        border: 1px solid var(--ion-color-light-shade);
        border-radius: 8px;
        box-shadow: var(--shadow-panel);
        background: var(--ion-background-color);
      }

      .suggestion-address {
        white-space: normal;
        overflow: hidden;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        font-size: 14px;
        line-height: 1.4;
      }

      .suggestion-loading,
      .suggestion-empty {
        --min-height: 48px;
      }

      .suggestion-error {
        --min-height: 48px;
        --inner-padding-end: 0;
      }
    `
  ]
})
export class AddressAutocompleteComponent implements OnInit, OnDestroy {
  @Input() label = '';
  @Input() placeholder = '';
  @Input() set selectedAddress(value: string) {
    if (value !== this.query) this.query = value;
  }
  @Output() placeSelected = new EventEmitter<Place>();
  @Output() addressChanged = new EventEmitter<string>();

  private mapsProvider = new NominatimMapProvider();
  searchEnabled = !!(globalThis as typeof globalThis & { __TAXI_CONFIG__?: { geocoderUrl?: string } }).__TAXI_CONFIG__
    ?.geocoderUrl;

  query = '';
  suggestions: Place[] = [];
  loading = false;
  errorMsg = '';
  showDropdown = false;

  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private destroy = false;
  private requestVersion = 0;

  ngOnInit(): void {
    this.showDropdown = false;
  }

  ngOnDestroy(): void {
    this.destroy = true;
    this.requestVersion += 1;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  onInput(): void {
    this.requestVersion += 1;
    this.addressChanged.emit(this.query);
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }

    if (this.query.length < 3) {
      this.showDropdown = false;
      this.suggestions = [];
      this.errorMsg = '';
      this.loading = false;
      return;
    }

    this.loading = false;
    this.showDropdown = false;
    this.suggestions = [];
  }

  searchPlaces(): void {
    this.showDropdown = true;
    void this.fetchSuggestions();
  }

  private async fetchSuggestions(): Promise<void> {
    if (this.destroy) return;
    const version = this.requestVersion;
    const query = this.query;

    this.loading = true;
    this.errorMsg = '';

    try {
      const results = await this.mapsProvider.autocomplete(query);
      if (this.destroy || version !== this.requestVersion) return;
      this.suggestions = results;
      this.showDropdown = results.length > 0 || this.query.length >= 3;
    } catch (err) {
      if (this.destroy || version !== this.requestVersion) return;
      this.errorMsg = err instanceof Error ? err.message : 'Error al buscar direcciones';
      this.suggestions = [];
      this.showDropdown = true;
    } finally {
      if (!this.destroy && version === this.requestVersion) {
        this.loading = false;
      }
    }
  }

  selectPlace(place: Place): void {
    this.requestVersion += 1;
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.query = place.address;
    this.showDropdown = false;
    this.suggestions = [];
    this.placeSelected.emit(place);
  }

  closeSuggestions(): void {
    setTimeout(() => {
      if (!this.destroy) this.showDropdown = false;
    }, 200);
  }
}
