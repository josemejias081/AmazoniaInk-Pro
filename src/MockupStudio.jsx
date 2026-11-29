import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Columns,
  Download,
  FileCheck2,
  ImagePlus,
  Palette,
  RotateCcw,
  Shirt,
  Trash2,
  Undo2,
  Upload
} from 'lucide-react';
import tshirtFrontImg from './assets/mockups/tshirt_front.jpg';
import tshirtBackImg from './assets/mockups/tshirt_back.jpg';
import hoodieFrontImg from './assets/mockups/hoodie_front.jpg';
import capFrontImg from './assets/mockups/cap_front.jpg';
import toteBagImg from './assets/mockups/tote_bag.jpg';
import bookCoverImg from './assets/mockups/book_cover.jpg';
import thermosBottleImg from './assets/mockups/thermos_bottle.jpg';
import {
  buildClientApprovalSheetMetadata,
  calculateArtworkPlacementOnProduct,
  computeCapCrownStripTransforms,
  computeCylindricalStripTransforms,
  computeMugHandle3DProjection,
  getMockupProductById,
  MOCKUP_COLOR_SWATCHES,
  MOCKUP_PRODUCTS
} from './utils/mockupEngine.js';
import { hexToRgb } from './utils/backgroundRemoval.js';

const PHOTO_ASSET_URLS = {
  'tshirt-front': tshirtFrontImg,
  'tshirt-back': tshirtBackImg,
  'hoodie-front': hoodieFrontImg,
  'cap-front': capFrontImg,
  'tote-bag': toteBagImg,
  'book-cover': bookCoverImg,
  'thermos-bottle': thermosBottleImg
};

// Caché en memoria de plantillas fotográficas procesadas (máscara + mapa de pliegues/sombras + caja delimitadora)
const processedPhotoCache = new Map();

const imageDataToCanvas = (imageData) => {
  if (!imageData) return null;
  const c = document.createElement('canvas');
  c.width = imageData.width;
  c.height = imageData.height;
  const ctx = c.getContext('2d');
  if (ctx) ctx.putImageData(imageData, 0, 0);
  return c;
};

const shadeHexColor = (hex, percent) => {
  const clean = (hex || '#18181b').replace('#', '');
  const num = parseInt(clean, 16) || 0;
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + Math.round(2.55 * percent)));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + Math.round(2.55 * percent)));
  const b = Math.min(255, Math.max(0, (num & 255) + Math.round(2.55 * percent)));
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

/**
 * Procesa una fotografía de estudio real de producto blanco sobre fondo oscuro (#111113)
 * para extraer:
 * 1. `alphaMap`: máscara suave antialias de la zona recoloreable del producto
 * 2. `lumMap`: mapa de luminancia normalizado (pliegues, costuras, textura de algodón/lona, sombras 3D)
 * 3. `bbox`: rectángulo físico real del producto dentro de la fotografía
 */
const buildPhotorealisticTemplateData = (img, productId, isCustomPhoto = false) => {
  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const w = Math.max(64, Math.round((img.naturalWidth || img.width) * scale));
  const h = Math.max(64, Math.round((img.naturalHeight || img.height) * scale));

  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = w;
  baseCanvas.height = h;
  const baseCtx = baseCanvas.getContext('2d', { willReadFrequently: true });
  baseCtx.drawImage(img, 0, 0, w, h);
  const rawData = baseCtx.getImageData(0, 0, w, h).data;

  const total = w * h;
  const alphaMap = new Uint8ClampedArray(total); // Máscara de recoloración (qué parte toma productColor)
  const cutoutAlpha = new Uint8ClampedArray(total); // Máscara de silueta real del producto (elimina el fondo y el halo gris)
  const lumMap = new Float32Array(total);

  // Medir luminancia real de las esquinas superiores del estudio para calibrar el recorte sin halo
  const cornerLums = [
    0,
    (w - 1) * 4,
    (Math.min(h - 1, 10) * w + 10) * 4,
    (Math.min(h - 1, 10) * w + Math.max(0, w - 11)) * 4
  ].map((ci) => 0.299 * rawData[ci] + 0.587 * rawData[ci + 1] + 0.114 * rawData[ci + 2]);
  const bgLum = cornerLums.reduce((a, b) => a + b, 0) / cornerLums.length;
  const edgeLow = Math.max(48, bgLum + 24);
  const edgeHigh = edgeLow + 42;

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < h; y++) {
    const ny = y / h;
    const rowOffset = y * w;
    for (let x = 0; x < w; x++) {
      const nx = x / w;
      const p = rowOffset + x;
      const idx = p * 4;
      const r = rawData[idx];
      const g = rawData[idx + 1];
      const b = rawData[idx + 2];
      const a = rawData[idx + 3];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (isCustomPhoto) {
        alphaMap[p] = a;
        cutoutAlpha[p] = a;
        lumMap[p] = Math.max(0.1, Math.min(1.12, lum / 236));
        if (a > 40) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
        continue;
      }

      // Silueta limpia del producto respecto al fondo carbón de estudio (elimina el halo gris del borde blanco)
      let silAlpha = Math.max(0, Math.min(255, Math.round(((lum - edgeLow) / (edgeHigh - edgeLow)) * 255)));
      let recolorA = silAlpha;

      // En el Termo, el tapón negro mate y el anillo metálico superior (ny < 0.254) no se recolorean,
      // pero sí se preservan dentro de la silueta del producto (cutoutAlpha)
      if (productId === 'thermos-bottle' && ny < 0.254) {
        recolorA = 0;
        const inCapZone = nx >= 0.39 && nx <= 0.61 && ny >= 0.132;
        if (inCapZone && (lum < bgLum - 6 || lum > bgLum + 14)) {
          silAlpha = 255;
        }
      }

      // En el Libro, el bloque de páginas color crema del canto derecho (nx > 0.712) mantiene su color natural
      if (productId === 'book-cover' && nx > 0.712) {
        recolorA = 0;
      }

      alphaMap[p] = recolorA;
      cutoutAlpha[p] = silAlpha;
      // En píxeles de borde semitransparentes, evitar que la luminancia oscura del fondo oscurezca/aclare artificialmente
      const safeLum = silAlpha > 0 && silAlpha < 250 ? Math.max(0.55, lum / 236) : lum / 236;
      lumMap[p] = Math.max(0.08, Math.min(1.12, safeLum));

      if (recolorA > 140) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Contracción suave de 1 px (Choke anti-halo) sobre la silueta oficial para eliminar cualquier residuo difuso en prendas negras
  if (!isCustomPhoto && productId !== 'thermos-bottle') {
    const choked = new Uint8ClampedArray(cutoutAlpha);
    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const p = row + x;
        if (cutoutAlpha[p] === 0) continue;
        const minNeighbor = Math.min(
          cutoutAlpha[p - 1],
          cutoutAlpha[p + 1],
          cutoutAlpha[p - w],
          cutoutAlpha[p + w]
        );
        if (minNeighbor < cutoutAlpha[p]) {
          choked[p] = Math.round(cutoutAlpha[p] * 0.35 + minNeighbor * 0.65);
        }
      }
    }
    cutoutAlpha.set(choked);
  }

  if (maxX <= minX || maxY <= minY) {
    minX = Math.round(w * 0.1);
    maxX = Math.round(w * 0.9);
    minY = Math.round(h * 0.1);
    maxY = Math.round(h * 0.9);
  }

  return {
    width: w,
    height: h,
    isCustomPhoto,
    rawData,
    alphaMap,
    cutoutAlpha,
    lumMap,
    bbox: {
      minX,
      minY,
      maxX,
      maxY,
      width: Math.max(10, maxX - minX),
      height: Math.max(10, maxY - minY)
    }
  };
};

