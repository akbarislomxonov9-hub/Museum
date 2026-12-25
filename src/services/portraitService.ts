import { PEOPLE, type PersonItem } from '../data/people';
import { PORTRAIT_URLS } from '../data/portraitUrls';

export function getPortraitUrl(personId: number): string {
  return PORTRAIT_URLS[personId] || '';
}

export function getPortraitFallbackUrl(url: string): string | null {
  if (url.includes('thumb.wikimedia.org/')) {
    return url.replace('thumb.wikimedia.org/', 'upload.wikimedia.org/');
  }
  if (url.includes('upload.wikimedia.org/')) {
    return url.replace('upload.wikimedia.org/', 'thumb.wikimedia.org/');
  }
  return null;
}

export function getCachedPortrait(wikiTitle: string): string | undefined {
  const person = PEOPLE.find((p) => p.wikiTitle === wikiTitle);
  return person ? PORTRAIT_URLS[person.id] : undefined;
}

// Compute crisp monogram initials
export function getInitials(name: string): string {
  const parts = name
    .replace(/[()]/g, '')
    .split(/[\s-]+/)
    .filter((p) => p.length > 0 && !/^(al|ibn|van|de|da|la|el|bin|abu)$/i.test(p));
  if (parts.length === 0) return name.slice(0, 2).toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// Paint a refined museum-grade portrait placeholder canvas while the real photo streams in
export function drawFallbackPortraitCanvas(
  canvas: HTMLCanvasElement,
  person: PersonItem,
): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const bg = ctx.createRadialGradient(w * 0.5, h * 0.36, w * 0.08, w * 0.5, h * 0.5, h * 0.65);
  bg.addColorStop(0, person.accent);
  bg.addColorStop(0.55, '#2b2530');
  bg.addColorStop(1, '#16131a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(242, 236, 226, 0.22)';
  ctx.lineWidth = Math.max(2, w * 0.008);
  const pad = w * 0.06;
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

  const initials = getInitials(person.name);
  ctx.fillStyle = 'rgba(242, 236, 226, 0.88)';
  ctx.font = `500 ${Math.round(w * 0.24)}px "Newsreader", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, w * 0.5, h * 0.44);

  ctx.fillStyle = 'rgba(242, 236, 226, 0.65)';
  ctx.font = `400 ${Math.round(w * 0.052)}px "DM Mono", ui-monospace, monospace`;
  ctx.fillText(person.years, w * 0.5, h * 0.84);
}

// Draw a loaded HTMLImageElement into a portrait canvas with object-fit: cover top-biased framing
export function drawImageCoverToCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
): void {
  const cw = canvas.width;
  const ch = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;

  const canvasRatio = cw / ch;
  const imgRatio = iw / ih;

  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;

  if (imgRatio > canvasRatio) {
    sw = ih * canvasRatio;
    sx = (iw - sw) * 0.5;
  } else {
    sh = iw / canvasRatio;
    sy = (ih - sh) * 0.16;
  }

  ctx.clearRect(0, 0, cw, ch);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);

  const v = ctx.createRadialGradient(cw * 0.5, ch * 0.45, cw * 0.25, cw * 0.5, ch * 0.5, ch * 0.72);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(18,14,20,0.28)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, cw, ch);
}
