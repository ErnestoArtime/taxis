import { Component, Input } from '@angular/core';

const paths: Record<string, string> = {
  home: 'm3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
  route: 'M6 7a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 7v6a4 4 0 0 0 4 4h4a4 4 0 0 0 0-8h-3',
  car: 'm5 6 2-3h10l2 3 2 4v8H3v-8Zm-2 5h18M7 14h1m8 0h1M5 18v3m14-3v3',
  grid: 'M3 3h7v7H3Zm11 0h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z',
  wallet: 'M20 8H5a2 2 0 0 1 0-4h13v4M3 6v13a2 2 0 0 0 2 2h15V8m0 4h-5v5h5M16 14h1',
  settings: 'M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-6 0v6',
  user: 'M16 6a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 22v-3a8 8 0 0 1 16 0v3',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-9 12a3 3 0 0 0 6 0',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'm6 6 12 12M6 18 18 6',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  pin: 'M19 9c0 5-7 12-7 12S5 14 5 9a7 7 0 0 1 14 0ZM14 9a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 6v6l4 2',
  chevron: 'm8 4 8 8-8 8',
  check: 'm5 12 4 4L19 6'
};

@Component({
  selector: 'taxi-icon',
  standalone: true,
  template:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path [attr.d]="path"/></svg>',
  styles: [
    ':host{display:inline-flex;flex-shrink:0;width:1.25rem;height:1.25rem;vertical-align:middle}svg{display:block;width:100%;height:100%}'
  ]
})
export class IconComponent {
  @Input() name = 'route';
  get path(): string {
    return paths[this.name] ?? paths['route'];
  }
}
