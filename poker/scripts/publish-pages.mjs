import { cp, readdir, rename, rm } from 'node:fs/promises';

const project = new URL('../', import.meta.url);
const output = new URL('dist/', project);
const assets = new URL('assets/', project);
const builtAssets = new URL('assets/', output);
const builtFiles = await readdir(builtAssets);

// The branch publishes /poker directly. Copy new assets before updating the entry page.
await cp(builtAssets, assets, { recursive: true });
await cp(new URL('favicon.svg', output), new URL('favicon.svg', project));
const temporaryIndex = new URL('index.html.tmp', project);
await cp(new URL('index.html', output), temporaryIndex);
await rename(temporaryIndex, new URL('index.html', project));

for (const file of await readdir(assets)) {
  if (!builtFiles.includes(file) && /^index-[\w-]+\.(?:css|js)$/.test(file)) {
    await rm(new URL(file, assets));
  }
}
