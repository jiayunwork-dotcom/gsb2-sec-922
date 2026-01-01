#!/usr/bin/env node
// 发布体积报告：每个页面首屏要下载多少字节，按需加载的脚本有哪些，这些字节分别来自 src 下哪个文件。
//
//   npm run size -- [--dist <目录>] [--json]
//
// 页面以构建目录里的 *.html 为准：首屏 = 页面直接引用的脚本和样式，按需加载 = importmap 里的脚本
// （书评式的延迟模块和 Worker 都在这里）。字节归属读脚本末尾 sourceMappingURL 指向的 source map，
// 按生成代码里每一段映射到的源文件累计 UTF-8 字节；没有映射的部分记在 <unmapped>，找不到映射文件的整份记在 <no map>。

import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SourceMapConsumer } from 'source-map';

const SCRIPT = /<script\b[^>]*\bsrc="?([^"\s>]+)"?[^>]*>/g;
const STYLE = /<link\b[^>]*\brel="?stylesheet"?[^>]*\bhref="?([^"\s>]+)"?[^>]*>/g;
const IMPORTMAP = /<script\b[^>]*type="?importmap"?[^>]*>(.*?)<\/script>/s;

const localPath = (ref) => (/^[a-z][\w+.-]*:/i.test(ref) ? null : ref.split(/[?#]/)[0].replace(/^\//, ''));

export function pageAssets(html) {
  const scripts = [...html.matchAll(SCRIPT)].map((m) => localPath(m[1])).filter(Boolean);
  const styles = [...html.matchAll(STYLE)].map((m) => localPath(m[1])).filter(Boolean);
  const map = IMPORTMAP.exec(html);
  const imports = map ? Object.values(JSON.parse(map[1]).imports || {}) : [];
  const lazy = imports.map(localPath).filter((ref) => ref && !scripts.includes(ref));
  return { firstScreen: [...scripts, ...styles], lazy };
}

async function readOptional(file, encoding) {
  try {
    return await readFile(file, encoding);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function lastMapReference(code) {
  const refs = [...code.matchAll(/[#@] sourceMappingURL=([^\s'"*]+)/g)];
  return refs.length ? refs[refs.length - 1][1] : null;
}

function addTo(totals, key, bytes) {
  if (bytes > 0) totals[key] = (totals[key] || 0) + bytes;
}

// 生成代码按行切开，每行内按映射段的列号切片，切片的 UTF-8 字节数记到该段的源文件上。
export function attribute(code, consumer) {
  const totals = {};
  const lines = code.split('\n');
  const segments = lines.map(() => []);
  consumer.eachMapping((m) => {
    if (m.generatedLine >= 1 && m.generatedLine <= lines.length) {
      segments[m.generatedLine - 1].push({ column: m.generatedColumn, source: m.source });
    }
  });
  lines.forEach((line, index) => {
    const segs = segments[index].sort((a, b) => a.column - b.column);
    let cursor = 0;
    let owner = '<unmapped>';
    for (const seg of segs) {
      addTo(totals, owner, Buffer.byteLength(line.slice(cursor, seg.column)));
      cursor = seg.column;
      owner = seg.source || '<unmapped>';
    }
    addTo(totals, owner, Buffer.byteLength(line.slice(cursor)) + (index < lines.length - 1 ? 1 : 0));
  });
  return totals;
}

async function fileSources(distDir, rel) {
  const buffer = await readOptional(path.join(distDir, rel));
  if (buffer === null) {
    return { bytes: 0, missing: true, sources: {} };
  }
  if (!rel.endsWith('.js')) {
    return { bytes: buffer.length, sources: {} };
  }
  const code = buffer.toString('utf8');
  const ref = lastMapReference(code);
  const raw = ref && !ref.startsWith('data:') ? await readOptional(path.join(distDir, path.dirname(rel), ref), 'utf8') : null;
  if (!raw) {
    return { bytes: buffer.length, sources: { '<no map>': buffer.length } };
  }
  const consumer = await new SourceMapConsumer(JSON.parse(raw));
  try {
    return { bytes: buffer.length, sources: attribute(code, consumer) };
  } finally {
    consumer.destroy();
  }
}

async function pageReport(distDir, htmlName) {
  const { firstScreen, lazy } = pageAssets(await readFile(path.join(distDir, htmlName), 'utf8'));
  const sources = {};
  const describe = async (rel) => {
    const info = await fileSources(distDir, rel);
    for (const [source, bytes] of Object.entries(info.sources)) addTo(sources, source, bytes);
    return { file: rel, bytes: info.bytes, ...(info.missing ? { missing: true } : {}) };
  };
  const first = [];
  for (const rel of firstScreen) first.push(await describe(rel));
  const later = [];
  for (const rel of lazy) later.push(await describe(rel));
  return {
    firstScreen: { files: first, bytes: first.reduce((sum, f) => sum + f.bytes, 0) },
    lazy: later,
    sources,
  };
}

export async function sizeReport(distDir = 'dist') {
  const pages = {};
  const names = (await readdir(distDir)).filter((name) => name.endsWith('.html')).sort();
  for (const name of names) {
    pages[name] = await pageReport(distDir, name);
  }
  return { dist: distDir, pages };
}

function formatReport(report) {
  const out = [];
  for (const [name, page] of Object.entries(report.pages)) {
    out.push(`${name}  首屏 ${page.firstScreen.bytes} B`);
    for (const f of page.firstScreen.files) out.push(`    ${f.file}  ${f.bytes} B${f.missing ? '（缺失）' : ''}`);
    for (const f of page.lazy) out.push(`    按需 ${f.file}  ${f.bytes} B${f.missing ? '（缺失）' : ''}`);
    const top = Object.entries(page.sources).sort((a, b) => b[1] - a[1]);
    for (const [source, bytes] of top) out.push(`      ${source}  ${bytes} B`);
  }
  return out.join('\n');
}

function parseArgs(argv) {
  const args = { distDir: 'dist', json: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--dist' && argv[i + 1]) args.distDir = argv[++i];
    else if (argv[i] === '--json') args.json = true;
    else throw new Error(`用法：npm run size -- [--dist <目录>] [--json]（不认识的参数 ${argv[i]}）`);
  }
  return args;
}

async function main(argv) {
  const args = parseArgs(argv);
  const report = await sizeReport(args.distDir);
  process.stdout.write((args.json ? JSON.stringify(report, null, 2) : formatReport(report)) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`size: ${error.message}\n`);
    process.exitCode = 1;
  });
}
