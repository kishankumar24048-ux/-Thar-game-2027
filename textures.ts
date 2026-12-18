import * as THREE from 'three';

export interface ProceduralTextures {
  tireAlbedo: THREE.CanvasTexture;
  tireBump: THREE.CanvasTexture;
  tireSidewallAlbedo: THREE.CanvasTexture;
  tireSidewallBump: THREE.CanvasTexture;
  roadAlbedo: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  roadRoughness: THREE.CanvasTexture;
  highwayAlbedo: THREE.CanvasTexture;
  highwayBump: THREE.CanvasTexture;
  highwayRoughness: THREE.CanvasTexture;
  terrainDetail: THREE.CanvasTexture;
  terrainBump: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  stoneWallAlbedo: THREE.CanvasTexture;
  roofTileAlbedo: THREE.CanvasTexture;
  glassFacadeAlbedo: THREE.CanvasTexture;
  glassFacadeEmissive: THREE.CanvasTexture;
  apartmentFacadeAlbedo: THREE.CanvasTexture;
  apartmentFacadeEmissive: THREE.CanvasTexture;
  sidewalkPaverAlbedo: THREE.CanvasTexture;
  zebraCrossingAlbedo: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  mudTrack: THREE.CanvasTexture;
  grilleBump: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const rand = seededRand(4049);

  // 1. Mud-Terrain Tire Tread Albedo & Bump
  const [tColCanvas, tColCtx] = makeCanvas(512, 512);
  const [tBumpCanvas, tBumpCtx] = makeCanvas(512, 512);

  tColCtx.fillStyle = '#151518';
  tColCtx.fillRect(0, 0, 512, 512);
  tBumpCtx.fillStyle = '#1a1a1a';
  tBumpCtx.fillRect(0, 0, 512, 512);

  const rows = 18;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const drawLug = (x: number, w: number, h: number, slant: number, lightCol: string, bumpVal: string) => {
      tColCtx.fillStyle = lightCol;
      tColCtx.beginPath();
      tColCtx.moveTo(x, y + 3);
      tColCtx.lineTo(x + w, y + 3 + slant);
      tColCtx.lineTo(x + w, y + 3 + h + slant);
      tColCtx.lineTo(x, y + 3 + h);
      tColCtx.closePath();
      tColCtx.fill();

      tBumpCtx.fillStyle = bumpVal;
      tBumpCtx.beginPath();
      tBumpCtx.moveTo(x, y + 3);
      tBumpCtx.lineTo(x + w, y + 3 + slant);
      tBumpCtx.lineTo(x + w, y + 3 + h + slant);
      tBumpCtx.lineTo(x, y + 3 + h);
      tBumpCtx.closePath();
      tBumpCtx.fill();
    };

