/**
 * Achica una foto en el mismo celular antes de subirla:
 * el lado más largo queda en `maximo` píxeles y se guarda como JPEG.
 * Así una foto de 4 MB queda en unos 200–400 KB.
 */
export async function comprimirFoto(archivo: File, maximo = 1600, calidad = 0.75): Promise<Blob> {
  if (!archivo.type.startsWith('image/')) throw new Error('Elige una foto.');
  const img = await cargar(archivo);
  const escala = Math.min(1, maximo / Math.max(img.width, img.height));
  const ancho = Math.round(img.width * escala);
  const alto = Math.round(img.height * escala);
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
  const ctx = lienzo.getContext('2d');
  if (!ctx) throw new Error('No se pudo preparar la foto.');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, ancho, alto);
  ctx.drawImage(img, 0, 0, ancho, alto);
  if ('close' in img) img.close();
  return new Promise((ok, mal) =>
    lienzo.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo preparar la foto.'))), 'image/jpeg', calidad),
  );
}

/** createImageBitmap respeta la orientación del celular; si no existe, se usa <img>. */
async function cargar(archivo: File): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(archivo, { imageOrientation: 'from-image' }); } catch { /* se usa <img> */ }
  }
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new Error('No se pudo abrir la foto. Prueba con otra.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