// Dibuja fondos de estudio fotográficos realistas (Ciclorama, Concreto Urbano, Taller Madera, Catálogo Claro y Esmeralda)
const drawStudioBackdrop = (ctx, w, h, studioTheme = 'dark') => {
  const horizonY = h * 0.76;

  if (studioTheme === 'light') {
    // Catálogo Claro (Ciclorama infinito blanco/gris perla de e-commerce)
    const wallGrad = ctx.createRadialGradient(w * 0.5, h * 0.34, w * 0.05, w * 0.5, h * 0.45, w * 0.78);
    wallGrad.addColorStop(0, '#ffffff');
    wallGrad.addColorStop(0.65, '#f1f5f9');
    wallGrad.addColorStop(1, '#d8e0ea');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, w, h);

    const floorGrad = ctx.createLinearGradient(0, horizonY - 24, 0, h);
    floorGrad.addColorStop(0, 'rgba(148, 163, 184, 0)');
    floorGrad.addColorStop(0.35, 'rgba(148, 163, 184, 0.14)');
    floorGrad.addColorStop(1, 'rgba(100, 116, 139, 0.24)');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY - 24, w, h - horizonY + 24);
  } else if (studioTheme === 'concrete') {
    // Concreto Urbano / Galería Minimalista con haz de luz diagonal de ventana
    const wallGrad = ctx.createLinearGradient(0, 0, w, h);
    wallGrad.addColorStop(0, '#44464b');
    wallGrad.addColorStop(0.55, '#2f3136');
    wallGrad.addColorStop(1, '#1e2024');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, w, h);

    // Haz de luz natural diagonal desde arriba-izquierda
    ctx.save();
    const beamGrad = ctx.createLinearGradient(w * 0.15, 0, w * 0.78, h * 0.85);
    beamGrad.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
    beamGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.04)');
    beamGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.62, 0);
    ctx.lineTo(w * 0.92, h);
    ctx.lineTo(w * 0.22, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Superficie de piso de microcemento
    const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    floorGrad.addColorStop(0, 'rgba(15, 16, 18, 0.42)');
    floorGrad.addColorStop(0.18, 'rgba(24, 26, 30, 0.22)');
    floorGrad.addColorStop(1, 'rgba(9, 10, 12, 0.65)');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);
  } else if (studioTheme === 'warm') {
    // Taller Cálido / Mesa de Madera Nogal con luz cálida de estudio
    const wallGrad = ctx.createRadialGradient(w * 0.5, h * 0.35, w * 0.06, w * 0.5, h * 0.5, w * 0.76);
    wallGrad.addColorStop(0, '#3b312b');
    wallGrad.addColorStop(0.55, '#231d19');
    wallGrad.addColorStop(1, '#120f0d');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, w, h);

    // Superficie de mesa cálida en perspectiva
    const tableGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    tableGrad.addColorStop(0, '#2e241d');
    tableGrad.addColorStop(0.25, '#251c16');
    tableGrad.addColorStop(1, '#140f0c');
    ctx.fillStyle = tableGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    ctx.strokeStyle = 'rgba(251, 191, 36, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(w, horizonY);
    ctx.stroke();
  } else if (studioTheme === 'emerald') {
    // Estudio Marca AmazoniaInk (Ciclorama oscuro con luz de recorte esmeralda)
    const wallGrad = ctx.createRadialGradient(w * 0.5, h * 0.38, w * 0.05, w * 0.5, h * 0.5, w * 0.76);
    wallGrad.addColorStop(0, '#0f2d25');
    wallGrad.addColorStop(0.52, '#0b1b18');
    wallGrad.addColorStop(1, '#070a09');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, w, h);

    const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    floorGrad.addColorStop(0, 'rgba(16, 185, 129, 0.08)');
    floorGrad.addColorStop(1, 'rgba(4, 7, 6, 0.75)');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);
  } else {
    // Estudio Oscuro Profesional (Ciclorama gris grafito con foco cenital suave)
    const wallGrad = ctx.createRadialGradient(w * 0.5, h * 0.36, w * 0.06, w * 0.5, h * 0.5, w * 0.76);
    wallGrad.addColorStop(0, '#2a2b30');
    wallGrad.addColorStop(0.55, '#191a1e');
    wallGrad.addColorStop(1, '#0d0d10');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, w, h);

    const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    floorGrad.addColorStop(0, 'rgba(0, 0, 0, 0.32)');
    floorGrad.addColorStop(0.3, 'rgba(18, 19, 22, 0.15)');
    floorGrad.addColorStop(1, 'rgba(5, 5, 7, 0.65)');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);
  }

  // Sombra de contacto realista en la base del producto
  ctx.save();
  const shadowGrad = ctx.createRadialGradient(w * 0.5, h * 0.87, w * 0.03, w * 0.5, h * 0.87, w * 0.25);
  shadowGrad.addColorStop(0, studioTheme === 'light' ? 'rgba(15, 23, 42, 0.22)' : 'rgba(0, 0, 0, 0.55)');
  shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.87, w * 0.26, h * 0.042, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
};

/**
 * MOTOR FOTOGRÁFICO SMART-MOCKUP:
 * - Recolorea la fotografía real del producto a cualquier `productColor` conservando el 100% de las arrugas,
 *   costuras, textura de tela/lona, ojales de gorra, páginas del libro y cuello metálico del termo.
 * - Proyecta el diseño del usuario (`artCanvas`) con curvatura 3D (en Gorra, Termo o Portada de Libro) o plano (en Textil).
 * - Fusiona el mapa fotográfico real de pliegues y sombras POR ENCIMA del diseño estampado para lograr realismo fotográfico total.
 */
