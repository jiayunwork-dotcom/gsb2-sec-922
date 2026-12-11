#!/usr/bin/env node
// 生产构建包装器，保证同步到站点根目录的 dist/ 可以直接发布：
//
// 1. 构建在临时目录里完成，与 dist/ 隔离——即便这个检出目录跑过 npm run dev，
//    开发版脚本（HMR 客户端、localhost 地址）也不会混进发布产物；
// 2. source map 只留在发布目录之外的 .build-maps/，dist/ 里没有 .map 文件，
//    脚本和样式里的 sourceMappingURL 注释也会被剥掉，因此不会泄露 src/ 源码原文；
// 3. dist/ 只保留本次和上一次发布页面会加载的文件（页面、脚本、样式、Worker），
//    更早发布遗留的文件会被清掉；
// 4. 上一次发布引用、但已被人从 dist/ 删掉的文件会让构建以非零状态退出并列出清单。
//
// 体积报告（scripts/size-report.mjs）从 .build-maps/ 读映射做字节归属。

import { spawn } from 'node:child_process';
import { rm, mkdir, readdir, readFile, writeFile, copyFile, unlink, mkdtemp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PARCEL = path.join(ROOT, 'node_modules', '.bin', 'parcel');

const SCRIPT_TAG = /<script\b[^>]*\bsrc="?([^"\s>]+)"?[^>]*>/g;
const STYLE_TAG = /<link\b[^>]*\brel="?stylesheet"?[^>]*\bhref="?([^"\s>]+)"?[^>]*>/g;
const IMPORTMAP_TAG = /<script\b[^>]*type="?importmap"?[^>]*>(.*?)<\/script>/s;
const MAP_COMMENT = /\n?\/\/[#@] sourceMappingURL=[^\s'"*]+|\n?\/\*[#@] sourceMappingURL=[^*]+\*\/\s*$/g;
const DEV_MARKERS = ['HMR', 'parcelhmr', 'localhost', '127.0.0.1'];

const localPath = (ref) => (/^[a-z][\w+.-]*:/i.test(ref) ? null : ref.split(/[?#]/)[0].replace(/^\//, ''));

// 页面会加载的全部文件：直接引用的脚本/样式 + importmap 里的按需模块和 Worker。
export function pageReferences(html) {
  const scripts = [...html.matchAll(SCRIPT_TAG)].map((m) => localPath(m[1])).filter(Boolean);
  const styles = [...html.matchAll(STYLE_TAG)].map((m) => localPath(m[1])).filter(Boolean);
  const mapTag = IMPORTMAP_TAG.exec(html);
  const imports = mapTag ? Object.values(JSON.parse(mapTag[1]).imports || {}) : [];
  const lazy = imports.map(localPath).filter((ref) => ref && !scripts.includes(ref));
  return [...new Set([...scripts, ...styles, ...lazy])];
}

async function listHtml(dir) {
  return (await readdir(dir)).filter((name) => name.endsWith('.html')).sort();
}

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else out.push(path.relative(dir, full).split(path.sep).join('/'));
  }
  return out;
}

// 读取上一次发布的清单（页面及其引用文件），并核对这些文件是否还在 dist/ 里。
async function previousRelease(manifestFile, distDir) {
  if (!existsSync(manifestFile)) return { files: [], missing: [] };
  const manifest = JSON.parse(await readFile(manifestFile, 'utf8'));
  const files = [...new Set(manifest.files || [])].sort();
  const missing = files.filter((rel) => !existsSync(path.join(distDir, rel)));
  return { files, missing };
}

async function runParcel(projectRoot, stageDir, cacheDir) {
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [PARCEL, 'build', '--dist-dir', stageDir, '--cache-dir', cacheDir], {
      cwd: projectRoot,
      stdio: 'inherit',
    });
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`parcel build 退出码 ${code}`))));
  });
}

