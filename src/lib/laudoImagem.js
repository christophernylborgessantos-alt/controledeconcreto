export function realcarTextoColorido(canvas) {
  const contexto = canvas.getContext('2d');
  const imagem = contexto.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < imagem.data.length; i += 4) {
    const alfa = imagem.data[i + 3] / 255;
    const tom = Math.round(Math.min(imagem.data[i], imagem.data[i + 1], imagem.data[i + 2]) * alfa + 255 * (1 - alfa));
    imagem.data[i] = tom;
    imagem.data[i + 1] = tom;
    imagem.data[i + 2] = tom;
    imagem.data[i + 3] = 255;
  }
  contexto.putImageData(imagem, 0, 0);
}