const renderPhotorealisticProductScene = (
  ctx,
  canvasW,
  canvasH,
  {
    template,
    productId,
    productColor,
    artCanvas,
    placement,
    finishMode,
    rotationDeg = 0,
    studioTheme = 'dark'
  }
) => {
  const { width: tw, height: th, rawData, alphaMap, lumMap, bbox } = template;

  // 1. Preparar el lienzo de estampado (`artLayer`) en las dimensiones nativas de la plantilla `tw × th`
  const artLayerCanvas = document.createElement('canvas');
  artLayerCanvas.width = tw;
  artLayerCanvas.height = th;
  const artCtx = artLayerCanvas.getContext('2d', { willReadFrequently: true });

  if (artCanvas && artCtx) {
    artCtx.save();
    artCtx.imageSmoothingEnabled = true;
    artCtx.imageSmoothingQuality = 'high';

    if (productId === 'thermos-bottle') {
      // Proyección Cilíndrica 3D sobre el cuerpo real del Termo fotográfico
      const cylRadius = bbox.width * 0.49;
      const cylCenterX = bbox.minX + bbox.width * 0.5;
      const wrapDeg = Math.max(50, Math.min(250, placement.widthRatio * 240));
      const strips = computeCylindricalStripTransforms({
        cylinderRadiusPx: cylRadius,
        artworkWidthPx: artCanvas.width,
        wrapAngleDeg: wrapDeg,
        rotationDeg,
        stripCount: 72
      });
      const artH = bbox.height * Math.min(0.84, placement.heightRatio * 0.78);
      const baseTopY = bbox.minY + (bbox.height - artH) * clamp01(placement.centerYRatio);

      strips.forEach((st) => {
        const curveY = (1 - st.verticalCurveOffsetRatio) * (cylRadius * 0.08);
        artCtx.drawImage(
          artCanvas,
          st.srcX,
          0,
          st.srcW,
          artCanvas.height,
          cylCenterX + st.destOffsetX,
          baseTopY + curveY,
          st.destW,
          artH
        );
      });
    } else if (productId === 'cap-front') {
      // Proyección con curvatura esférica/parabólica sobre la copa frontal de la Gorra fotográfica
      // En la foto de la gorra, la copa frontal va de bbox.minY a bbox.minY + bbox.height * 0.64 (debajo está la visera)
      const crownHeight = bbox.height * 0.62;
      const destW = bbox.width * Math.min(0.76, placement.widthRatio * 0.92);
      const destH = crownHeight * Math.min(0.75, placement.heightRatio * 0.85);
      const artCenterX = bbox.minX + bbox.width * placement.centerXRatio;
      const artCenterY = bbox.minY + crownHeight * Math.min(0.82, placement.centerYRatio * 1.15);

      // Recortar para que el diseño nunca invada la visera inferior de la gorra
      artCtx.beginPath();
      artCtx.rect(0, 0, tw, bbox.minY + crownHeight * 0.97);
      artCtx.clip();

      const strips = computeCapCrownStripTransforms({
        destWidthPx: destW,
        artworkWidthPx: artCanvas.width,
        archHeightPx: destH * 0.09,
        stripCount: 44
      });

      strips.forEach((st) => {
        const stripH = destH * st.scaleY;
        artCtx.drawImage(
          artCanvas,
          st.srcX,
          0,
          st.srcW,
          artCanvas.height,
          artCenterX + st.destOffsetX,
          artCenterY - stripH / 2 + st.archOffsetY,
          st.destW,
          stripH
        );
      });
    } else if (productId === 'book-cover') {
      // Proyección en perspectiva 2.5D alineada con el ángulo real de la portada del libro en la foto
      // En book_cover.jpg, el surco de bisagra izquierdo está en x ≈ minX + 0.08*bbox.width y el borde derecho de la tapa en maxX
      const coverLeft = bbox.minX + bbox.width * 0.075;
      const coverRight = bbox.maxX;
      const coverW = coverRight - coverLeft;
      const isFullCover = placement.zone.id === 'full-cover' && placement.widthRatio >= 0.82;

      const N = 48;
      for (let i = 0; i < N; i++) {
        const u0 = i / N;
        const u1 = (i + 1) / N;
        const uMid = (u0 + u1) * 0.5;
        // La portada real tiene una ligera perspectiva: el borde derecho es un 4.5% más alto que el borde del lomo izquierdo
        const topEdgeY = bbox.minY + bbox.height * (0.028 * (1 - uMid));
        const bottomEdgeY = bbox.maxY - bbox.height * (0.032 * (1 - uMid));
        const colCoverH = bottomEdgeY - topEdgeY;

        if (isFullCover) {
          const dx = coverLeft + u0 * coverW;
          const dw = (u1 - u0) * coverW + 0.6;
          artCtx.drawImage(
            artCanvas,
            u0 * artCanvas.width,
            0,
            (u1 - u0) * artCanvas.width,
            artCanvas.height,
            dx,
            topEdgeY,
            dw,
            colCoverH
          );
        } else {
          const drawW = coverW * Math.min(0.95, placement.widthRatio);
          const drawH = colCoverH * Math.min(0.95, placement.heightRatio);
          const cx = coverLeft + coverW * placement.centerXRatio;
          const cy = topEdgeY + colCoverH * placement.centerYRatio;
          const dx = cx - drawW / 2 + u0 * drawW;
          const dw = (u1 - u0) * drawW + 0.5;
          artCtx.drawImage(
            artCanvas,
            u0 * artCanvas.width,
            0,
            (u1 - u0) * artCanvas.width,
            artCanvas.height,
            dx,
            cy - drawH / 2,
            dw,
            drawH
          );
        }
      }
    } else {
      // Prendas Textiles (Camiseta Frontal, Camiseta Espalda, Hoodie, Tote Bag)
      // En camiseta/hoodie el ancho del torso excluye las mangas extendidas (~68% central del bbox total)
      const isGarmentWithSleeves =
        productId === 'tshirt-front' || productId === 'tshirt-back' || productId === 'hoodie-front';
      const torsoWidth = isGarmentWithSleeves ? bbox.width * 0.64 : bbox.width * 0.88;
      const torsoLeft = bbox.minX + (bbox.width - torsoWidth) * 0.5;

      // En Tote Bag las asas ocupan el 38% superior del bbox; el cuerpo de lona es el 62% inferior
      const bodyTop = productId === 'tote-bag' ? bbox.minY + bbox.height * 0.38 : bbox.minY;
      const bodyHeight = productId === 'tote-bag' ? bbox.height * 0.62 : bbox.height;

      const drawW = torsoWidth * placement.widthRatio;
      const drawH = bodyHeight * placement.heightRatio;
      const centerX = torsoLeft + torsoWidth * placement.centerXRatio;
      const centerY =
        productId === 'tote-bag'
          ? bodyTop + bodyHeight * ((placement.centerYRatio - 0.38) / 0.62)
          : bodyTop + bodyHeight * placement.centerYRatio;

      artCtx.drawImage(artCanvas, centerX - drawW / 2, centerY - drawH / 2, drawW, drawH);
    }

    artCtx.restore();
  }

  const artPixels = artCtx ? artCtx.getImageData(0, 0, tw, th).data : null;

  // 2. Fusión Fotográfica por Píxel (Recoloración del Producto + Fusión de Pliegues/Sombras Reales sobre el Diseño)
  const outCanvas = document.createElement('canvas');
  outCanvas.width = tw;
  outCanvas.height = th;
  const outCtx = outCanvas.getContext('2d');
  const outImg = outCtx.createImageData(tw, th);
  const dst = outImg.data;

  const targetRgb = hexToRgb(productColor);
  const targetLum = (0.299 * targetRgb.r + 0.587 * targetRgb.g + 0.114 * targetRgb.b) / 255;
  // En prendas oscuras (ej. Negro #141417 o Azul Marino #1e3a8a), realzamos el relieve de los pliegues iluminados
  // para que se vean todas las arrugas, costuras del cuello y textura real de la fotografía
  const darkGarmentHighlightBoost = (1 - targetLum) * 62;
  const glossBoost = finishMode === 'gloss' ? 18 : 0;

  const totalPixels = tw * th;
  if (template.isCustomPhoto) {
    // Modo Foto de Prenda Propia: respeta la fotografía original (negra, color o blanca)
    // y coloca SIEMPRE el diseño del usuario POR ENCIMA con fusión suave de iluminación/pliegues.
    for (let p = 0; p < totalPixels; p++) {
      const idx = p * 4;
      const origR = rawData[idx];
      const origG = rawData[idx + 1];
      const origB = rawData[idx + 2];
      const origA = rawData[idx + 3];

      if (artPixels && origA > 20) {
        const aA = artPixels[idx + 3];
        if (aA > 0) {
          const aNorm = aA / 255;
          const lum = lumMap[p];
          // Sombreado sutil de pliegues sin oscurecer el diseño sobre prendas negras
          const foldMod = 0.84 + 0.16 * Math.min(1.1, lum / 0.65);
          const artR = Math.min(255, artPixels[idx] * foldMod + glossBoost * 0.35);
          const artG = Math.min(255, artPixels[idx + 1] * foldMod + glossBoost * 0.35);
          const artB = Math.min(255, artPixels[idx + 2] * foldMod + glossBoost * 0.35);

          dst[idx] = Math.round(origR * (1 - aNorm) + artR * aNorm);
          dst[idx + 1] = Math.round(origG * (1 - aNorm) + artG * aNorm);
          dst[idx + 2] = Math.round(origB * (1 - aNorm) + artB * aNorm);
          dst[idx + 3] = 255;
          continue;
        }
      }

      dst[idx] = origR;
      dst[idx + 1] = origG;
      dst[idx + 2] = origB;
      dst[idx + 3] = origA;
    }
  } else {
    const cutout = template.cutoutAlpha || alphaMap;
    for (let p = 0; p < totalPixels; p++) {
      const idx = p * 4;
      const silA = cutout[p];

      // Fondo transparente real: permite que se vea el ciclorama/estudio fotorrealista debajo SIN ningún halo gris
      if (silA === 0) {
        dst[idx] = 0;
        dst[idx + 1] = 0;
        dst[idx + 2] = 0;
        dst[idx + 3] = 0;
        continue;
      }

      const origR = rawData[idx];
      const origG = rawData[idx + 1];
      const origB = rawData[idx + 2];
      const recolorA = alphaMap[p];

      // Partes no recoloreables que sí pertenecen a la silueta (ej. tapón/cuello metálico del termo o páginas crema del libro)
      if (recolorA === 0) {
        dst[idx] = origR;
        dst[idx + 1] = origG;
        dst[idx + 2] = origB;
        dst[idx + 3] = silA;
        continue;
      }

      const lum = lumMap[p]; // ~0.35 en pliegues profundos .. ~1.0 en crestas iluminadas

      // Color base de la tela/superficie en este píxel
      let baseR = targetRgb.r;
      let baseG = targetRgb.g;
      let baseB = targetRgb.b;

      // Mezclar con el diseño del usuario si cae sobre este píxel del producto
      let artAlphaNorm = 0;
      if (artPixels) {
        const aA = artPixels[idx + 3];
        if (aA > 0) {
          artAlphaNorm = aA / 255;
          baseR = baseR * (1 - artAlphaNorm) + artPixels[idx] * artAlphaNorm;
          baseG = baseG * (1 - artAlphaNorm) + artPixels[idx + 1] * artAlphaNorm;
          baseB = baseB * (1 - artAlphaNorm) + artPixels[idx + 2] * artAlphaNorm;
        }
      }

      // Aplicar sombreado fotográfico real (pliegues, costuras, textura de algodón/lona)
      const shadowMultiplier = artAlphaNorm > 0 ? 0.18 + 0.82 * Math.min(1.06, lum) : Math.min(1.05, lum);
      const foldHighlight =
        Math.max(0, lum - 0.72) *
        (artAlphaNorm > 0 ? darkGarmentHighlightBoost * 0.45 + glossBoost : darkGarmentHighlightBoost + glossBoost);

      const shadedR = Math.min(255, Math.max(0, baseR * shadowMultiplier + foldHighlight));
      const shadedG = Math.min(255, Math.max(0, baseG * shadowMultiplier + foldHighlight));
      const shadedB = Math.min(255, Math.max(0, baseB * shadowMultiplier + foldHighlight));

      // Escribir siempre el color limpio de la prenda/diseño con alfa real `silA` (NUNCA mezclar con `origR` blanco del borde)
      dst[idx] = Math.round(shadedR);
      dst[idx + 1] = Math.round(shadedG);
      dst[idx + 2] = Math.round(shadedB);
      dst[idx + 3] = silA;
    }
  }

  outCtx.putImageData(outImg, 0, 0);

  // 3. Dibujar primero el escenario fotorrealista de estudio y encima el producto recortado con sombra real
  drawStudioBackdrop(ctx, canvasW, canvasH, studioTheme);

  const fitScale = Math.min((canvasW * 0.94) / tw, (canvasH * 0.94) / th);
  const drawW = tw * fitScale;
  const drawH = th * fitScale;
  const offsetX = (canvasW - drawW) * 0.5;
  const offsetY = (canvasH - drawH) * 0.5;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (!template.isCustomPhoto) {
    ctx.shadowColor = studioTheme === 'light' ? 'rgba(15, 23, 42, 0.22)' : 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 14;
  }
  ctx.drawImage(outCanvas, offsetX, offsetY, drawW, drawH);
  ctx.restore();
};

