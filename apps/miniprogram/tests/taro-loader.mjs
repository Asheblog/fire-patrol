import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const taroStub = new URL('./taro-stub.mjs', import.meta.url).href;
const sharedDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../packages/shared/dist/esm/index.js');

export async function resolve(specifier, context, nextResolve) {
  if (specifier === '@tarojs/taro') return { url: taroStub, shortCircuit: true };
  if (specifier === '@fire-patrol/shared' && existsSync(sharedDist)) {
    return { url: pathToFileURL(sharedDist).href, shortCircuit: true };
  }
  if (specifier.startsWith('.') && context.parentURL?.startsWith('file:')) {
    const direct = new URL(specifier, context.parentURL);
    if (existsSync(fileURLToPath(direct))) return { url: direct.href, shortCircuit: true };
    for (const ext of ['.ts', '.tsx', '.js']) {
      const candidate = new URL(specifier + ext, context.parentURL);
      if (existsSync(fileURLToPath(candidate))) return { url: candidate.href, shortCircuit: true };
    }
  }
  return nextResolve(specifier, context);
}
