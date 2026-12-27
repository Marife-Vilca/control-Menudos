import { Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { recordarRuta } from './core/ultima-ruta';
import { AppInstalarComponent } from './shared/components/app-instalar.component';
import { AvisosComponent } from './shared/components/avisos.component';

@Component({
  imports: [RouterOutlet, AppInstalarComponent, AvisosComponent],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  constructor() {
    inject(Router).events
      .pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe((e) => recordarRuta(e.urlAfterRedirects));
  }
}
