import { Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ActivatedRouteSnapshot, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { InsigniasService } from '../../core/insignias.service';
import { ItemMenu, SECCIONES, SeccionRol } from '../../core/navegacion';
import { Rol, otrasSecciones } from '../../core/roles';
import { IconoComponent } from '../components/icono.component';

/** Marco de cada rol: menú lateral (computadora), barra y menú inferior (celular), Salir. */
@Component({
  selector: 'app-seccion',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgTemplateOutlet, IconoComponent],
  templateUrl: './seccion.layout.html',
  styleUrl: './seccion.layout.scss',
  host: {
    '[style.--c]': 'seccion().tema.c',
    '[style.--cd]': 'seccion().tema.cd',
    '[style.--cs]': 'seccion().tema.cs',
    '[style.--ct]': 'seccion().tema.ct',
    '[style.--cta]': 'seccion().tema.cta',
    '[style.--ctb]': 'seccion().tema.ctb',
    '[style.--line]': 'seccion().tema.line',
    '[style.--line2]': 'seccion().tema.line2',
    '[style.--field]': 'seccion().tema.field',
    '[style.background]': 'seccion().tema.fondo',
  },
})
export class SeccionLayout {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  protected readonly insignias = inject(InsigniasService);

  protected readonly seccion = computed<SeccionRol>(() => SECCIONES[this.route.snapshot.data['rol'] as Rol]);
  protected readonly principales = computed(() => this.agrupar().principales);
  protected readonly grupos = computed(() => this.agrupar().grupos);
  protected readonly menuAbierto = signal(false);
  /** Camal puede ir a Mercado y volver; quien está de visita puede regresar a su sección. */
  protected readonly atajo = computed(() => {
    const propio = this.auth.rol();
    if (!propio) return null;
    if (this.seccion().rol !== propio) return { ruta: '/' + propio, texto: '← Volver a ' + SECCIONES[propio].nombre };
    // El admin ya tiene su propio panel para mirar cada rol.
    const otra = propio === 'admin' ? undefined : otrasSecciones(propio)[0];
    return otra ? { ruta: '/' + otra, texto: 'Ir a ' + SECCIONES[otra].nombre + ' →' } : null;
  });

  protected readonly tituloPagina = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.tituloActual()),
    ),
    { initialValue: this.tituloActual() },
  );

  constructor() {
    this.refrescarInsignias();
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      this.menuAbierto.set(false);
      this.refrescarInsignias();
    });
  }

  protected link(item: ItemMenu): string[] {
    return item.ruta ? ['/', this.seccion().rol, item.ruta] : ['/', this.seccion().rol];
  }

  protected insignia(item: ItemMenu): number {
    return item.insignia ? this.insignias.valores()[item.insignia] ?? 0 : 0;
  }

  async salir(): Promise<void> {
    await this.auth.salir();
    await this.router.navigate(['/login']);
  }

  private refrescarInsignias(): void {
    const claves = this.seccion().menu.map((m) => m.insignia).filter((k): k is string => !!k);
    if (claves.length) void this.insignias.refrescar(claves);
  }

  private agrupar() {
    const principales: ItemMenu[] = [];
    const grupos: { titulo: string; items: ItemMenu[] }[] = [];
    for (const item of this.seccion().menu) {
      if (!item.grupo) {
        principales.push(item);
        continue;
      }
      let g = grupos.find((x) => x.titulo === item.grupo);
      if (!g) grupos.push((g = { titulo: item.grupo, items: [] }));
      g.items.push(item);
    }
    return { principales, grupos };
  }

  private tituloActual(): string {
    let snap: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    let titulo = 'Inicio';
    while (snap) {
      if (snap.data['titulo']) titulo = snap.data['titulo'];
      snap = snap.firstChild;
    }
    return titulo;
  }
}
