export async function makeLogo(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 8_000_000
  )
    throw Error("Elige una imagen JPG, PNG o WebP de hasta 8 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    const c = document.createElement("canvas"),
      ratio = Math.min(1, 240 / Math.max(bitmap.width, bitmap.height));
    c.width = Math.max(1, Math.round(bitmap.width * ratio));
    c.height = Math.max(1, Math.round(bitmap.height * ratio));
    c.getContext("2d")!.drawImage(bitmap, 0, 0, c.width, c.height);
    const logo = c.toDataURL("image/webp", 0.82);
    if (logo.length > 64000)
      throw Error(
        "La imagen es demasiado compleja. Prueba con un logotipo más pequeño.",
      );
    return logo;
  } finally {
    bitmap.close();
  }
}
