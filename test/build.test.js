import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { runBuild, pageReferences, assertNoDevArtifacts } from '../scripts/build.mjs';
import { sizeReport } from '../scripts/size-report.mjs';

const PROJECT_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PARCEL = path.join(PROJECT_ROOT, 'node_modules', '.bin', 'parcel');

async function makeWorkspace(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'build-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const distDir = path.join(root, 'dist');
  const mapsDir = path.join(root, '.build-maps');
  const stateDir = path.join(root, '.build-state');
  const cacheDir = path.join(root, '.build-cache');
  const stagePrefix = path.join(root, '.build-stage-');
  await mkdir(distDir, { recursive: true });
  return { root, distDir, mapsDir, stateDir, cacheDir, stagePrefix, build: () => runBuild({
    projectRoot: PROJECT_ROOT, distDir, mapsDir, stateDir, cacheDir, stagePrefix,
  }) };
}

async function distFiles(dir) {
  return (await readdir(dir)).sort();
}

function assertCleanRelease(dir, files) {
  for (const name of files) {
    assert.ok(!name.endsWith('.map'), `${name}：发布目录里不应有 .map 文件`);
  }
}

test('生产构建：dist 里没有 .map、sourceMappingURL、开发标记，映射留在外部目录', async (t) => {
  const { distDir, mapsDir, build } = await makeWorkspace(t);
  await build();
  const files = await distFiles(distDir);
  assertCleanRelease(distDir, files);
  assert.ok(files.some((f) => f.endsWith('.html')), '至少有一个页面');
  assert.ok(files.some((f) => f.endsWith('.js')), '至少有一个脚本');
  assert.ok(files.some((f) => f.endsWith('.css')), '至少有一个样式');
  // 同一批产物在外部映射目录里能找到同名 .map。
  const maps = await readdir(mapsDir);
  assert.ok(maps.length > 0 && maps.every((f) => f.endsWith('.map')));
  for (const js of files.filter((f) => f.endsWith('.js'))) {
    assert.ok(maps.includes(`${js}.map`), `${js} 的映射应在外部目录`);
    const code = await readFile(path.join(distDir, js), 'utf8');
    assert.ok(!code.includes('sourceMappingURL='), `${js} 不应带 sourceMappingURL 注释`);
    for (const marker of ['HMR', 'parcelhmr', 'localhost', '127.0.0.1']) {
      assert.ok(!code.includes(marker), `${js} 不应包含开发标记 ${marker}`);
    }
  }
  // 防护函数本身在干净目录上应当通过。
  await assertNoDevArtifacts(distDir);
});

test('跑过 dev 的检出目录再构建：开发版脚本和 localhost 被清掉，页面引用生产版', async (t) => {
  const { root, distDir, build } = await makeWorkspace(t);
  const port = 43000 + Math.floor(Math.random() * 500);
  const dev = spawn(process.execPath, [PARCEL, '--port', String(port), '--dist-dir', distDir, '--cache-dir', path.join(root, '.dev-cache')], {
    cwd: PROJECT_ROOT,
    stdio: 'ignore',
  });
  t.after(() => { dev.kill(); });
  // 等开发服务器把带 HMR 的开发版产物写进同一个 dist。
  await new Promise((resolve, reject) => {
    const timer = setInterval(async () => {
      try {
        const files = await readdir(distDir);
        if (files.some((f) => f.endsWith('.js'))) {
          const devJs = files.find((f) => f.endsWith('.js'));
          const code = await readFile(path.join(distDir, devJs), 'utf8');
          if (code.includes('HMR') || code.includes('localhost')) {
            clearInterval(timer);
            resolve();
          }
        }
      } catch { /* 还没写完，继续等 */ }
    }, 200);
    setTimeout(() => { clearInterval(timer); reject(new Error('开发服务器未在 30 秒内产出开发版文件')); }, 30_000);
  });
  dev.kill();
  await new Promise((resolve) => dev.on('exit', resolve));

  await build();
  const files = await distFiles(distDir);
  assert.ok(!files.some((f) => f.endsWith('.map')), '开发版 .map 不应留在发布目录');
  const html = await readFile(path.join(distDir, 'index.html'), 'utf8');
  for (const ref of pageReferences(html)) {
    const code = await readFile(path.join(distDir, ref), 'utf8');
    for (const marker of ['HMR', 'parcelhmr', 'localhost', '127.0.0.1', 'sourceMappingURL=']) {
      assert.ok(!code.includes(marker), `${ref} 不应包含 ${marker}`);
    }
  }
});

