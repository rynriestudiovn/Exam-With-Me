import fs from 'node:fs';
import path from 'node:path';
import * as ResEdit from 'resedit';

/**
 * Patch Windows executable resources (icon + version info) without Wine.
 * electron-builder runs this after packaging when `win.signAndEditExecutable` is false.
 */
export function patchWindowsExe({
  exePath,
  iconPath,
  version = '1.0.0',
  productName = 'Exam With Me',
  companyName = 'Rynrie Studio',
  description = '',
  copyright = '',
}) {
  if (!fs.existsSync(exePath)) throw new Error(`Không tìm thấy tệp thực thi: ${exePath}`);
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);

  if (iconPath && fs.existsSync(iconPath)) {
    const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(iconPath));
    const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
    const targets = groups.length ? groups : [{ id: 1, lang: 1033 }];
    for (const group of targets) {
      ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
        res.entries,
        group.id,
        group.lang || 1033,
        iconFile.icons.map((item) => item.data)
      );
    }
  }

  const viList = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
  if (viList.length) {
    const vi = viList[0];
    const parts = String(version)
      .split('.')
      .map((part) => Number.parseInt(part, 10) || 0);
    const [major = 1, minor = 0, patch = 0, build = 0] = parts;
    vi.setFileVersion(major, minor, patch, build, 1033);
    vi.setProductVersion(major, minor, patch, build, 1033);
    vi.setStringValues(
      { lang: 1033, codepage: 1200 },
      {
        FileDescription: description || productName,
        ProductName: productName,
        CompanyName: companyName,
        LegalCopyright: copyright || `Copyright © ${new Date().getFullYear()} ${companyName}`,
        InternalName: productName,
        OriginalFilename: path.basename(exePath),
      }
    );
    vi.outputToResourceEntries(res.entries);
  }

  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
}

export default async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  const appInfo = context.packager.appInfo;
  const exePath = path.join(context.appOutDir, `${appInfo.productFilename}.exe`);
  const iconPath = path.join(context.packager.projectDir, 'build', 'icon.ico');
  patchWindowsExe({
    exePath,
    iconPath,
    version: appInfo.version,
    productName: appInfo.productName,
    companyName: appInfo.companyName || 'Rynrie Studio',
    description: appInfo.description || appInfo.productName,
    copyright: appInfo.copyright || '',
  });
  console.log(`  • patched Windows resources: ${path.basename(exePath)}`);
}
