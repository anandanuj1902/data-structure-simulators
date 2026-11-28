# Adding a New Data Structure Simulator

**DSViz** is designed around a lightweight plugin registry (`DSViz.registry`). Adding a new simulator — such as a **Fenwick Tree (Binary Indexed Tree)**, **AVL Tree**, **Binary Heap**, or **Trie** — requires only **one new JavaScript file** and **one `<script>` tag** in `index.html`.

---

## Step 1: Create Your Simulator Module

Create a new file under `src/simulators/`, for example `src/simulators/fenwick-tree.js`:

```js
(function (DSViz) {
  'use strict';

  const { createSvgEl, createEl } = DSViz.utils;

  const PSEUDOCODE = {
    update: [
      'function add(idx, delta):',
      '  while idx <= n:',
      '    bit[idx] += delta',
      '    idx += idx & -idx'
    ],
    query: [
      'function prefixSum(idx):',
      '  sum = 0',
      '  while idx > 0:',
      '    sum += bit[idx]',
      '    idx -= idx & -idx',
      '  return sum'
    ]
  };

  class FenwickEngine {
    constructor(arr) {
      // Initialize internal data structure state
    }

    snapshot(extra = {}) {
      // Return a deep-cloned plain object representing the current state
      return Object.assign({}, extra);
    }

    createIdleFrame() {
      return {
        op: 'query',
        phase: 'idle',
        title: 'Fenwick Tree Ready',
        description: 'Run Prefix Sum or Point Add to inspect binary indexed jumps.',
        pseudocodeLine: -1,
        snapshot: this.snapshot()
      };
    }

    // Implement operations that mutate state and return { frames, result }
  }

  // Expose engine for unit tests in tests/test-runner.html
  DSViz.engines = DSViz.engines || {};
  DSViz.engines.FenwickTree = FenwickEngine;

  DSViz.registry.register({
    id: 'fenwick-tree',
    name: 'Fenwick Tree (BIT)',
    shortName: 'Fenwick Tree',
    category: 'Prefix Query Tree',
    tagline: 'Compact O(log N) prefix sums and point updates via lowest set bit jumps.',
    legend: [
      { label: 'Active Index', token: 'cyan' },
      { label: 'Accumulated / Updated', token: 'emerald' }
    ],
    complexity: [
      { op: 'Build', time: 'O(N)', space: 'O(N)' },
      { op: 'Prefix Sum', time: 'O(log N)', space: 'O(1)' },
      { op: 'Point Add', time: 'O(log N)', space: 'O(1)' }
    ],
    pseudocode: PSEUDOCODE,

    createController(callbacks) {
      const engine = new FenwickEngine([3, 2, -1, 6, 5, 4, -3, 3]);
      return {
        engine,
        getInitialFrames() {
          return [engine.createIdleFrame()];
        }
        // Call callbacks.emitOperation({ label, frames, autoplay: true }) on actions
      };
    },

    renderControls(container, controller) {
      container.innerHTML = '';
      // Mount inputs, operation buttons, and presets using createEl(...)
    },

    renderScene(sceneGroup, frame) {
      // Render SVG nodes/edges/arrays into sceneGroup using createSvgEl(...)
      return { bounds: { x: 0, y: 0, width: 800, height: 420 } };
    },

    renderInspector(container, frame) {
      container.innerHTML = '';
      // Render internal arrays & stats inside the right-hand Memory tab
    }
  });
})(window.DSViz);
```

---

## Step 2: Register the Script in `index.html`

Add your new `<script>` tag right alongside the existing simulator plugins in `index.html`:

```html
  <!-- Registered Simulator Plugins -->
  <script src="src/simulators/segment-tree.js"></script>
  <script src="src/simulators/dsu.js"></script>
  <script src="src/simulators/fenwick-tree.js"></script>
```

The top tab bar, URL hash deep-linking (`#fenwick-tree`), playback controls, history replay, SVG export, and dark/light themes will automatically work out of the box!

---

## Step 3: Add Oracle Tests to `tests/test-runner.html`

Include your script in `tests/test-runner.html` and add randomized differential tests comparing your engine's operations against a simple brute-force reference implementation.

---

## Best Practices for New Simulators

- **Keep snapshots 100% immutable**: Always `.slice()` or `DSViz.utils.deepClone()` arrays/maps before storing them in a `StepFrame`, so backward stepping never shows mutated future state.
- **Use theme CSS variables in SVG**: Reference `var(--node-fill)`, `var(--accent-cyan)`, `var(--accent-emerald)`, `var(--accent-amber)`, `var(--accent-violet)`, and `var(--text-primary)` so both Dark/Light mode and standalone **Export SVG** work seamlessly.
- **Return accurate `{ bounds }`** from `renderScene` so `SvgViewport.fitToBounds()` centers and scales your visualization cleanly across all screen widths.