const clamp01 = (v) => Math.max(0.05, Math.min(0.95, v));

// ============================================================================
// TAZA CERÁMICA 11 OZ 3D CON AGARRADERO (ASA) ORBITAL SINCRONIZADO CON EL CILINDRO
// ============================================================================
const renderCylindricalMug3D = (
  ctx,
  w,
  h,
  {
    productColor,
    artCanvas,
    placement,
    rotationDeg = 0,
    centerXOverride = null,
    scaleOverride = 1,
    angleBadge = null
  }
) => {
  const cx = centerXOverride !== null ? centerXOverride : w * 0.5;
  const s = scaleOverride;

  const radiusX = w * 0.165 * s;
  const bodyH = h * 0.55 * s;
  const topY = h * 0.53 - bodyH * 0.48;
  const bottomY = topY + bodyH;
  const ellipseRy = radiusX * 0.16;

  // Calcular proyección 3D exacta del agarradero (asa) solidario con `rotationDeg`
  const handleProj = computeMugHandle3DProjection({
    rotationDeg,
    cylinderRadiusPx: radiusX
  });

  // Dibuja el agarradero 3D en su posición orbital actual (detrás o delante del cilindro según depthZ)
  const drawOrbitingHandle = (isFrontPass) => {
    const attachX = cx + handleProj.attachOffsetX;
    const outerX = cx + handleProj.outerOffsetX;
    const upperJoinY = topY + bodyH * 0.18;
    const lowerJoinY = topY + bodyH * 0.78;
    const thickness = Math.max(7, 21 * s * handleProj.perspectiveThicknessScale);

    ctx.save();

    // Si el asa está en el hemisferio frontal, proyectar sombra suave del asa sobre la pared cerámica
    if (isFrontPass && handleProj.depthZ > 0.05) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(attachX, upperJoinY + 8 * s);
      ctx.bezierCurveTo(
        outerX - 6 * s,
        upperJoinY + 12 * s,
        outerX - 6 * s,
        lowerJoinY + 18 * s,
        attachX,
        lowerJoinY + 12 * s
      );
      ctx.lineWidth = thickness * 1.15;
      ctx.strokeStyle = `rgba(0, 0, 0, ${(0.22 * handleProj.depthZ).toFixed(2)})`;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }

    // Bases elípticas 3D de unión cerámica donde el asa se funde con la pared cilíndrica
    if (isFrontPass) {
      const jointRx = Math.max(4, 11 * s * (0.45 + 0.55 * Math.abs(handleProj.cosT)));
      const jointRy = Math.max(7, 15 * s);
      [upperJoinY, lowerJoinY].forEach((jy) => {
        ctx.beginPath();
        ctx.ellipse(attachX, jy, jointRx, jointRy, 0, 0, Math.PI * 2);
        ctx.fillStyle = shadeHexColor(productColor, -14);
        ctx.fill();
      });
    }

    // Arco principal del agarradero 3D
    ctx.beginPath();
    ctx.moveTo(attachX, upperJoinY);
    ctx.bezierCurveTo(
      outerX,
      topY + bodyH * 0.1,
      outerX,
      topY + bodyH * 0.88,
      attachX,
      lowerJoinY
    );
    ctx.lineWidth = thickness;
    ctx.strokeStyle = shadeHexColor(productColor, handleProj.depthZ >= 0 ? -6 : -22);
    ctx.lineCap = 'round';
    ctx.stroke();

    // Brillo especular cerámico a lo largo del lomo del asa
    ctx.lineWidth = Math.max(3, thickness * 0.38);
    ctx.strokeStyle = shadeHexColor(productColor, handleProj.depthZ >= 0 ? 16 : -4);
    ctx.stroke();

    ctx.restore();
  };

  ctx.save();

  // Si el asa giró hacia la mitad trasera del cilindro, dibujarla ANTES del cuerpo para que el cilindro la ocluya
  if (!handleProj.isFrontHemisphere) {
    drawOrbitingHandle(false);
  }

  // Cuerpo cilíndrico base de la taza
  const buildCylinderPath = () => {
    ctx.beginPath();
    ctx.moveTo(cx - radiusX, topY);
    ctx.lineTo(cx - radiusX, bottomY);
    ctx.ellipse(cx, bottomY, radiusX, ellipseRy, 0, Math.PI, 0, true);
    ctx.lineTo(cx + radiusX, topY);
    ctx.ellipse(cx, topY, radiusX, ellipseRy, 0, 0, Math.PI, false);
    ctx.closePath();
  };

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.42)';
  ctx.shadowBlur = 26 * s;
  buildCylinderPath();
  const cylGrad = ctx.createLinearGradient(cx - radiusX, topY, cx + radiusX, topY);
  cylGrad.addColorStop(0, shadeHexColor(productColor, -20));
  cylGrad.addColorStop(0.28, shadeHexColor(productColor, 12));
  cylGrad.addColorStop(0.55, productColor);
  cylGrad.addColorStop(0.85, shadeHexColor(productColor, -10));
  cylGrad.addColorStop(1, shadeHexColor(productColor, -28));
  ctx.fillStyle = cylGrad;
  ctx.fill();
  ctx.restore();

  // Proyección cilíndrica 3D del diseño por micro-franjas verticales
  // Circunferencia física real de taza 11oz = 25.76 cm (360°).
  // Un diseño envolvente óptimo de 20.0 cm abarca (20.0 / 25.76) * 360° = 279.5° (±139.75°),
  // dejando ~30° (1.8 - 2.0 cm) de cerámica blanca sin estampar a AMBOS lados del asa (situada en 180°).
  if (artCanvas) {
    ctx.save();
    buildCylinderPath();
    ctx.clip();

    const mugCircumferenceCm = 25.76;
    const rawWrapDeg = (placement.effectiveWidthCm / mugCircumferenceCm) * 360;
    const wrapDeg = Math.max(35, Math.min(282, rawWrapDeg));
    const strips = computeCylindricalStripTransforms({
      cylinderRadiusPx: radiusX,
      artworkWidthPx: artCanvas.width,
      wrapAngleDeg: wrapDeg,
      rotationDeg,
      stripCount: 96
    });

    // Altura óptima vertical: máximo 8.8 cm sobre los 9.5 cm de la taza (~91%), dejando margen superior e inferior
    const artHeightPx = bodyH * Math.min(0.88, Math.max(0.22, placement.heightRatio * 0.91));
    const baseArtTopY = topY + (bodyH - artHeightPx) * placement.centerYRatio;

    strips.forEach((st) => {
      const curveY = (1 - st.verticalCurveOffsetRatio) * ellipseRy * 0.55;
      const dx = cx + st.destOffsetX;
      const dy = baseArtTopY + curveY;

      ctx.drawImage(
        artCanvas,
        st.srcX,
        0,
        st.srcW,
        artCanvas.height,
        dx,
        dy,
        st.destW,
        artHeightPx
      );

      if (st.edgeShadow > 0.01) {
        ctx.fillStyle = `rgba(0, 0, 0, ${st.edgeShadow})`;
        ctx.fillRect(dx, topY, st.destW, bodyH + ellipseRy);
      }
      if (st.specularHighlight > 0.01) {
        ctx.fillStyle = `rgba(255, 255, 255, ${st.specularHighlight})`;
        ctx.fillRect(dx, topY, st.destW, bodyH + ellipseRy);
      }
    });

    ctx.restore();
  }

  // Elipse interior de la boca de la taza cerámica
  ctx.beginPath();
  ctx.ellipse(cx, topY, radiusX, ellipseRy, 0, 0, Math.PI * 2);
  ctx.fillStyle = shadeHexColor(productColor, 6);
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(cx, topY + 2 * s, radiusX * 0.91, ellipseRy * 0.82, 0, 0, Math.PI * 2);
  const innerGrad = ctx.createLinearGradient(cx - radiusX, topY, cx + radiusX, topY);
  innerGrad.addColorStop(0, shadeHexColor(productColor, -28));
  innerGrad.addColorStop(0.6, shadeHexColor(productColor, -8));
  innerGrad.addColorStop(1, shadeHexColor(productColor, 5));
  ctx.fillStyle = innerGrad;
  ctx.fill();

  // Si el asa giró hacia el hemisferio frontal, dibujarla DESPUÉS del cilindro para que pase por delante en 3D
  if (handleProj.isFrontHemisphere) {
    drawOrbitingHandle(true);
  }

  if (angleBadge) {
    ctx.fillStyle = 'rgba(9, 9, 11, 0.85)';
    ctx.beginPath();
    ctx.roundRect(cx - 52, bottomY + ellipseRy + 12, 104, 22, 6);
    ctx.fill();
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 11px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(angleBadge, cx, bottomY + ellipseRy + 27);
  }

  ctx.restore();
};