// 把 source map 移到发布目录之外，并剥掉脚本/样式里的 sourceMappingURL 注释。
async function detachMaps(stageDir, mapsDir) {
  await rm(mapsDir, { recursive: true, force: true });
  await mkdir(mapsDir, { recursive: true });
  const moved = [];
  for (const rel of await walk(stageDir)) {
    if (rel.endsWith('.map')) {
      await copyFile(path.join(stageDir, rel), path.join(mapsDir, path.basename(rel)));
      await unlink(path.join(stageDir, rel));
      moved.push(rel);
      continue;
    }
    if (rel.endsWith('.js') || rel.endsWith('.css')) {
      const file = path.join(stageDir, rel);
      const code = await readFile(file, 'utf8');
      await writeFile(file, code.replace(MAP_COMMENT, ''));
    }
  }
  return moved;
}

// 临时目录里的产物必须是纯生产版：开发版带 HMR 运行时和本地服务地址，也不许带映射注释。
export async function assertNoDevArtifacts(dir) {
  const offenders = [];
  for (const rel of await walk(dir)) {
    if (!rel.endsWith('.js') && !rel.endsWith('.html') && !rel.endsWith('.css')) continue;
    const code = await readFile(path.join(dir, rel), 'utf8');
    if (rel.endsWith('.map') || code.includes('sourceMappingURL=')) offenders.push(`${rel}（含 sourceMappingURL）`);
    for (const marker of DEV_MARKERS) {
      if (code.includes(marker)) offenders.push(`${rel}（含开发标记 ${marker}）`);
    }
  }
  if (offenders.length) throw new Error(`构建产物里发现开发版内容，已拒绝发布：\n${offenders.map((o) => `  - ${o}`).join('\n')}`);
}

// options：projectRoot（默认仓库根）、distDir、mapsDir、stateDir、cacheDir、stagePrefix。
export async function runBuild(options = {}) {
  const projectRoot = options.projectRoot || ROOT;
  const distDir = options.distDir || path.join(projectRoot, 'dist');
  const mapsDir = options.mapsDir || path.join(projectRoot, '.build-maps');
  const stateDir = options.stateDir || path.join(projectRoot, '.build-state');
  const cacheDir = options.cacheDir || path.join(projectRoot, '.build-cache');
  const stagePrefix = options.stagePrefix || path.join(projectRoot, '.build-stage-');
  const manifestFile = path.join(stateDir, 'previous-manifest.json');

  const { files: previousFiles, missing } = await previousRelease(manifestFile, distDir);
  if (missing.length) {
    throw new Error(`上一次发布需要的文件已从 ${path.basename(distDir)}/ 缺失，构建中止：\n${missing.map((rel) => `  - ${rel}`).join('\n')}`);
  }

  const stageDir = await mkdtemp(stagePrefix);
  try {
    await runParcel(projectRoot, stageDir, cacheDir);
    await detachMaps(stageDir, mapsDir);
    await assertNoDevArtifacts(stageDir);

    // 本次发布的页面引用清单，供下一次构建核对。
    const currentFiles = [];
    for (const html of await listHtml(stageDir)) {
      currentFiles.push(html, ...pageReferences(await readFile(path.join(stageDir, html), 'utf8')));
    }
    const keep = new Set([...previousFiles, ...currentFiles]);

    await mkdir(distDir, { recursive: true });
    // 清掉不属于本次/上一次发布的遗留文件（早期版本的脚本、样式、映射等）。
    for (const rel of await walk(distDir)) {
      if (!keep.has(rel)) await rm(path.join(distDir, rel), { force: true });
    }
    // 发布本次构建产物（覆盖同名文件）。
    for (const rel of await walk(stageDir)) {
      const target = path.join(distDir, rel);
      await mkdir(path.dirname(target), { recursive: true });
      await copyFile(path.join(stageDir, rel), target);
    }

    await mkdir(stateDir, { recursive: true });
    await writeFile(manifestFile, `${JSON.stringify({ files: [...new Set(currentFiles)].sort() }, null, 2)}\n`);
    return { distDir, mapsDir, manifestFile, currentFiles: [...new Set(currentFiles)].sort() };
  } finally {
    await rm(stageDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runBuild().catch((error) => {
    process.stderr.write(`build: ${error.message}\n`);
    process.exit(1);
  });
}
