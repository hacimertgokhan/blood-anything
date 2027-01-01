import { Layer, names } from "./engine.js";

export function orderedLayers() {
  const visited = new Set();
  const layers = [];
  function visit(layer) {
    if (visited.has(layer.name)) return;
    for (const dep of layer.deps) visit(dep);
    visited.add(layer.name);
    layers.push(layer);
  }
  for (const name of names()) visit(new Layer(name));
  if (!layers.length) throw new Error("No layers found. Run bridge first.");
  return layers;
}

export function verify() {
  const layers = orderedLayers();
  // Check every recording before executing any project commands.
  for (const layer of layers) {
    try {
      layer.baseline();
    } catch (error) {
      throw new Error(layer.name + ": " + error.message);
    }
  }
  return layers.map((layer) => {
    try {
      return { name: layer.name, ...layer.gate() };
    } catch (error) {
      throw new Error(layer.name + ": " + error.message);
    }
  });
}