// FONDO EXTERIOR / BASE INFERIOR DE LA TAZA CERÁMICA
const renderMugBottomExterior = (ctx, w, h, { productColor, artCanvas, placement, rotationDeg = 0 }) => {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const outerRadius = Math.min(w, h) * 0.31;
  const footRingOuter = outerRadius * 0.87;
  const footRingInner = outerRadius * 0.76;
  const recessRadius = footRingInner * 0.96;

  ctx.save();

  // Asa vista desde abajo girando solidariamente con `rotationDeg`
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(((rotationDeg || 0) * Math.PI) / 180);
  ctx.beginPath();
  ctx.roundRect(outerRadius * 0.88, -outerRadius * 0.16, outerRadius * 0.42, outerRadius * 0.32, 18);
  ctx.fillStyle = shadeHexColor(productColor, -14);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.48)';
  ctx.shadowBlur = 30;
  ctx.beginPath();
  ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
  const bodyGrad = ctx.createRadialGradient(
    cx - outerRadius * 0.25,
    cy - outerRadius * 0.25,
    10,
    cx,
    cy,
    outerRadius
  );
  bodyGrad.addColorStop(0, shadeHexColor(productColor, 12));
  bodyGrad.addColorStop(0.75, productColor);
  bodyGrad.addColorStop(1, shadeHexColor(productColor, -22));
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.restore();

  // Anillo cerámico de apoyo sin esmaltar (bizcocho cerámico)
  ctx.beginPath();
  ctx.arc(cx, cy, footRingOuter, 0, Math.PI * 2);
  ctx.arc(cx, cy, footRingInner, 0, Math.PI * 2, true);
  ctx.fillStyle = '#e7e2d8';
  ctx.fill();

  // Cavidad central esmaltada del fondo exterior
  ctx.beginPath();
  ctx.arc(cx, cy, footRingInner, 0, Math.PI * 2);
  const recessGrad = ctx.createRadialGradient(cx + 12, cy + 12, 8, cx, cy, footRingInner);
  recessGrad.addColorStop(0, productColor);
  recessGrad.addColorStop(0.8, shadeHexColor(productColor, -10));
  recessGrad.addColorStop(1, shadeHexColor(productColor, -26));
  ctx.fillStyle = recessGrad;
  ctx.fill();

  if (artCanvas) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, recessRadius, 0, Math.PI * 2);
    ctx.clip();

    ctx.translate(
      cx + (placement.centerXRatio - 0.5) * recessRadius * 1.2,
      cy + (placement.centerYRatio - 0.5) * recessRadius * 1.2
    );
    ctx.rotate(((rotationDeg || 0) * Math.PI) / 180);

    const drawW = outerRadius * 2 * Math.min(0.72, placement.widthRatio * 0.95);
    const drawH = outerRadius * 2 * Math.min(0.72, placement.heightRatio * 0.95);
    ctx.drawImage(artCanvas, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '600 11px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('VISTA: FONDO EXTERIOR / BASE CERÁMICA DE LA TAZA', cx, cy + outerRadius + 28);

  ctx.restore();
};

