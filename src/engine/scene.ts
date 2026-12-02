import { loadPixelImage, loadSceneMeta } from "./assets";
import type { FrameBuffer, PixelImage } from "./framebuffer";
import { Palette } from "./palette";
import type { LayerSpec, SceneDefinition, SceneMeta } from "./types";

/** A layer instance created from a `LayerSpec`. */
interface Layer {
  update(stepSeconds: number): void;
  draw(frame: FrameBuffer): void;
}

/** A loaded scene, ready to be updated and drawn by the loop. */
export interface SceneRuntime {
  readonly definition: SceneDefinition;
  readonly meta: SceneMeta;
  readonly palette: Palette;
  update(stepSeconds: number): void;
  draw(frame: FrameBuffer): void;
}

export async function loadScene(definition: SceneDefinition, baseUrl: string): Promise<SceneRuntime> {
  const assetUrl = (file: string): string => `${baseUrl}${definition.assetDir}/${file}`;

  const meta = await loadSceneMeta(assetUrl("scene.json"));
  const palette = new Palette(meta.palette);
  const setup = definition.setup(meta);

  // Each file is fetched once, even if several layers refer to it.
  const images = new Map<string, Promise<PixelImage>>();
  const image = (file: string): Promise<PixelImage> => {
    let pending = images.get(file);
    if (!pending) {
      pending = loadPixelImage(assetUrl(file), palette);
      images.set(file, pending);
    }
    return pending;
  };

  const layers = await Promise.all(setup.layers.map((spec) => createLayer(spec, image)));

  return {
    definition,
    meta,
    palette,
    update(stepSeconds) {
      for (const layer of layers) layer.update(stepSeconds);
    },
    draw(frame) {
      frame.clear(palette.color(meta.background));
      for (const layer of layers) layer.draw(frame);
    },
  };
}

async function createLayer(spec: LayerSpec, image: (file: string) => Promise<PixelImage>): Promise<Layer> {
  switch (spec.kind) {
    case "image": {
      const picture = await image(spec.src);
      return { update: () => {}, draw: (frame) => frame.drawImage(picture) };
    }
    case "toggle": {
      const [on, off] = await Promise.all([image(spec.on), image(spec.off)]);
      const isOn = spec.initiallyOn;
      return { update: () => {}, draw: (frame) => frame.drawImage(isOn ? on : off) };
    }
  }
}