    const stag = (r % 2) * 8;
    // Aggressive shoulder blocks
    drawLug(8, 114, rowH * 0.66, 9, '#26262b', '#e5e5e5');
    drawLug(390, 114, rowH * 0.66, -9, '#26262b', '#e5e5e5');
    // Staggered inner tread blocks
    drawLug(142 + stag, 94, rowH * 0.6, 5, '#222226', '#cccccc');
    drawLug(276 - stag, 94, rowH * 0.6, -5, '#222226', '#cccccc');
  }

  // Rubber micro-grain
  for (let i = 0; i < 1200; i++) {
    tColCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.18)';
    tColCtx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }

  const tireAlbedo = new THREE.CanvasTexture(tColCanvas);
  tireAlbedo.colorSpace = THREE.SRGBColorSpace;
  tireAlbedo.wrapS = THREE.RepeatWrapping;
  tireAlbedo.wrapT = THREE.RepeatWrapping;
  tireAlbedo.repeat.set(1, 3);
  tireAlbedo.anisotropy = maxAnisotropy;

  const tireBump = new THREE.CanvasTexture(tBumpCanvas);
  tireBump.wrapS = THREE.RepeatWrapping;
  tireBump.wrapT = THREE.RepeatWrapping;
  tireBump.repeat.set(1, 3);
  tireBump.anisotropy = maxAnisotropy;

  // 2. Tire Sidewall Radial Texture + Raised Off-Road Lettering
  const [swColCanvas, swColCtx] = makeCanvas(512, 512);
  const [swBumpCanvas, swBumpCtx] = makeCanvas(512, 512);

  swColCtx.fillStyle = '#18181b';
  swColCtx.fillRect(0, 0, 512, 512);
  swBumpCtx.fillStyle = '#404040';
  swBumpCtx.fillRect(0, 0, 512, 512);

  swColCtx.save();
  swColCtx.translate(256, 256);
  swBumpCtx.save();
  swBumpCtx.translate(256, 256);

  // Side-biter shoulder lugs around outer perimeter
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    swColCtx.save();
    swColCtx.rotate(a);
    swColCtx.fillStyle = '#242429';
    swColCtx.fillRect(195, -9, 56, 18);
    swColCtx.restore();

    swBumpCtx.save();
    swBumpCtx.rotate(a);
    swBumpCtx.fillStyle = '#d4d4d4';
    swBumpCtx.fillRect(195, -9, 56, 18);
    swBumpCtx.restore();
  }

  // Concentric bead & rib rings
  swColCtx.strokeStyle = '#2b2b30';
  swColCtx.lineWidth = 4;
  swColCtx.beginPath();
  swColCtx.arc(0, 0, 152, 0, Math.PI * 2);
  swColCtx.stroke();

  swBumpCtx.strokeStyle = '#999999';
  swBumpCtx.lineWidth = 5;
  swBumpCtx.beginPath();
  swBumpCtx.arc(0, 0, 152, 0, Math.PI * 2);
  swBumpCtx.stroke();

  // Raised white-lettering style off-road tire markings
  const labels = ['THAR M/T 4x4', '33x12.5 R18', 'ALL-TERRAIN', 'MUD-MAX'];
  for (let l = 0; l < 4; l++) {
    const ang = (l / 4) * Math.PI * 2;
    swColCtx.save();
    swColCtx.rotate(ang);
    swColCtx.fillStyle = '#a1a1aa';
    swColCtx.font = 'bold 16px sans-serif';
    swColCtx.textAlign = 'center';
    swColCtx.fillText(labels[l], 0, -170);
    swColCtx.restore();

    swBumpCtx.save();
    swBumpCtx.rotate(ang);
    swBumpCtx.fillStyle = '#ffffff';
    swBumpCtx.font = 'bold 16px sans-serif';
    swBumpCtx.textAlign = 'center';
    swBumpCtx.fillText(labels[l], 0, -170);
    swBumpCtx.restore();
  }
  swColCtx.restore();
  swBumpCtx.restore();

  const tireSidewallAlbedo = new THREE.CanvasTexture(swColCanvas);
  tireSidewallAlbedo.colorSpace = THREE.SRGBColorSpace;
  tireSidewallAlbedo.anisotropy = maxAnisotropy;

  const tireSidewallBump = new THREE.CanvasTexture(swBumpCanvas);
  tireSidewallBump.anisotropy = maxAnisotropy;

  // 3. All-Map City-Style 2-Lane Black Asphalt Road with White Center Line & Edge Borders
  const [rColCanvas, rColCtx] = makeCanvas(512, 1024);
  const [rBumpCanvas, rBumpCtx] = makeCanvas(512, 1024);
  const [rRoughCanvas, rRoughCtx] = makeCanvas(512, 1024);

  rColCtx.fillStyle = '#1c1f24';
  rColCtx.fillRect(0, 0, 512, 1024);
  rBumpCtx.fillStyle = '#808080';
  rBumpCtx.fillRect(0, 0, 512, 1024);
  rRoughCtx.fillStyle = '#9a9a9a';
  rRoughCtx.fillRect(0, 0, 512, 1024);

  // Dark paved shoulders on outer edges
  rColCtx.fillStyle = '#2d3138';
  rColCtx.fillRect(0, 0, 26, 1024);
  rColCtx.fillRect(486, 0, 26, 1024);

  // Subtle dual-lane tire wear bands
  rColCtx.fillStyle = 'rgba(10, 12, 15, 0.28)';
  rColCtx.fillRect(108, 0, 74, 1024);
  rColCtx.fillRect(330, 0, 74, 1024);
  rRoughCtx.fillStyle = '#787878';
  rRoughCtx.fillRect(108, 0, 74, 1024);
  rRoughCtx.fillRect(330, 0, 74, 1024);

  // Fine asphalt stone aggregate grain
  for (let i = 0; i < 8000; i++) {
    const px = rand() * 512;
    const py = rand() * 1024;
    const sz = 1.0 + rand() * 2.1;
    const v = rand();
    rColCtx.fillStyle = v > 0.52 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.16)';
    rColCtx.fillRect(px, py, sz, sz);
    rBumpCtx.fillStyle = v > 0.5 ? 'rgba(200,200,200,0.16)' : 'rgba(60,60,60,0.16)';
    rBumpCtx.fillRect(px, py, sz, sz);
  }

  // Crisp White Outer Border Lines
  rColCtx.fillStyle = '#f1f5f9';
  rColCtx.fillRect(28, 0, 9, 1024);
  rColCtx.fillRect(475, 0, 9, 1024);

  // Bold White Center Stripe (White Patti right down the middle across entire map!)
  rColCtx.fillStyle = '#ffffff';
  rColCtx.fillRect(249, 0, 14, 1024);

  const roadAlbedo = new THREE.CanvasTexture(rColCanvas);
  roadAlbedo.colorSpace = THREE.SRGBColorSpace;
  roadAlbedo.wrapS = THREE.ClampToEdgeWrapping;
  roadAlbedo.wrapT = THREE.RepeatWrapping;
  roadAlbedo.anisotropy = maxAnisotropy;

  const roadBump = new THREE.CanvasTexture(rBumpCanvas);
  roadBump.wrapS = THREE.ClampToEdgeWrapping;
  roadBump.wrapT = THREE.RepeatWrapping;
  roadBump.anisotropy = maxAnisotropy;

  const roadRoughness = new THREE.CanvasTexture(rRoughCanvas);
  roadRoughness.wrapS = THREE.ClampToEdgeWrapping;
  roadRoughness.wrapT = THREE.RepeatWrapping;
  roadRoughness.anisotropy = maxAnisotropy;

  // 3b. 4-Lane Express Highway Black Asphalt Texture (with bright white center divider & lane stripes)
  const [hwColCanvas, hwColCtx] = makeCanvas(512, 1024);
  const [hwBumpCanvas, hwBumpCtx] = makeCanvas(512, 1024);
  const [hwRoughCanvas, hwRoughCtx] = makeCanvas(512, 1024);

  hwColCtx.fillStyle = '#1b1e23';
  hwColCtx.fillRect(0, 0, 512, 1024);
  hwBumpCtx.fillStyle = '#808080';
  hwBumpCtx.fillRect(0, 0, 512, 1024);
  hwRoughCtx.fillStyle = '#9a9a9a';
  hwRoughCtx.fillRect(0, 0, 512, 1024);

  // Subtle paved shoulders on outer edges
  hwColCtx.fillStyle = '#2d3138';
  hwColCtx.fillRect(0, 0, 22, 1024);
  hwColCtx.fillRect(490, 0, 22, 1024);

  // 4-Lane subtle tire-wear bands
  hwColCtx.fillStyle = 'rgba(10, 12, 15, 0.28)';
  for (const lx of [68, 184, 326, 442]) {
    hwColCtx.fillRect(lx - 18, 0, 36, 1024);
    hwRoughCtx.fillStyle = '#787878';
    hwRoughCtx.fillRect(lx - 18, 0, 36, 1024);
  }

  // Fine asphalt stone aggregate grain
  for (let i = 0; i < 9000; i++) {
    const px = rand() * 512;
    const py = rand() * 1024;
    const sz = 1 + rand() * 2.2;
    const v = rand();
    hwColCtx.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.16)';
    hwColCtx.fillRect(px, py, sz, sz);
    hwBumpCtx.fillStyle = v > 0.5 ? 'rgba(200,200,200,0.18)' : 'rgba(60,60,60,0.18)';
    hwBumpCtx.fillRect(px, py, sz, sz);
  }

  // Crisp White Outer Shoulder Lines
  hwColCtx.fillStyle = '#f1f5f9';
  hwColCtx.fillRect(22, 0, 7, 1024);
  hwColCtx.fillRect(483, 0, 7, 1024);

  // Crisp White Center Double Patti (Center Median Divider Stripe!)
  hwColCtx.fillStyle = '#ffffff';
  hwColCtx.fillRect(246, 0, 8, 1024);
  hwColCtx.fillRect(258, 0, 8, 1024);

  // Dashed White Lane Dividers separating Lane 1|2 and Lane 3|4
  hwColCtx.fillStyle = '#f8fafc';
  for (let y = 0; y < 1024; y += 128) {
    hwColCtx.fillRect(134, y + 18, 7, 68);
    hwColCtx.fillRect(371, y + 18, 7, 68);
  }

  const highwayAlbedo = new THREE.CanvasTexture(hwColCanvas);
  highwayAlbedo.colorSpace = THREE.SRGBColorSpace;
  highwayAlbedo.wrapS = THREE.ClampToEdgeWrapping;
  highwayAlbedo.wrapT = THREE.RepeatWrapping;
  highwayAlbedo.anisotropy = maxAnisotropy;

  const highwayBump = new THREE.CanvasTexture(hwBumpCanvas);
  highwayBump.wrapS = THREE.ClampToEdgeWrapping;
  highwayBump.wrapT = THREE.RepeatWrapping;
  highwayBump.anisotropy = maxAnisotropy;

  const highwayRoughness = new THREE.CanvasTexture(hwRoughCanvas);
  highwayRoughness.wrapS = THREE.ClampToEdgeWrapping;
  highwayRoughness.wrapT = THREE.RepeatWrapping;
  highwayRoughness.anisotropy = maxAnisotropy;

  // 4. Tiling Organic Terrain Detail & Bump Texture (Grass Blades, Soil & Pebbles)
  const [tdCanvas, tdCtx] = makeCanvas(512, 512);
  const [tbCanvas, tbCtx] = makeCanvas(512, 512);
  tdCtx.fillStyle = '#c8c8c0';
  tdCtx.fillRect(0, 0, 512, 512);
  tbCtx.fillStyle = '#7c7c7c';
  tbCtx.fillRect(0, 0, 512, 512);

  // Organic soil/turf patches
  for (let i = 0; i < 420; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 6 + rand() * 22;
    const isLight = rand() > 0.45;
    tdCtx.fillStyle = isLight ? 'rgba(235,240,220,0.12)' : 'rgba(65,58,42,0.16)';
    tdCtx.beginPath();
    tdCtx.arc(x, y, r, 0, Math.PI * 2);
    tdCtx.fill();

    tbCtx.fillStyle = isLight ? 'rgba(180,180,180,0.14)' : 'rgba(70,70,70,0.14)';
    tbCtx.beginPath();
    tbCtx.arc(x, y, r, 0, Math.PI * 2);
    tbCtx.fill();
  }

  // Crisp grass strokes & soil pebbles
  for (let i = 0; i < 11000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const len = 2 + rand() * 6;
    const ang = (rand() - 0.5) * 0.9;
    const shade = rand();
    tdCtx.strokeStyle = shade > 0.55
      ? 'rgba(245,250,230,0.22)'
      : shade > 0.2
      ? 'rgba(55,68,40,0.24)'
      : 'rgba(85,68,48,0.24)';
    tdCtx.lineWidth = 1 + rand() * 1.4;
    tdCtx.beginPath();
    tdCtx.moveTo(x, y);
    tdCtx.lineTo(x + Math.sin(ang) * len, y - Math.cos(ang) * len);
    tdCtx.stroke();

    tbCtx.fillStyle = shade > 0.5 ? 'rgba(230,230,230,0.32)' : 'rgba(35,35,35,0.32)';
    tbCtx.fillRect(x, y, 2, 2);
  }

  const terrainDetail = new THREE.CanvasTexture(tdCanvas);
  terrainDetail.colorSpace = THREE.SRGBColorSpace;
  terrainDetail.wrapS = THREE.RepeatWrapping;
  terrainDetail.wrapT = THREE.RepeatWrapping;
  terrainDetail.repeat.set(58, 58);
  terrainDetail.anisotropy = maxAnisotropy;

  const terrainBump = new THREE.CanvasTexture(tbCanvas);
  terrainBump.wrapS = THREE.RepeatWrapping;
  terrainBump.wrapT = THREE.RepeatWrapping;
  terrainBump.repeat.set(58, 58);
  terrainBump.anisotropy = maxAnisotropy;

  // 5. Timber Bridge Wood Planks Texture
  const [wCanvas, wCtx] = makeCanvas(256, 512);
  wCtx.fillStyle = '#5c432c';
  wCtx.fillRect(0, 0, 256, 512);
  for (let y = 0; y < 512; y += 32) {
    wCtx.fillStyle = rand() > 0.5 ? '#694d34' : '#4e3824';
    wCtx.fillRect(0, y + 2, 256, 28);
    wCtx.fillStyle = '#291c11';
    wCtx.fillRect(0, y, 256, 2);
  }
  const woodAlbedo = new THREE.CanvasTexture(wCanvas);
  woodAlbedo.colorSpace = THREE.SRGBColorSpace;
  woodAlbedo.wrapS = THREE.RepeatWrapping;
  woodAlbedo.wrapT = THREE.RepeatWrapping;
  woodAlbedo.anisotropy = maxAnisotropy;

  // 5b. Village Stone & Mud-Plaster Wall Texture
  const [stCanvas, stCtx] = makeCanvas(512, 512);
  stCtx.fillStyle = '#8b7e6d';
  stCtx.fillRect(0, 0, 512, 512);
  const rowHStone = 42;
  for (let row = 0; row < 13; row++) {
    const y = row * rowHStone;
    let x = (row % 2) * -32;
    while (x < 512) {
      const bw = 48 + rand() * 44;
      const tone = 115 + Math.floor(rand() * 45);
      stCtx.fillStyle = `rgb(${tone + 12}, ${tone + 4}, ${tone - 10})`;
      stCtx.fillRect(x + 3, y + 3, bw - 6, rowHStone - 6);
      x += bw;
    }
  }
  const stoneWallAlbedo = new THREE.CanvasTexture(stCanvas);
  stoneWallAlbedo.colorSpace = THREE.SRGBColorSpace;
  stoneWallAlbedo.wrapS = THREE.RepeatWrapping;
  stoneWallAlbedo.wrapT = THREE.RepeatWrapping;
  stoneWallAlbedo.repeat.set(2, 1.5);
  stoneWallAlbedo.anisotropy = maxAnisotropy;

  // 5c. Village Terracotta Clay Tile / Corrugated Roof Texture
  const [rfCanvas, rfCtx] = makeCanvas(512, 512);
  rfCtx.fillStyle = '#7c3a27';
  rfCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    for (let x = 0; x < 512; x += 28) {
      const v = rand();
      rfCtx.fillStyle = v > 0.6 ? '#8e4530' : v > 0.25 ? '#6e3221' : '#5b291b';
      rfCtx.fillRect(x + 1, y + 1, 26, 30);
    }
    rfCtx.fillStyle = 'rgba(20,10,6,0.35)';
    rfCtx.fillRect(0, y, 512, 3);
  }
  const roofTileAlbedo = new THREE.CanvasTexture(rfCanvas);
  roofTileAlbedo.colorSpace = THREE.SRGBColorSpace;
  roofTileAlbedo.wrapS = THREE.RepeatWrapping;
  roofTileAlbedo.wrapT = THREE.RepeatWrapping;
  roofTileAlbedo.repeat.set(3, 2);
  roofTileAlbedo.anisotropy = maxAnisotropy;

  // 6. Soft Radial Contact Shadow Texture
  const [sCanvas, sCtx] = makeCanvas(256, 256);
  const grad = sCtx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(10, 8, 6, 0.88)');
  grad.addColorStop(0.55, 'rgba(10, 8, 6, 0.45)');
  grad.addColorStop(1, 'rgba(10, 8, 6, 0.0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(sCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 7. Mud / Dirt Tire Track Decal Texture
  const [mCanvas, mCtx] = makeCanvas(128, 128);
  mCtx.clearRect(0, 0, 128, 128);
  mCtx.fillStyle = 'rgba(38, 25, 16, 0.7)';
  for (let i = 0; i < 6; i++) {
    const yy = i * 21 + 3;
    mCtx.fillRect(14, yy, 42, 12);
    mCtx.fillRect(72, yy + 6, 42, 12);
  }
  const mudTrack = new THREE.CanvasTexture(mCanvas);
  mudTrack.colorSpace = THREE.SRGBColorSpace;
  mudTrack.anisotropy = maxAnisotropy;

  // 8. Mesh Grille Honeycomb Bump
  const [gCanvas, gCtx] = makeCanvas(128, 128);
  gCtx.fillStyle = '#333333';
  gCtx.fillRect(0, 0, 128, 128);
  gCtx.fillStyle = '#cfcfcf';
  for (let y = 0; y < 128; y += 12) {
    for (let x = 0; x < 128; x += 12) {
      gCtx.fillRect(x + ((y / 12) % 2) * 6, y, 6, 6);
    }
  }
  const grilleBump = new THREE.CanvasTexture(gCanvas);
  grilleBump.wrapS = THREE.RepeatWrapping;
  grilleBump.wrapT = THREE.RepeatWrapping;
  grilleBump.repeat.set(4, 3);

  // 9. Modern Skyscraper Glass Curtain-Wall Albedo & Night Emissive
  const [glCanvas, glCtx] = makeCanvas(512, 512);
  const [glEmCanvas, glEmCtx] = makeCanvas(512, 512);
  glCtx.fillStyle = '#0f172a';
  glCtx.fillRect(0, 0, 512, 512);
  glEmCtx.fillStyle = '#000000';
  glEmCtx.fillRect(0, 0, 512, 512);

  const floors = 16;
  const cols = 12;
  const flH = 512 / floors;
  const colW = 512 / cols;
  for (let r = 0; r < floors; r++) {
    // Concrete/aluminum spandrel slab band
    glCtx.fillStyle = '#334155';
    glCtx.fillRect(0, r * flH, 512, 7);
    for (let c = 0; c < cols; c++) {
      const x = c * colW + 3;
      const y = r * flH + 8;
      const w = colW - 6;
      const h = flH - 10;
      const skyTint = rand();
      glCtx.fillStyle = skyTint > 0.6 ? '#2563eb' : skyTint > 0.3 ? '#0284c7' : '#1e3a5f';
      glCtx.fillRect(x, y, w, h);
      glCtx.fillStyle = 'rgba(224, 242, 254, 0.25)';
      glCtx.fillRect(x + 2, y + 2, w * 0.45, h * 0.6);

      // Lit offices/apartments at night (~58% occupancy)
      if (rand() > 0.42) {
        const warm = rand() > 0.3;
        glEmCtx.fillStyle = warm ? '#fde68a' : '#bae6fd';
        glEmCtx.fillRect(x + 1, y + 1, w - 2, h - 2);
      }
    }
  }
  const glassFacadeAlbedo = new THREE.CanvasTexture(glCanvas);
  glassFacadeAlbedo.colorSpace = THREE.SRGBColorSpace;
  glassFacadeAlbedo.wrapS = THREE.RepeatWrapping;
  glassFacadeAlbedo.wrapT = THREE.RepeatWrapping;
  glassFacadeAlbedo.anisotropy = maxAnisotropy;

  const glassFacadeEmissive = new THREE.CanvasTexture(glEmCanvas);
  glassFacadeEmissive.colorSpace = THREE.SRGBColorSpace;
  glassFacadeEmissive.wrapS = THREE.RepeatWrapping;
  glassFacadeEmissive.wrapT = THREE.RepeatWrapping;
  glassFacadeEmissive.anisotropy = maxAnisotropy;

  // 10. Modern Apartment / Hotel Concrete + Window + Balcony Facade
  const [apCanvas, apCtx] = makeCanvas(512, 512);
  const [apEmCanvas, apEmCtx] = makeCanvas(512, 512);
  apCtx.fillStyle = '#d6d3d1';
  apCtx.fillRect(0, 0, 512, 512);
  apEmCtx.fillStyle = '#000000';
  apEmCtx.fillRect(0, 0, 512, 512);

  for (let r = 0; r < 10; r++) {
    const y0 = r * (512 / 10);
    // Horizontal architectural slab band
    apCtx.fillStyle = '#9ca3af';
    apCtx.fillRect(0, y0, 512, 8);
    for (let c = 0; c < 8; c++) {
      const x0 = c * (512 / 8) + 7;
      const w = 512 / 8 - 14;
      const h = 512 / 10 - 18;
      // Window glass
      apCtx.fillStyle = '#1e293b';
      apCtx.fillRect(x0, y0 + 10, w, h);
      // Warm interior glow at night
      if (rand() > 0.48) {
        apEmCtx.fillStyle = rand() > 0.25 ? '#fbbf24' : '#fef3c7';
        apEmCtx.fillRect(x0 + 2, y0 + 12, w - 4, h - 4);
      }
      // Window frame & sill
      apCtx.fillStyle = '#475569';
      apCtx.fillRect(x0 + w * 0.48, y0 + 10, 3, h);
      apCtx.fillStyle = '#57534e';
      apCtx.fillRect(x0 - 2, y0 + 10 + h - 4, w + 4, 5);
    }
  }
  const apartmentFacadeAlbedo = new THREE.CanvasTexture(apCanvas);
  apartmentFacadeAlbedo.colorSpace = THREE.SRGBColorSpace;
  apartmentFacadeAlbedo.wrapS = THREE.RepeatWrapping;
  apartmentFacadeAlbedo.wrapT = THREE.RepeatWrapping;
  apartmentFacadeAlbedo.anisotropy = maxAnisotropy;

  const apartmentFacadeEmissive = new THREE.CanvasTexture(apEmCanvas);
  apartmentFacadeEmissive.colorSpace = THREE.SRGBColorSpace;
  apartmentFacadeEmissive.wrapS = THREE.RepeatWrapping;
  apartmentFacadeEmissive.wrapT = THREE.RepeatWrapping;
  apartmentFacadeEmissive.anisotropy = maxAnisotropy;

  // 11. Interlocking Sidewalk Paver Tiles & Indian Yellow-Black Kerb Edge
  const [swalkCanvas, swalkCtx] = makeCanvas(256, 256);
  swalkCtx.fillStyle = '#9ca3af';
  swalkCtx.fillRect(0, 0, 256, 256);
  const tileSz = 32;
  for (let ty = 0; ty < 256; ty += tileSz) {
    for (let tx = 0; tx < 256; tx += tileSz) {
      const alt = ((tx / tileSz) + (ty / tileSz)) % 2 === 0;
      swalkCtx.fillStyle = alt ? '#b4b8bf' : '#959ba4';
      swalkCtx.fillRect(tx + 2, ty + 2, tileSz - 4, tileSz - 4);
    }
  }
  const sidewalkPaverAlbedo = new THREE.CanvasTexture(swalkCanvas);
  sidewalkPaverAlbedo.colorSpace = THREE.SRGBColorSpace;
  sidewalkPaverAlbedo.wrapS = THREE.RepeatWrapping;
  sidewalkPaverAlbedo.wrapT = THREE.RepeatWrapping;
  sidewalkPaverAlbedo.repeat.set(24, 2);
  sidewalkPaverAlbedo.anisotropy = maxAnisotropy;

  // 12. Crisp Zebra Crossing Stripes Texture
  const [zbCanvas, zbCtx] = makeCanvas(512, 128);
  zbCtx.clearRect(0, 0, 512, 128);
  zbCtx.fillStyle = '#f8fafc';
  for (let x = 12; x < 500; x += 48) {
    zbCtx.fillRect(x, 10, 24, 108);
  }
  const zebraCrossingAlbedo = new THREE.CanvasTexture(zbCanvas);
  zebraCrossingAlbedo.colorSpace = THREE.SRGBColorSpace;
  zebraCrossingAlbedo.anisotropy = maxAnisotropy;

  return {
    tireAlbedo,
    tireBump,
    tireSidewallAlbedo,
    tireSidewallBump,
    roadAlbedo,
    roadBump,
    roadRoughness,
    highwayAlbedo,
    highwayBump,
    highwayRoughness,
    terrainDetail,
    terrainBump,
    woodAlbedo,
    stoneWallAlbedo,
    roofTileAlbedo,
    glassFacadeAlbedo,
    glassFacadeEmissive,
    apartmentFacadeAlbedo,
    apartmentFacadeEmissive,
    sidewalkPaverAlbedo,
    zebraCrossingAlbedo,
    contactShadow,
    mudTrack,
    grilleBump,
    dispose: () => {
      tireAlbedo.dispose();
      tireBump.dispose();
      tireSidewallAlbedo.dispose();
      tireSidewallBump.dispose();
      roadAlbedo.dispose();
      roadBump.dispose();
      roadRoughness.dispose();
      highwayAlbedo.dispose();
      highwayBump.dispose();
      highwayRoughness.dispose();
      terrainDetail.dispose();
      terrainBump.dispose();
      woodAlbedo.dispose();
      stoneWallAlbedo.dispose();
      roofTileAlbedo.dispose();
      glassFacadeAlbedo.dispose();
      glassFacadeEmissive.dispose();
      apartmentFacadeAlbedo.dispose();
      apartmentFacadeEmissive.dispose();
      sidewalkPaverAlbedo.dispose();
      zebraCrossingAlbedo.dispose();
      contactShadow.dispose();
      mudTrack.dispose();
      grilleBump.dispose();
    },
  };
}