// ============================================================================
// COMPONENTE PRINCIPAL: ESTUDIO DE MOCKUPS FOTORREALISTAS 3D & FICHAS
// ============================================================================
export default function MockupStudio({
  currentImageData,
  activeDesignName = 'Diseño actual',
  printWidthCm = 20,
  printHeightCm = 20,
  printDpi = 300,
  showToast = () => {},
  onExitMockups
}) {
  const [selectedProductId, setSelectedProductId] = useState('tshirt-front');
  const product = useMemo(() => getMockupProductById(selectedProductId), [selectedProductId]);

  const [selectedZoneId, setSelectedZoneId] = useState(product.zones[0].id);
  const [productColor, setProductColor] = useState(product.defaultColor);
  const [studioTheme, setStudioTheme] = useState('dark'); // 'dark' | 'warm' | 'light'
  const [finishMode, setFinishMode] = useState('matte'); // 'matte' | 'gloss'
  const [useZoneRecommendedSize, setUseZoneRecommendedSize] = useState(true);
  const [scaleMultiplier, setScaleMultiplier] = useState(1);
  const [offsetXPercent, setOffsetXPercent] = useState(0);
  const [offsetYPercent, setOffsetYPercent] = useState(0);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [mugTripleView, setMugTripleView] = useState(false);

  // Plantilla fotográfica cargada para el producto actual (o foto propia subida por el taller)
  const [photoTemplate, setPhotoTemplate] = useState(null);
  const [customPhotoUrl, setCustomPhotoUrl] = useState(null);

  // Galería de diseños ya listos subidos directamente dentro del Estudio de Mockups
  const [readyDesigns, setReadyDesigns] = useState([]); // [{ id, name, canvas, dataUrl, width, height }]
  const [activeArtworkId, setActiveArtworkId] = useState('studio'); // 'studio' | readyDesign.id

  const [clientName, setClientName] = useState('');
  const [customNotes, setCustomNotes] = useState('');

  const canvasRef = useRef(null);
  const dragRef = useRef(null);

  const handleSelectProduct = (nextProdId) => {
    const nextProd = getMockupProductById(nextProdId);
    setSelectedProductId(nextProdId);
    setSelectedZoneId(nextProd.zones[0].id);
    setProductColor(nextProd.defaultColor);
    setCustomPhotoUrl(null);
    setOffsetXPercent(0);
    setOffsetYPercent(0);
    setScaleMultiplier(1);
    // En la taza 11oz iniciamos en vista 3/4 (-75°) donde se aprecia el diseño frontal, el margen libre de 1.8 cm y el asa a la derecha
    setRotationDeg(nextProdId === 'mug-wrap' ? -75 : 0);
    if (
      nextProdId === 'mug-wrap' ||
      nextProdId === 'mug-bottom' ||
      nextProdId === 'book-cover' ||
      nextProdId === 'thermos-bottle'
    ) {
      setFinishMode('gloss');
    } else {
      setFinishMode('matte');
    }
  };

  // Cargar y procesar la fotografía real de estudio para el soporte seleccionado
  useEffect(() => {
    const isCustom = Boolean(customPhotoUrl);
    const assetUrl = customPhotoUrl || PHOTO_ASSET_URLS[selectedProductId];
    if (!assetUrl) {
      setPhotoTemplate(null);
      return;
    }

    const cacheKey = `${selectedProductId}::${isCustom ? 'custom' : 'official'}::${assetUrl}`;
    if (processedPhotoCache.has(cacheKey)) {
      setPhotoTemplate(processedPhotoCache.get(cacheKey));
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const tpl = buildPhotorealisticTemplateData(img, selectedProductId, isCustom);
      processedPhotoCache.set(cacheKey, tpl);
      setPhotoTemplate(tpl);
    };
    img.src = assetUrl;

    return () => {
      cancelled = true;
    };
  }, [selectedProductId, customPhotoUrl]);

  // Permitir al usuario subir una foto real de su propio producto (camiseta/gorra/sudadera de su taller)
  const handleUploadCustomProductPhoto = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomPhotoUrl(reader.result);
        showToast('Prenda / producto propio cargado. Tu diseño se estampará por encima.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Subir uno o varios diseños ya listos (PNG transparente / JPG / WebP) directamente para probar sobre prendas
  const handleUploadReadyDesigns = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;

    try {
      const loaded = await Promise.all(
        files.map(
          (file) =>
            new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => {
                const dataUrl = typeof reader.result === 'string' ? reader.result : '';
                const img = new Image();
                img.onload = () => {
                  const maxDim = 2200;
                  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
                  const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
                  const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
                  const c = document.createElement('canvas');
                  c.width = w;
                  c.height = h;
                  const ctx = c.getContext('2d');
                  if (ctx) ctx.drawImage(img, 0, 0, w, h);
                  resolve({
                    id: `ready-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    name: file.name.replace(/\.[^/.]+$/, ''),
                    canvas: c,
                    dataUrl,
                    width: w,
                    height: h
                  });
                };
                img.onerror = () => reject(new Error(`No se pudo leer ${file.name}`));
                img.src = dataUrl;
              };
              reader.onerror = () => reject(new Error(`Error leyendo ${file.name}`));
              reader.readAsDataURL(file);
            })
        )
      );

      setReadyDesigns((prev) => [...loaded, ...prev]);
      if (loaded[0]) {
        setActiveArtworkId(loaded[0].id);
        showToast(
          loaded.length === 1
            ? `Diseño listo "${loaded[0].name}" cargado sobre el mockup.`
            : `${loaded.length} diseños listos cargados para probar sobre prendas.`
        );
      }
    } catch (err) {
      showToast(err.message || 'No se pudo cargar el diseño listo.', 'error');
    }
  };

  const studioArtCanvas = useMemo(() => imageDataToCanvas(currentImageData), [currentImageData]);
  const studioArtDataUrl = useMemo(
    () => (studioArtCanvas ? studioArtCanvas.toDataURL('image/png') : ''),
    [studioArtCanvas]
  );

  const activeReadyDesign = useMemo(
    () => readyDesigns.find((d) => d.id === activeArtworkId) || null,
    [readyDesigns, activeArtworkId]
  );

  const artCanvas = activeReadyDesign ? activeReadyDesign.canvas : studioArtCanvas;
  const effectiveDesignName = activeReadyDesign ? activeReadyDesign.name : activeDesignName;
  const effectiveArtWidthCm = activeReadyDesign ? product.zones[0].recommendedWidthCm : printWidthCm;
  const effectiveArtHeightCm = activeReadyDesign
    ? Number(
        (
          (product.zones[0].recommendedWidthCm * activeReadyDesign.height) /
          Math.max(1, activeReadyDesign.width)
        ).toFixed(2)
      )
    : printHeightCm;

  const placement = useMemo(
    () =>
      calculateArtworkPlacementOnProduct({
        productId: selectedProductId,
        zoneId: selectedZoneId,
        artworkWidthCm: effectiveArtWidthCm,
        artworkHeightCm: effectiveArtHeightCm,
        offsetXPercent,
        offsetYPercent,
        scaleMultiplier,
        useZoneRecommendedSize
      }),
    [
      selectedProductId,
      selectedZoneId,
      effectiveArtWidthCm,
      effectiveArtHeightCm,
      offsetXPercent,
      offsetYPercent,
      scaleMultiplier,
      useZoneRecommendedSize
    ]
  );

  // Renderizado unificado de la escena (Fotografía Real de Estudio o Taza 3D con Asa Orbital)
  const renderMockupScene = useCallback(
    (ctx, w, h) => {
      if (selectedProductId === 'mug-wrap') {
        drawStudioBackdrop(ctx, w, h, studioTheme);
        if (mugTripleView) {
          const views = [
            { angle: 75, x: w * 0.21, label: 'Lado Izq. (+75°)' },
            { angle: 0, x: w * 0.5, label: 'Centro (0°)' },
            { angle: -75, x: w * 0.79, label: 'Lado Der. + Asa (-75°)' }
          ];
          views.forEach((v) => {
            renderCylindricalMug3D(ctx, w, h, {
              productColor,
              artCanvas,
              placement,
              rotationDeg: v.angle,
              centerXOverride: v.x,
              scaleOverride: 0.66,
              angleBadge: v.label
            });
          });
        } else {
          renderCylindricalMug3D(ctx, w, h, {
            productColor,
            artCanvas,
            placement,
            rotationDeg
          });
        }
        return;
      }

      if (selectedProductId === 'mug-bottom') {
        drawStudioBackdrop(ctx, w, h, studioTheme);
        renderMugBottomExterior(ctx, w, h, {
          productColor,
          artCanvas,
          placement,
          rotationDeg
        });
        return;
      }

      if (photoTemplate) {
        renderPhotorealisticProductScene(ctx, w, h, {
          template: photoTemplate,
          productId: selectedProductId,
          productColor,
          artCanvas,
          placement,
          finishMode,
          rotationDeg,
          studioTheme
        });
      } else {
        drawStudioBackdrop(ctx, w, h, studioTheme);
      }
    },
    [
      selectedProductId,
      studioTheme,
      mugTripleView,
      productColor,
      artCanvas,
      placement,
      rotationDeg,
      photoTemplate,
      finishMode
    ]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderMockupScene(ctx, canvas.width, canvas.height);
  }, [renderMockupScene]);

  const handlePointerDown = (e) => {
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialOffsetX: offsetXPercent,
      initialOffsetY: offsetYPercent,
      initialRotation: rotationDeg
    };
  };

  const handlePointerMove = (e) => {
    const active = dragRef.current;
    if (!active) return;
    const dx = e.clientX - active.startX;
    const dy = e.clientY - active.startY;

    if (
      selectedProductId === 'mug-wrap' ||
      selectedProductId === 'thermos-bottle' ||
      selectedProductId === 'mug-bottom'
    ) {
      let nextRot = Math.round(active.initialRotation + dx * 0.55);
      // Permitir rotación continua de 360° (-180° a +180°) para poder ver tanto el frente como ambos márgenes junto al asa en 180°
      if (nextRot > 180) nextRot -= 360;
      if (nextRot < -180) nextRot += 360;
      setRotationDeg(nextRot);
    } else {
      setOffsetXPercent(
        Math.max(-32, Math.min(32, Number((active.initialOffsetX + dx * 0.08).toFixed(1))))
      );
      setOffsetYPercent(
        Math.max(-32, Math.min(32, Number((active.initialOffsetY + dy * 0.08).toFixed(1))))
      );
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleDownloadMockupPng = () => {
    const out = document.createElement('canvas');
    out.width = 1600;
    out.height = 1200;
    const ctx = out.getContext('2d');
    if (!ctx) return;
    renderMockupScene(ctx, out.width, out.height);

    const url = out.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = `mockup_${selectedProductId}_${effectiveDesignName.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.png`;
    link.click();
    showToast(
      `Mockup Fotorrealista HD exportado (${product.name} · ${placement.effectiveWidthCm}×${placement.effectiveHeightCm} cm)`
    );
  };

  const handleDownloadApprovalSheet = () => {
    const meta = buildClientApprovalSheetMetadata({
      projectName: effectiveDesignName,
      productId: selectedProductId,
      zoneId: selectedZoneId,
      artworkWidthCm: placement.effectiveWidthCm,
      artworkHeightCm: placement.effectiveHeightCm,
      dpi: printDpi,
      productColorHex: productColor,
      clientName,
      notes: customNotes
    });

    const sheet = document.createElement('canvas');
    sheet.width = 1800;
    sheet.height = 1200;
    const ctx = sheet.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, 1800, 1200);

    const mockupTemp = document.createElement('canvas');
    mockupTemp.width = 1140;
    mockupTemp.height = 1040;
    renderMockupScene(mockupTemp.getContext('2d'), 1140, 1040);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(40, 110, 1140, 1040, 20);
    ctx.clip();
    ctx.drawImage(mockupTemp, 40, 110);
    ctx.restore();

    ctx.strokeStyle = '#27272a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(40, 110, 1140, 1040, 20);
    ctx.stroke();

    ctx.fillStyle = '#10b981';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillText('AMAZONIAINK® PRO • FICHA DE APROBACIÓN DE PREIMPRESIÓN', 44, 62);
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 18px ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(
      `CÓDIGO: ${meta.approvalCode} • FECHA: ${new Date().toLocaleDateString('es-ES')}`,
      1756,
      62
    );
    ctx.textAlign = 'left';

    const panelX = 1210;
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.roundRect(panelX, 110, 550, 1040, 20);
    ctx.fill();
    ctx.strokeStyle = '#27272a';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText('ESPECIFICACIONES DEL PEDIDO', panelX + 32, 162);

    const rows = [
      ['Trabajo / Diseño:', meta.projectName],
      ['Cliente / Taller:', meta.clientName],
      ['Soporte / Producto:', meta.productName],
      ['Ubicación / Zona:', meta.zoneLabel],
      ['Técnica sugerida:', meta.technique],
      ['Medida Impresión:', meta.artworkDimensionsCm],
      ['Resolución Archivo:', meta.resolutionDpi],
      ['Color de Soporte:', meta.productColorHex]
    ];

    rows.forEach(([label, val], idx) => {
      const y = 220 + idx * 54;
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '500 16px system-ui, sans-serif';
      ctx.fillText(label, panelX + 32, y);

      ctx.fillStyle = '#34d399';
      ctx.font = '700 17px ui-monospace, monospace';
      ctx.fillText(String(val).slice(0, 28), panelX + 225, y);

      ctx.strokeStyle = '#27272a';
      ctx.beginPath();
      ctx.moveTo(panelX + 32, y + 16);
      ctx.lineTo(panelX + 518, y + 16);
      ctx.stroke();
    });

    ctx.fillStyle = productColor;
    ctx.beginPath();
    ctx.arc(panelX + 495, 220 + 7 * 54 - 6, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.fillStyle = '#e4e4e7';
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillText('ARTE PLANO A IMPRIMIR:', panelX + 32, 685);

    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.roundRect(panelX + 32, 705, 486, 220, 14);
    ctx.fill();
    ctx.strokeStyle = '#27272a';
    ctx.stroke();

    if (artCanvas) {
      const scale = Math.min(440 / artCanvas.width, 190 / artCanvas.height);
      const dw = artCanvas.width * scale;
      const dh = artCanvas.height * scale;
      ctx.drawImage(artCanvas, panelX + 32 + (486 - dw) / 2, 705 + (220 - dh) / 2, dw, dh);
    }

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '500 14px system-ui, sans-serif';
    ctx.fillText(`Notas: ${meta.notes.slice(0, 58)}`, panelX + 32, 965);

    ctx.fillStyle = '#052e16';
    ctx.beginPath();
    ctx.roundRect(panelX + 32, 995, 486, 120, 14);
    ctx.fill();
    ctx.strokeStyle = '#10b981';
    ctx.stroke();

    ctx.fillStyle = '#6ee7b7';
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillText('CONFORMIDAD DEL CLIENTE PARA PRODUCCIÓN', panelX + 54, 1032);
    ctx.fillStyle = '#d1fae5';
    ctx.font = '400 13px system-ui, sans-serif';
    ctx.fillText('Verifique ortografía, colores y medidas en cm. Una vez aprobada', panelX + 54, 1062);
    ctx.fillText('esta ficha, el diseño entra directamente en cola de impresión.', panelX + 54, 1084);

    const url = sheet.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = `ficha_aprobacion_${meta.approvalCode}_${selectedProductId}.png`;
    link.click();
    showToast(`Ficha de Aprobación ${meta.approvalCode} descargada lista para enviar por WhatsApp.`);
  };

  const isCylindrical =
    selectedProductId === 'mug-wrap' ||
    selectedProductId === 'thermos-bottle' ||
    selectedProductId === 'mug-bottom';

  return (
    <section
      className="flex-1 flex flex-col bg-stone-950 text-stone-100 overflow-hidden select-none"
      aria-label="Estudio de Mockups Fotorrealistas 3D y Fichas de Aprobación"
    >
      {/* BARRA SUPERIOR DEL ESTUDIO DE MOCKUPS */}
      <div className="min-h-[50px] bg-stone-900 border-b border-stone-800 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 z-20 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          {onExitMockups && (
            <button
              type="button"
              onClick={onExitMockups}
              className="px-2.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-xs font-semibold text-emerald-300 flex items-center gap-1.5 transition cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>← Estudio</span>
            </button>
          )}

          {/* Selector rápido de familia de Soportes Fotorrealistas */}
          <div className="flex flex-wrap items-center gap-1 bg-stone-950 border border-stone-800 rounded-xl p-1">
            {MOCKUP_PRODUCTS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectProduct(item.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  selectedProductId === item.id
                    ? 'bg-emerald-500 text-stone-950 font-bold shadow'
                    : 'text-stone-300 hover:bg-stone-800 hover:text-white'
                }`}
              >
                {item.name}
              </button>
            ))}
          </div>
        </div>

        {/* Acciones de Subida Rápida y Exportación (Mockup Limpio + Ficha de Aprobación para Cliente) */}
        <div className="flex items-center gap-2">
          <label className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-1.5 shadow transition cursor-pointer">
            <ImagePlus className="w-3.5 h-3.5" />
            <span>Subir Diseño Listo</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              onChange={handleUploadReadyDesigns}
              className="sr-only"
            />
          </label>

          <button
            type="button"
            onClick={handleDownloadMockupPng}
            className="px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-100 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Descargar Mockup HD</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadApprovalSheet}
            className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-extrabold text-xs flex items-center gap-1.5 shadow-lg shadow-emerald-500/20 transition cursor-pointer"
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>Ficha de Aprobación Cliente (.PNG)</span>
          </button>
        </div>
      </div>

      {/* CUERPO PRINCIPAL: PANEL IZQUIERDO DE CONFIGURACIÓN + ESCENARIO FOTORREALISTA CENTRAL */}
      <div className="flex-1 flex overflow-hidden">
        {/* SIDEBAR IZQUIERDO DE CONTROLES DEL MOCKUP */}
        <aside className="w-80 xl:w-[350px] bg-stone-900 border-r border-stone-800 p-4 overflow-y-auto space-y-4 shrink-0">
          {/* 0. Diseño a Estampar (Diseño del Estudio o Subir Diseños ya Listos para probar) */}
          <div className="bg-stone-950 border border-stone-800 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-stone-200 flex items-center gap-1.5">
                <ImagePlus className="w-3.5 h-3.5 text-indigo-400" />
                Diseño a Estampar
              </span>
              <span className="text-[10px] text-stone-400 truncate max-w-[130px]" title={effectiveDesignName}>
                {effectiveDesignName}
              </span>
            </div>

            <label className="w-full py-2 px-3 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-xs font-bold text-indigo-200 flex items-center justify-center gap-2 cursor-pointer transition">
              <Upload className="w-3.5 h-3.5 text-indigo-300" />
              <span>Subir Diseños Listos (.PNG / .WebP)</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                onChange={handleUploadReadyDesigns}
                className="sr-only"
              />
            </label>

            {/* Tira de miniaturas para alternar con 1 clic entre el diseño del Estudio y los diseños subidos */}
            <div className="grid grid-cols-4 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => setActiveArtworkId('studio')}
                title={`Diseño actual del Estudio (${activeDesignName})`}
                className={`relative aspect-square rounded-lg border p-1 overflow-hidden flex items-center justify-center bg-stone-900 transition cursor-pointer ${
                  activeArtworkId === 'studio'
                    ? 'border-emerald-400 ring-1 ring-emerald-400/50'
                    : 'border-stone-800 hover:border-stone-600'
                }`}
              >
                {studioArtDataUrl && (
                  <img src={studioArtDataUrl} alt="Estudio" className="max-w-full max-h-full object-contain" />
                )}
                <span className="absolute bottom-0 inset-x-0 bg-stone-950/85 text-[8px] font-bold text-emerald-300 text-center py-0.5">
                  Estudio
                </span>
              </button>

              {readyDesigns.map((design) => (
                <div
                  key={design.id}
                  className={`group relative aspect-square rounded-lg border p-1 overflow-hidden flex items-center justify-center bg-stone-900 transition ${
                    activeArtworkId === design.id
                      ? 'border-indigo-400 ring-1 ring-indigo-400/50'
                      : 'border-stone-800 hover:border-stone-600'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveArtworkId(design.id)}
                    title={`Probar "${design.name}" sobre el soporte`}
                    className="w-full h-full flex items-center justify-center cursor-pointer"
                  >
                    <img src={design.dataUrl} alt={design.name} className="max-w-full max-h-full object-contain" />
                  </button>
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setReadyDesigns((prev) => prev.filter((item) => item.id !== design.id));
                      if (activeArtworkId === design.id) setActiveArtworkId('studio');
                    }}
                    title="Quitar diseño de la lista"
                    className="absolute top-0.5 right-0.5 hidden group-hover:flex p-0.5 rounded bg-stone-950/90 text-stone-300 hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* 1. Ubicación / Zona Precalibrada sobre el Soporte */}
          <div className="bg-stone-950 border border-stone-800 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-stone-200">
                Ubicación en {product.name}
              </span>
              <span className="text-[10px] font-mono text-emerald-400">
                {product.physicalWidthCm}×{product.physicalHeightCm} cm
              </span>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {product.zones.map((z) => (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => {
                    setSelectedZoneId(z.id);
                    setOffsetXPercent(0);
                    setOffsetYPercent(0);
                    setScaleMultiplier(1);
                  }}
                  className={`p-2.5 rounded-lg border text-left transition cursor-pointer ${
                    selectedZoneId === z.id
                      ? 'bg-emerald-500/15 border-emerald-500 text-white'
                      : 'border-stone-800 text-stone-400 hover:bg-stone-800/50'
                  }`}
                >
                  <div className="text-xs font-bold flex items-center justify-between">
                    <span>{z.label}</span>
                    <span className="text-[10px] font-mono text-emerald-300">
                      ~{z.recommendedWidthCm} cm
                    </span>
                  </div>
                </button>
              ))}
            </div>

            <label className="flex items-center justify-between text-[11px] text-stone-300 pt-1 cursor-pointer">
              <span>Usar tamaño estándar de esta zona</span>
              <input
                type="checkbox"
                checked={useZoneRecommendedSize}
                onChange={(e) => setUseZoneRecommendedSize(e.target.checked)}
                className="w-3.5 h-3.5 accent-emerald-400 rounded"
              />
            </label>
          </div>

          {/* 2. Color del Producto / Prenda / Taza / Libro */}
          <div className="bg-stone-950 border border-stone-800 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-stone-200 flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-emerald-400" />
                Color Fotorrealista del Soporte
              </span>
              <input
                type="color"
                value={productColor}
                onChange={(e) => setProductColor(e.target.value)}
                className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
              />
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {MOCKUP_COLOR_SWATCHES.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  onClick={() => setProductColor(sw.hex)}
                  title={sw.name}
                  className={`py-1.5 px-2 rounded-lg border text-[10px] font-medium flex items-center gap-1.5 transition cursor-pointer ${
                    productColor.toLowerCase() === sw.hex.toLowerCase()
                      ? 'border-emerald-400 bg-stone-800 text-white'
                      : 'border-stone-800 bg-stone-900 text-stone-300 hover:bg-stone-800'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full border border-stone-500 shrink-0"
                    style={{ backgroundColor: sw.hex }}
                  />
                  <span className="truncate">{sw.name.split(' ')[0]}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 3. Escala Física, Posición y Rotación Cilíndrica 3D */}
          <div className="bg-stone-950 border border-stone-800 rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-stone-200">
                Ajuste Físico y Perspectiva
              </span>
              <button
                type="button"
                onClick={() => {
                  setScaleMultiplier(1);
                  setOffsetXPercent(0);
                  setOffsetYPercent(0);
                  setRotationDeg(0);
                }}
                className="text-[10px] text-emerald-400 hover:underline flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Restablecer
              </button>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-stone-300">Medida real en soporte:</span>
                <span className="text-emerald-400 font-mono font-bold">
                  {placement.effectiveWidthCm} × {placement.effectiveHeightCm} cm
                </span>
              </div>
              <input
                type="range"
                min="0.35"
                max="1.85"
                step="0.05"
                value={scaleMultiplier}
                onChange={(e) => setScaleMultiplier(Number(e.target.value))}
                className="w-full accent-emerald-400"
              />
            </div>

            {isCylindrical ? (
              <div className="space-y-2 pt-1 border-t border-stone-800">
                <div className="flex justify-between text-xs">
                  <span className="text-stone-300">
                    {selectedProductId === 'mug-wrap'
                      ? 'Giro 360° (Cilindro + Asa en 180°):'
                      : 'Giro 3D del Soporte:'}
                  </span>
                  <span className="text-amber-300 font-mono font-bold">{rotationDeg}°</span>
                </div>
                <input
                  type="range"
                  min="-180"
                  max="180"
                  step="1"
                  value={rotationDeg}
                  onChange={(e) => setRotationDeg(Number(e.target.value))}
                  className="w-full accent-amber-400"
                />
                {selectedProductId === 'mug-wrap' && (
                  <>
                    <div className="grid grid-cols-4 gap-1 text-[10px]">
                      {[
                        { label: 'Frente 0°', deg: 0 },
                        { label: 'Der+Asa', deg: -75 },
                        { label: 'Izq+Asa', deg: 75 },
                        { label: 'Asa 180°', deg: 180 }
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setMugTripleView(false);
                            setRotationDeg(preset.deg);
                          }}
                          className={`py-1 px-1.5 rounded border font-semibold transition cursor-pointer ${
                            rotationDeg === preset.deg && !mugTripleView
                              ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                              : 'bg-stone-900 border-stone-800 text-stone-400 hover:text-white'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px] text-stone-400 leading-tight">
                      Estándar 11oz (Ø 8.2cm · 25.76cm circunf.): plantilla óptima de <strong>20.0 × 8.8 cm</strong> con <strong>1.8 cm libres</strong> sin tinta a cada lado del asa.
                    </p>
                    <button
                      type="button"
                      onClick={() => setMugTripleView((v) => !v)}
                      className={`w-full py-2 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        mugTripleView
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                          : 'bg-stone-900 border-stone-700 text-stone-300 hover:bg-stone-800'
                      }`}
                    >
                      <Columns className="w-3.5 h-3.5" />
                      <span>
                        {mugTripleView
                          ? 'Vista Triple Activa (Izq · Centro · Der)'
                          : 'Ver Taza Completa en 3 Ángulos'}
                      </span>
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-stone-800">
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-stone-400">Desplaz. X</span>
                    <span className="text-stone-200 font-mono">{offsetXPercent}%</span>
                  </div>
                  <input
                    type="range"
                    min="-30"
                    max="30"
                    step="0.5"
                    value={offsetXPercent}
                    onChange={(e) => setOffsetXPercent(Number(e.target.value))}
                    className="w-full accent-emerald-400"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-stone-400">Desplaz. Y</span>
                    <span className="text-stone-200 font-mono">{offsetYPercent}%</span>
                  </div>
                  <input
                    type="range"
                    min="-30"
                    max="30"
                    step="0.5"
                    value={offsetYPercent}
                    onChange={(e) => setOffsetYPercent(Number(e.target.value))}
                    className="w-full accent-emerald-400"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 4. Subir Fotografía de Producto Propia del Taller (Smart-Mockup Custom) */}
          {selectedProductId !== 'mug-wrap' && selectedProductId !== 'mug-bottom' && (
            <div className="bg-stone-950 border border-stone-800 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-stone-200">
                  Fotografía Base de Estudio
                </span>
                {customPhotoUrl && (
                  <button
                    type="button"
                    onClick={() => setCustomPhotoUrl(null)}
                    className="text-[10px] text-emerald-400 hover:underline"
                  >
                    Usar foto oficial
                  </button>
                )}
              </div>
              <label className="w-full py-2 px-3 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-xs font-semibold text-stone-200 flex items-center justify-center gap-2 cursor-pointer transition">
                <Upload className="w-3.5 h-3.5 text-emerald-400" />
                <span>Subir Foto de Tu Propio Producto</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleUploadCustomProductPhoto}
                  className="sr-only"
                />
              </label>
              <p className="text-[10px] text-stone-500 leading-tight">
                Sube una foto de una prenda o artículo blanco sobre fondo oscuro y el motor fusionará sus arrugas reales con tu diseño.
              </p>
            </div>
          )}

          {/* 5. Datos Personalizados para la Ficha de Aprobación de Cliente */}
          <div className="bg-stone-950 border border-stone-800 rounded-xl p-3.5 space-y-2.5">
            <span className="text-xs font-bold text-stone-200 block">
              Datos para Ficha de Aprobación
            </span>
            <input
              type="text"
              placeholder="Nombre del Cliente / Empresa"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              className="w-full rounded-lg bg-stone-900 border border-stone-800 px-2.5 py-1.5 text-xs text-white placeholder:text-stone-500"
            />
            <input
              type="text"
              placeholder="Nota (ej. Poliamida negra / Taza AAA)"
              value={customNotes}
              onChange={(e) => setCustomNotes(e.target.value)}
              className="w-full rounded-lg bg-stone-900 border border-stone-800 px-2.5 py-1.5 text-xs text-white placeholder:text-stone-500"
            />
          </div>
        </aside>

        {/* ESCENARIO CENTRAL INTERACTIVO DEL MOCKUP */}
        <div className="flex-1 relative flex flex-col items-center justify-center p-6 bg-stone-950 overflow-hidden">
          {/* Controles flotantes de Iluminación de Estudio y Acabado */}
          <div className="absolute top-4 right-5 z-10 flex items-center gap-2">
            <div className="flex items-center bg-stone-900/95 border border-stone-700 rounded-xl p-1 text-[11px] shadow-xl">
              {[
                { id: 'dark', label: 'Estudio Oscuro' },
                { id: 'concrete', label: 'Concreto Urbano' },
                { id: 'warm', label: 'Taller Madera' },
                { id: 'light', label: 'Catálogo Claro' },
                { id: 'emerald', label: 'Estudio Marca' }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStudioTheme(t.id)}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
                    studioTheme === t.id
                      ? 'bg-emerald-500 text-stone-950'
                      : 'text-stone-300 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center bg-stone-900/95 border border-stone-700 rounded-xl p-1 text-[11px] shadow-xl">
              {[
                { id: 'matte', label: 'Acabado Mate' },
                { id: 'gloss', label: 'Satinado / Brillo' }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFinishMode(f.id)}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
                    finishMode === f.id
                      ? 'bg-amber-400 text-stone-950'
                      : 'text-stone-300 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Lienzo Fotorrealista 2.5D / 3D Interactivo */}
          <div className="relative w-full max-w-4xl aspect-[4/3] rounded-2xl border border-stone-800 shadow-2xl overflow-hidden bg-stone-900 flex items-center justify-center">
            <canvas
              ref={canvasRef}
              width={1120}
              height={840}
              onMouseDown={handlePointerDown}
              onMouseMove={handlePointerMove}
              onMouseUp={handlePointerUp}
              onMouseLeave={handlePointerUp}
              className="w-full h-full object-contain cursor-grab active:cursor-grabbing"
            />

            {/* Leyenda inferior interactiva sobre el lienzo */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-stone-950/90 border border-stone-700/80 px-4 py-1.5 text-xs text-stone-200 flex items-center gap-3 shadow-xl pointer-events-none">
              <span className="font-bold text-emerald-400">{product.name}</span>
              <span className="text-stone-600">•</span>
              <span>Zona: {placement.zone.label}</span>
              <span className="text-stone-600">•</span>
              <span className="font-mono text-amber-300">
                Estampado: {placement.effectiveWidthCm} × {placement.effectiveHeightCm} cm
              </span>
              <span className="text-stone-600">•</span>
              <span className="text-stone-400 text-[11px]">
                {isCylindrical
                  ? 'Arrastra horizontalmente para girar cilindro y asa en 3D'
                  : 'Arrastra sobre la fotografía para mover posición'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
