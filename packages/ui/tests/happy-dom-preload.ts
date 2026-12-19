import { GlobalWindow } from "happy-dom";

const win = new GlobalWindow({ url: "http://localhost/" });
const descriptors = Object.getOwnPropertyDescriptors(win);
for (const [key, descriptor] of Object.entries(descriptors)) {
	if (key in globalThis) continue;
	Object.defineProperty(globalThis, key, descriptor);
}

for (const key of [
	"window",
	"document",
	"navigator",
	"location",
	"history",
	"localStorage",
	"sessionStorage",
	"matchMedia",
	"HTMLElement",
	"Element",
	"Node",
	"Event",
	"CustomEvent",
	"MutationObserver",
	"ResizeObserver",
	"requestAnimationFrame",
	"cancelAnimationFrame",
	"getComputedStyle",
	"DOMParser",
	"XMLSerializer",
	"NodeFilter",
	"IS_REACT_ACT_ENVIRONMENT",
]) {
	if (key === "IS_REACT_ACT_ENVIRONMENT") {
		Object.defineProperty(globalThis, key, {
			configurable: true,
			writable: true,
			value: true,
		});
		continue;
	}
	if (!(key in globalThis) && key in win) {
		Object.defineProperty(globalThis, key, {
			configurable: true,
			writable: true,
			value: (win as unknown as Record<string, unknown>)[key],
		});
	}
}

if (!("window" in globalThis)) {
	Object.defineProperty(globalThis, "window", {
		configurable: true,
		writable: true,
		value: win,
	});
}
