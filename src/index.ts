import * as xb from 'xrblocks';

import { resolveClientProductImageUrl } from './assets/productImages.ts';
import { OyoPlatformScene } from './scene/OyoPlatformScene.ts';
import { registerStudioImageUrlResolver } from './services/studioMockupRenderer.ts';
import { DomWorkspaceOverlay } from './ui/DomWorkspaceOverlay.ts';

document.addEventListener('DOMContentLoaded', async () => {
  registerStudioImageUrlResolver(resolveClientProductImageUrl);
  const rootEl = document.getElementById('root') ?? document.body;
  new DomWorkspaceOverlay(rootEl);

  const options = new xb.Options();
  options.setAppTitle('OYO AI');
  options.setAppDescription(
    'منصة OYO AI للتصميم والطباعة والتغليف الذكي بتجربة تسوق سلسة ومعاينة 3D في اليمن والخليج.'
  );
  options.enableReticles();

  xb.add(new OyoPlatformScene());
  await xb.init(options);
});
