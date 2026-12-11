import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, mkdir, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { SourceMapGenerator } from 'source-map';
import { pageAssets, sizeReport } from '../scripts/size-report.mjs';

test('从页面里取首屏资源和 importmap 里的按需脚本', () => {
  const html = '<script type=importmap>{"imports":{"a1":"/lazy.111.js","w2":"/worker.222.js"}}</script>'
    + '<link rel=stylesheet href=/site.333.css><script type=module src=/home.444.js></script>';
  assert.deepEqual(pageAssets(html), { firstScreen: ['home.444.js', 'site.333.css'], lazy: ['lazy.111.js', 'worker.222.js'] });
});

test('按映射把字节归到源文件', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'size-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const code = 'aaaaabbbbbbbbbb';
  const map = new SourceMapGenerator({ file: 'home.js' });
  map.addMapping({ generated: { line: 1, column: 0 }, original: { line: 1, column: 0 }, source: 'src/a.js' });
  map.addMapping({ generated: { line: 1, column: 5 }, original: { line: 1, column: 0 }, source: 'src/b.js' });
  await writeFile(path.join(dir, 'home.js'), `${code}\n//# sourceMappingURL=home.js.map`);
  await writeFile(path.join(dir, 'home.js.map'), map.toString());
  await writeFile(path.join(dir, 'index.html'), '<script type=module src=/home.js></script>');
  const report = await sizeReport(dir);
  const page = report.pages['index.html'];
  assert.equal(page.firstScreen.bytes, code.length + 1 + '//# sourceMappingURL=home.js.map'.length);
  assert.equal(page.sources['src/a.js'], 5);
  assert.equal(page.sources['src/b.js'], 10 + 1);
  assert.equal(page.sources['<unmapped>'], '//# sourceMappingURL=home.js.map'.length);
});

test('映射放在发布目录之外时仍能按源文件归属，且字节数等于 dist 里的实际文件大小', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'size-external-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const distDir = path.join(root, 'dist');
  const mapsDir = path.join(root, '.build-maps');
  await mkdir(distDir);
  await mkdir(mapsDir);
  const code = 'aaaaabbbbbbbbbb';
  const map = new SourceMapGenerator({ file: 'home.js' });
  map.addMapping({ generated: { line: 1, column: 0 }, original: { line: 1, column: 0 }, source: 'src/a.js' });
  map.addMapping({ generated: { line: 1, column: 5 }, original: { line: 1, column: 0 }, source: 'src/b.js' });
  // 发布产物里没有 sourceMappingURL 注释，也没有 .map 文件。
  await writeFile(path.join(distDir, 'home.js'), code);
  await writeFile(path.join(mapsDir, 'home.js.map'), map.toString());
  await writeFile(path.join(distDir, 'index.html'), '<script type=module src=/home.js></script>');
  const report = await sizeReport(distDir, mapsDir);
  const page = report.pages['index.html'];
  assert.equal(page.firstScreen.bytes, (await stat(path.join(distDir, 'home.js'))).size);
  assert.equal(page.firstScreen.files[0].bytes, code.length);
  assert.equal(page.sources['src/a.js'], 5);
  assert.equal(page.sources['src/b.js'], 10);
  assert.equal(page.sources['<unmapped>'], undefined);
});

test('发布目录和外部映射目录都没有映射时整份记为 <no map>', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'size-nomap-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const distDir = path.join(root, 'dist');
  const mapsDir = path.join(root, '.build-maps');
  await mkdir(distDir);
  await mkdir(mapsDir);
  const code = 'console.log(1)';
  await writeFile(path.join(distDir, 'home.js'), code);
  await writeFile(path.join(distDir, 'index.html'), '<script type=module src=/home.js></script>');
  const report = await sizeReport(distDir, mapsDir);
  assert.deepEqual(report.pages['index.html'].sources, { '<no map>': Buffer.byteLength(code) });
});
