import { loadPixelImage, loadSceneMeta } from "./assets";
import type { FrameBuffer, PixelImage } from "./framebuffer";
import { Palette } from "./palette";
import { createToggleLayer } from "./toggleLayer";
import type {
  Hotspot,
  LayerSpec,
  Point,
  Rect,
  SceneControls,
  SceneDefinition,
  SceneMeta,
  SceneSounds,
  ToggleControl,
} from "./types";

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
  /** `undefined` for a silent scene. */
  readonly sounds: SceneSounds | undefined;
  update(stepSeconds: number): void;
  draw(frame: FrameBuffer): void;
  /** The front-most hotspot under `point`, if any. */
  hotspotAt(point: Point): Hotspot | undefined;
  /** Runs the click handler of the hotspot under `point`. */
  click(point: Point): void;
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

  const toggles = new Map<string, ToggleControl>();
  const layers = await Promise.all(
    setup.layers.map((spec) => createLayer(spec, image, (id, control) => {
      if (toggles.has(id)) {
        throw new Error(`Scene "${definition.id}" has two toggle layers with id "${id}"`);
      }
      toggles.set(id, control);
    })),
  );

  const controls: SceneControls = {
    toggle(id) {
      const control = toggles.get(id);
      if (!control) {
        throw new Error(`Scene "${definition.id}" has no toggle layer "${id}"`);
      }
      return control;
    },
  };

  const hotspotAt = (point: Point): Hotspot | undefined =>
    setup.hotspots.findLast((hotspot) => contains(hotspot.area, point));

  return {
    definition,
    meta,
    palette,
    sounds: setup.sounds,
    update(stepSeconds) {
      for (const layer of layers) layer.update(stepSeconds);
    },
    draw(frame) {
      frame.clear(meta.background);
      for (const layer of layers) layer.draw(frame);
    },
    hotspotAt,
    click(point) {
      hotspotAt(point)?.onClick(point, controls);
    },
  };
}

function contains(area: Rect, point: Point): boolean {
  return point.x >= area.x && point.x < area.x + area.w && point.y >= area.y && point.y < area.y + area.h;
}

async function createLayer(
  spec: LayerSpec,
  image: (file: string) => Promise<PixelImage>,
  registerToggle: (id: string, control: ToggleControl) => void,
): Promise<Layer> {
  switch (spec.kind) {
    case "image": {
      const picture = await image(spec.src);
      return { update: () => {}, draw: (frame) => frame.drawImage(picture) };
    }
    case "toggle": {
      const [on, off] = await Promise.all([image(spec.on), image(spec.off)]);
      const layer = createToggleLayer({
        on,
        off,
        initiallyOn: spec.initiallyOn,
        transitionSeconds: spec.transitionSeconds,
      });
      registerToggle(spec.id, layer.control);
      return layer;
    }
    case "effect":
      return spec.effect;
  }
}