test('连续发布：只保留本次和上一次发布的文件，更早的遗留被清掉', async (t) => {
  const { distDir, build } = await makeWorkspace(t);
  const first = await build();
  const firstFiles = new Set(await distFiles(distDir));

  const second = await build();
  const afterSecond = new Set(await distFiles(distDir));
  // 第二次发布后，第一次发布的页面引用文件都还在（页面本身同名覆盖）。
  for (const rel of first.currentFiles) assert.ok(afterSecond.has(rel), `上一次发布的 ${rel} 应保留`);

  // 模拟更早发布遗留的脚本和映射。
  await writeFile(path.join(distDir, 'legacy.old.js'), '// orphan');
  await writeFile(path.join(distDir, 'legacy.old.js.map'), '{}');
  const third = await build();
  const afterThird = new Set(await distFiles(distDir));
  assert.ok(!afterThird.has('legacy.old.js'), '更早发布的脚本应被清掉');
  assert.ok(!afterThird.has('legacy.old.js.map'), '更早发布的映射应被清掉');
  // 上一次（第二次）发布的文件仍保留。
  for (const rel of second.currentFiles) assert.ok(afterThird.has(rel), `上一次发布的 ${rel} 应保留`);
  // 本次发布的文件齐全。
  for (const rel of third.currentFiles) assert.ok(afterThird.has(rel), `本次发布的 ${rel} 应存在`);
  // 第一次发布独有的文件（若第二次已不再引用）应被清掉。
  for (const rel of firstFiles) {
    if (!second.currentFiles.includes(rel) && !third.currentFiles.includes(rel)) {
      assert.ok(!afterThird.has(rel), `仅更早发布使用的 ${rel} 应被清掉`);
    }
  }
});

test('上一次发布要用的文件被删：构建非零退出并列出缺失文件，dist 保持残缺前原样', async (t) => {
  const { distDir, build } = await makeWorkspace(t);
  await build();
  const files = await distFiles(distDir);
  const victim = files.find((f) => f.endsWith('.js'));
  await rm(path.join(distDir, victim));
  const before = await distFiles(distDir);

  await assert.rejects(build(), (error) => {
    assert.ok(error.message.includes(victim), `错误信息应列出缺失文件 ${victim}`);
    assert.ok(error.message.includes('缺失'), '错误信息应说明是缺失中止');
    return true;
  });
  // 构建中止，没有留下半成品或新产物。
  assert.deepEqual(await distFiles(distDir), before);
});

test('构建后体积报告的首屏字节数与 dist 实际文件大小一致，且按 src 源文件分开列出', async (t) => {
  const { distDir, mapsDir, build } = await makeWorkspace(t);
  await build();
  const report = await sizeReport(distDir, mapsDir);
  for (const [pageName, page] of Object.entries(report.pages)) {
    let actual = 0;
    for (const f of page.firstScreen.files) {
      const size = (await readFile(path.join(distDir, f.file))).length;
      assert.equal(f.bytes, size, `${pageName} 的 ${f.file} 报告字节数应等于实际大小`);
      actual += size;
    }
    assert.equal(page.firstScreen.bytes, actual, `${pageName} 首屏合计应等于实际文件之和`);
    const srcEntries = Object.keys(page.sources).filter((s) => s.startsWith('src/'));
    assert.ok(srcEntries.length > 0, `${pageName} 应能按 src/ 下源文件分开列出字节`);
  }
});
