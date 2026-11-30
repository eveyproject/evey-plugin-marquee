// Composition root: wire adapters into the application. This is the only
// file that knows concrete implementations.

import { MarqueeApp } from "./application/MarqueeApp";
import { EveyBridge } from "./adapters/evey/EveyBridge";
import { DomRenderer } from "./adapters/render/DomRenderer";
import { shrinkPoster } from "./adapters/render/shrinkPoster";

new MarqueeApp({
  renderer: new DomRenderer(),
  bridge: new EveyBridge(),
  shrink: shrinkPoster,
}).start();
