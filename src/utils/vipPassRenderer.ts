import QRCode from 'qrcode';
import { TicketRecord } from '../types/event';
import { formatPEN, formatTimeShort } from './eventLogic';

export async function renderQrToCanvas(
  canvas: HTMLCanvasElement,
  value: string,
  size = 220
): Promise<void> {
  await QRCode.toCanvas(canvas, value, {
    width: size,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#050507',
      light: '#FFFFFF',
    },
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawGoldenEmblemOnCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = radius / 45;
  ctx.scale(s, s);

  const goldGrad = ctx.createLinearGradient(-38, -42, 38, 42);
  goldGrad.addColorStop(0, '#F6D365');
  goldGrad.addColorStop(0.5, '#D4AF37');
  goldGrad.addColorStop(1, '#9A7817');

  const blueGrad = ctx.createLinearGradient(0, -34, 0, 34);
  blueGrad.addColorStop(0, '#00E5FF');
  blueGrad.addColorStop(1, '#0077CC');

  // Octagon
  const oct: [number, number][] = [
    [0, -45],
    [32, -32],
    [45, 0],
    [32, 32],
    [0, 45],
    [-32, 32],
    [-45, 0],
    [-32, -32],
  ];
  ctx.beginPath();
  oct.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = '#050507';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = goldGrad;
  ctx.stroke();

  // Inner blue diamond
  ctx.beginPath();
  ctx.moveTo(0, -35);
  ctx.lineTo(35, 0);
  ctx.lineTo(0, 35);
  ctx.lineTo(-35, 0);
  ctx.closePath();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = blueGrad;
  ctx.stroke();

  // Symmetrical left & right wings
  ctx.fillStyle = goldGrad;
  ctx.beginPath();
  ctx.moveTo(-27, -8);
  ctx.lineTo(-12, -20);
  ctx.lineTo(-12, -8);
  ctx.lineTo(-21, 0);
  ctx.lineTo(-12, 8);
  ctx.lineTo(-12, 20);
  ctx.lineTo(-27, 8);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(27, -8);
  ctx.lineTo(12, -20);
  ctx.lineTo(12, -8);
  ctx.lineTo(21, 0);
  ctx.lineTo(12, 8);
  ctx.lineTo(12, 20);
  ctx.lineTo(27, 8);
  ctx.closePath();
  ctx.fill();

  // Central bolt
  ctx.fillStyle = blueGrad;
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.lineTo(9, -4);
  ctx.lineTo(2, -4);
  ctx.lineTo(7, 28);
  ctx.lineTo(-9, 2);
  ctx.lineTo(-2, 2);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function loadLogoImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function renderVipPassPng(ticket: TicketRecord): Promise<string> {
  const W = 720;
  const H = 1120;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Base nocturnal canvas
  ctx.fillStyle = '#050507';
  ctx.fillRect(0, 0, W, H);

  // Subtle top radial atmosphere (gold & electric blue)
  const topGlow = ctx.createRadialGradient(W / 2, 160, 20, W / 2, 160, 360);
  topGlow.addColorStop(0, 'rgba(212, 175, 55, 0.22)');
  topGlow.addColorStop(0.55, 'rgba(0, 168, 255, 0.08)');
  topGlow.addColorStop(1, 'rgba(5, 5, 7, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, W, 560);

  // Outer VIP border card
  drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 28);
  ctx.fillStyle = '#0D0F14';
  ctx.fill();
  const borderGrad = ctx.createLinearGradient(28, 28, W - 28, H - 28);
  borderGrad.addColorStop(0, '#F6D365');
  borderGrad.addColorStop(0.5, '#00A8FF');
  borderGrad.addColorStop(1, '#D4AF37');
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = borderGrad;
  ctx.stroke();

  // Top header band
  ctx.fillStyle = '#00E5FF';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('PASE VIP DIGITAL · ACCESO OFICIAL', W / 2, 86);

  // Official Logo (cropped to emblem bounds so it renders crisp and large)
  const logoImg = await loadLogoImage('/assets/aistudio/2_15667d9b.png');
  if (logoImg && logoImg.naturalWidth > 0) {
    const sx = Math.round(logoImg.naturalWidth * 0.21);
    const sy = Math.round(logoImg.naturalHeight * 0.20);
    const sw = Math.round(logoImg.naturalWidth * 0.60);
    const sh = Math.round(logoImg.naturalHeight * 0.60);
    const drawSize = 132;
    ctx.drawImage(
      logoImg,
      sx,
      sy,
      sw,
      sh,
      W / 2 - drawSize / 2,
      106,
      drawSize,
      drawSize
    );
  } else {
    drawGoldenEmblemOnCanvas(ctx, W / 2, 178, 58);
  }

  // Brand title
  const titleGrad = ctx.createLinearGradient(160, 250, 560, 300);
  titleGrad.addColorStop(0, '#F6D365');
  titleGrad.addColorStop(0.5, '#FFFFFF');
  titleGrad.addColorStop(1, '#D4AF37');
  ctx.fillStyle = titleGrad;
  ctx.font = '800 46px "Outfit", sans-serif';
  ctx.fillText('GOLDEN ENERGY', W / 2, 294);

  ctx.fillStyle = '#9CA3AF';
  ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(ticket.eventName || 'GOLDEN ENERGY — RAVE EDITION', W / 2, 330);

  // Hairline divider
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(72, 362);
  ctx.lineTo(W - 72, 362);
  ctx.stroke();

  // Ticket Type highlight
  drawRoundedRect(ctx, 72, 390, W - 144, 78, 16);
  ctx.fillStyle = 'rgba(212, 175, 55, 0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#F6D365';
  ctx.font = '700 28px "Outfit", sans-serif';
  ctx.fillText(ticket.typeName.toUpperCase(), W / 2, 439);

  // QR Code container
  const qrBoxSize = 316;
  const qrX = (W - qrBoxSize) / 2;
  const qrY = 502;

  drawRoundedRect(ctx, qrX - 18, qrY - 18, qrBoxSize + 36, qrBoxSize + 36, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#00A8FF';
  ctx.stroke();

  const qrCanvas = document.createElement('canvas');
  await renderQrToCanvas(qrCanvas, ticket.code, qrBoxSize);
  ctx.drawImage(qrCanvas, qrX, qrY, qrBoxSize, qrBoxSize);

  // Unique Code below QR
  ctx.fillStyle = '#00E5FF';
  ctx.font = '700 34px "JetBrains Mono", monospace';
  ctx.fillText(ticket.code, W / 2, qrY + qrBoxSize + 74);

  // Attendee & Details block
  ctx.textAlign = 'left';
  const infoY = 936;
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(72, infoY - 30);
  ctx.lineTo(W - 72, infoY - 30);
  ctx.stroke();

  ctx.fillStyle = '#9CA3AF';
  ctx.font = '500 17px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('ASISTENTE', 72, infoY);
  ctx.fillText('VALOR', W - 260, infoY);

  ctx.fillStyle = '#F4F4F6';
  ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
  const safeName =
    ticket.attendeeName.length > 24
      ? `${ticket.attendeeName.slice(0, 23)}…`
      : ticket.attendeeName;
  ctx.fillText(safeName, 72, infoY + 34);

  ctx.fillStyle = '#F6D365';
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.fillText(
    ticket.price === 0 ? 'CORTESÍA' : formatPEN(ticket.price),
    W - 260,
    infoY + 34
  );

  // Combo drink / Footer meta
  ctx.textAlign = 'center';
  if (ticket.includesDrinkName) {
    ctx.fillStyle = '#00E5FF';
    ctx.font = '600 19px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      `Incluye en barra: 1x ${ticket.includesDrinkName}`,
      W / 2,
      1022
    );
  } else {
    ctx.fillStyle = '#6B7280';
    ctx.font = '500 17px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      'Presenta este código QR en puerta para validar tu ingreso',
      W / 2,
      1022
    );
  }

  ctx.fillStyle = '#6B7280';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText(
    `Caja: ${ticket.cashier} · ${ticket.paymentMethod} · ${formatTimeShort(
      ticket.issuedAt
    )}`,
    W / 2,
    1058
  );

  return canvas.toDataURL('image/png');
}
