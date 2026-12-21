/** Descarga un elemento de la pantalla como imagen PNG (para mandar el ticket por WhatsApp). */
export async function guardarComoImagen(el: HTMLElement, nombre: string): Promise<void> {
  const { toPng } = await import('html-to-image');
  const url = await toPng(el, { pixelRatio: 2, backgroundColor: '#FFFFFF' });
  const a = document.createElement('a');
  a.href = url;
  a.download = `${nombre}.png`;
  a.click();
}
