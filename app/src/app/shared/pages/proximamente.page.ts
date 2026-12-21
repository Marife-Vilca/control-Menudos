import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

/** Pantalla que todavía se está armando: muestra el título y el diseño del rol. */
@Component({
  selector: 'app-proximamente',
  template: `
    <h1 class="titulo">{{ titulo }}</h1>
    <section class="tarjeta">
      <p class="vacio">Esta pantalla la estoy terminando. Ya tiene su lugar en el menú.</p>
    </section>
  `,
  host: { class: 'pantalla', role: 'main' },
})
export class ProximamentePage {
  readonly titulo = (inject(ActivatedRoute).snapshot.data['titulo'] as string) ?? '';
}
