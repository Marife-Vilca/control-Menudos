import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-especial-inicio',
  template: `
    <main class="inicio">
      <header>
        <span class="badge">Especial</span>
        <button type="button" (click)="salir()">Salir</button>
      </header>
      <h1>Inicio · Especial</h1>
      <p>Pantalla en construcción.</p>
    </main>
  `,
  styles: `
    .inicio { max-width: 960px; margin: 0 auto; padding: 24px; }
    header { display: flex; justify-content: space-between; align-items: center; }
    .badge { background: #14866D; color: #fff; padding: 4px 12px; border-radius: 999px; font-weight: 700; font-size: 13px; }
    button { background: none; border: 1px solid #d8d6e3; border-radius: 10px; padding: 8px 14px; cursor: pointer; font: inherit; }
    h1 { margin: 32px 0 8px; font-size: 28px; }
    p { color: #6b6880; }
  `,
})
export class EspecialInicioPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  async salir(): Promise<void> {
    await this.auth.salir();
    await this.router.navigate(['/login']);
  }
}
