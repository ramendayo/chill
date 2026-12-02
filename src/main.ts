const canvas = document.querySelector<HTMLCanvasElement>("#screen");
if (!canvas) {
  throw new Error("#screen canvas not found");
}
