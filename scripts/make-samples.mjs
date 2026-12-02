// Generates placeholder photos for the example stacks. Safe to delete once you add real photos.
import sharp from 'sharp';
import fs from 'node:fs';

const scene = (sky1, sky2, hill1, hill2, water) => `
<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200">
  <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky1}"/><stop offset="1" stop-color="${sky2}"/></linearGradient></defs>
  <rect width="1600" height="1200" fill="url(#s)"/>
  <circle cx="1180" cy="330" r="110" fill="#fff" opacity=".55"/>
  <path d="M0 720 L260 470 L460 640 L720 380 L1000 660 L1260 500 L1600 700 V1200 H0Z" fill="${hill1}"/>
  <path d="M0 860 L340 690 L640 820 L980 650 L1340 830 L1600 760 V1200 H0Z" fill="${hill2}"/>
  ${water ? `<rect y="930" width="1600" height="270" fill="${water}"/><path d="M620 1010 q90 -30 180 0 l-30 18 h-120z" fill="#e07a3f"/>` : ''}
</svg>`;

const out = async (file, svg, gps) => {
  fs.mkdirSync(file.split('/').slice(0, -1).join('/'), { recursive: true });
  let img = sharp(Buffer.from(svg)).jpeg({ quality: 80 });
  if (gps) img = img.withExif({ IFD3: gps });
  await img.toFile(file);
};

const G = 'src/content/gallery';
// GPS here points at a lake just as a demo of the map feature.
const lake = { GPSLatitudeRef: 'N', GPSLatitude: '44/1 8/1 0/1', GPSLongitudeRef: 'W', GPSLongitude: '73/1 52/1 0/1' };
await out(`${G}/outdoors/kayaking/kayaking-2026-11-30/1.jpg`, scene('#f6c79a', '#f4efe6', '#4f7a63', '#2f5a45', '#5b8fa8'), lake);
await out(`${G}/outdoors/kayaking/kayaking-2026-11-30/2.jpg`, scene('#9cc3d5', '#eaf3f6', '#6b8f7b', '#3d6652', '#4a7f99'), lake);
await out(`${G}/outdoors/kayaking/kayaking-2026-11-30/3.jpg`, scene('#e9a07a', '#f8e3cf', '#56705f', '#33503f', '#3f6c84'));
await out(`${G}/outdoors/hiking/fall-hike-2026-10-12/1.jpg`, scene('#f2b56b', '#fbe9d2', '#a3562f', '#6b3a22'));
await out(`${G}/outdoors/hiking/fall-hike-2026-10-12/2.jpg`, scene('#d9c6a5', '#f4efe6', '#8a6b3d', '#4f3d24'));
await out(`${G}/food/made-by-vinny/sunday-sauce/1.jpg`, scene('#f3d9b1', '#fff6ea', '#c2475a', '#8e2e3e'));
await out(`${G}/art/oil-painting/first-landscape/1.jpg`, scene('#b8b0e0', '#efe9ff', '#5e6fa3', '#384a7a'));
await out(`${G}/soccer/sunday-league/1.jpg`, scene('#a8d1f0', '#eef6fb', '#4c9a52', '#2f7a3a'));
console.log('done');
