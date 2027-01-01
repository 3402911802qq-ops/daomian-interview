import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { packager } from '@electron/packager';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');
const mainSource = path.join(root, 'desktop', 'main.cjs');
const iconFile = path.join(root, 'build', 'icon.ico');
const stageDir = path.join(root, '.tools', 'desktop-stage');
const outDir = path.join(root, 'release');
const zipDir = path.join(root, '.tools', 'electron-download');

if (!existsSync(path.join(distDir, 'index.html'))) {
  console.error('未找到 dist/index.html，请先运行 pnpm build 生成前端产物。');
  process.exit(1);
}
if (!existsSync(mainSource)) {
  console.error('未找到 desktop/main.cjs。');
  process.exit(1);
}

rmSync(stageDir, { recursive: true, force: true });
mkdirSync(stageDir, { recursive: true });
cpSync(mainSource, path.join(stageDir, 'main.cjs'));

const stagePackage = {
  name: 'daomian',
  productName: '到面',
  version: '1.0.0',
  description: '到面 · 面向 O2O 岗位的 AI 面试模拟器',
  main: 'main.cjs',
  author: 'Daomian contributors',
  license: 'MIT',
};
writeFileSync(path.join(stageDir, 'package.json'), JSON.stringify(stagePackage, null, 2), 'utf8');

/** @type {import('@electron/packager').Options} */
const options = {
  dir: stageDir,
  name: 'Daomian',
  executableName: 'Daomian',
  appVersion: '1.0.0',
  electronVersion: '45.8.3',
  platform: 'win32',
  arch: 'x64',
  out: outDir,
  overwrite: true,
  asar: true,
  prune: false,
  appCopyright: 'Copyright © 2027 Daomian contributors',
  extraResource: [distDir],
  win32metadata: {
    CompanyName: 'Daomian contributors',
    FileDescription: '到面 · O2O 面试模拟器',
    ProductName: '到面',
    OriginalFilename: 'Daomian.exe',
    InternalName: 'Daomian',
    'requested-execution-level': 'asInvoker',
  },
};

if (existsSync(iconFile)) {
  options.icon = iconFile;
} else {
  console.warn('未找到 build/icon.ico，将使用 Electron 默认图标。');
}

if (existsSync(zipDir)) {
  options.electronZipDir = zipDir;
}

console.log('正在打包 Windows 桌面应用…');
const outputs = await packager(options);
console.log('打包完成：');
for (const item of outputs) {
  console.log(` - ${item}`);
}
