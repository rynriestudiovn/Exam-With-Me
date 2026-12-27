import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';

const root = process.cwd();
const svg = fs.readFileSync(path.join(root, 'build', 'icon.svg'));
const pngPath = path.join(root, 'build', 'icon.png');
await sharp(svg).resize(512, 512).png().toFile(pngPath);
const publicDir = path.join(root, 'public');
if (fs.existsSync(publicDir)) {
  await sharp(svg).resize(512, 512).png().toFile(path.join(publicDir, 'icon.png'));
}

const sizes = [256, 128, 64, 48, 32, 16];
const buffers = [];
for (const size of sizes) {
  buffers.push(await sharp(svg).resize(size, size).png().toBuffer());
}
const ico = await pngToIco(buffers);
fs.writeFileSync(path.join(root, 'build', 'icon.ico'), ico);
console.log('Created build/icon.png, build/icon.ico and public/icon.png');
