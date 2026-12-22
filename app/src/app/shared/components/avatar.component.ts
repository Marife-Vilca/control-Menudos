import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Iniciales: "Don Julio" → DJ, "Noemí" → N. */
export function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');
}

// Colores suaves para clientes sin color propio (de los mockups).
const SUAVES: [string, string][] = [
  ['#DDF0FA', '#1B6A93'], ['#FBE4EE', '#A12F63'], ['#DDF3EE', '#1C7563'],
  ['#E4E8F1', '#3D4E66'], ['#F1E7DE', '#7A4B2A'], ['#ECEFD9', '#56622A'],
];

@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `{{ ini() }}`,
  host: {
    'aria-hidden': 'true',
    '[style.width.px]': 'tam()',
    '[style.height.px]': 'tam()',
    '[style.font-size.px]': 'fuente()',
    '[style.background]': 'fondo()',
    '[style.color]': 'texto()',
  },
  styles: `:host { flex: none; border-radius: 999px; font-weight: 800; display: inline-flex; align-items: center;
    justify-content: center; box-shadow: 0 0 0 2px #FFFFFF; }`,
})
export class AvatarComponent {
  readonly nombre = input.required<string>();
  /** Color fuerte (p. ej. del proveedor). Si no hay, se elige uno suave por el nombre. */
  readonly color = input<string | null | undefined>(null);
  readonly tam = input(28);

  protected readonly ini = computed(() => iniciales(this.nombre()));
  protected readonly fuente = computed(() => Math.max(11, Math.round(this.tam() / 2.8)));
  private readonly suave = computed(() => {
    let h = 0;
    for (const ch of this.nombre()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return SUAVES[h % SUAVES.length];
  });
  protected readonly fondo = computed(() =>
    this.color() ? `color-mix(in srgb, ${this.color()} 22%, #FFFFFF)` : this.suave()[0],
  );
  protected readonly texto = computed(() =>
    this.color() ? `color-mix(in srgb, ${this.color()} 70%, #000000)` : this.suave()[1],
  );
}
