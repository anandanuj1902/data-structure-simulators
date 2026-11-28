# Architecture & Engineering Design (`DSViz`)

This document explains how **DSViz** is structured, why key engineering choices were made, and how each layer cooperates to turn algorithmic execution into deterministic, scrubbable SVG visualizations.

---

## 1. Architectural Principles

1. **Zero-Build Static Portability**
   Every module uses pure HTML5, CSS3 custom properties, SVG, and vanilla JavaScript organized under a single explicit namespace (`window.DSViz`). This eliminates bundler toolchains and ensures the app works identically across:
   - **GitHub Pages** (`https://...`)
   - **Local HTTP servers** (`http://localhost:...`)
   - **Direct disk launch** (`file:///.../index.html`, where `<script type="module">` is typically blocked by browser CORS policies).

2. **Strict Separation of Algorithm, Timeline, Layout, and Presentation**
   Data structure engines (`DSViz.engines.SegmentTree`, `DSViz.engines.DSU`) contain pure algorithmic logic and emit plain serializable state snapshots — they never touch the DOM or SVG. Renderers are pure functions from `(sceneGroup, StepFrame)` to SVG elements.

3. **Immutable Snapshot Playback (Time-Travel Scrubbing)**
   Instead of mutating DOM animations asynchronously with fragile `setTimeout` chains (which break when pausing, reversing, or changing speed), every algorithm operation runs to completion synchronously in microseconds and emits an ordered array of **immutable `StepFrame` snapshots**.

4. **Plugin-First Extensibility**
   The application shell (`src/ui/app.js`) has zero hard-coded knowledge of Segment Trees or Disjoint Set Unions. It discovers simulators dynamically via `DSViz.registry`.

---

## 2. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Shell["UI Shell (index.html + src/ui/app.js)"]
        Tabs["Simulator Switcher & URL Hash"]
        Controls["Controls Dock Mount"]
        Narration["Step Narration & Phase Badge"]
        Playback["Playback Controls & Scrubber"]
        Inspector["Inspector Tabs: Pseudocode / Memory / History"]
    end

    subgraph Core["Core Engine (src/core/)"]
        Registry["DSViz.registry (Plugin Contract)"]
        Timeline["TimelinePlayer (Immutable StepFrame Cursor)"]
        Layout["DSViz.layout (Tree & Tidy Forest Math)"]
        Viewport["SvgViewport (Pan / Zoom / Fit / Export SVG)"]
    end

    subgraph Plugins["Simulator Plugins (src/simulators/)"]
        SegTree["Segment Tree Plugin + SegmentTreeEngine"]
        DSU["Disjoint Set Union Plugin + DSUEngine"]
        Future["Future Plugins (Fenwick, AVL, Trie, Heap...)"]
    end

    Plugins -->|register| Registry
    Shell -->|discovers| Registry
    Controls -->|triggers op| Plugins
    Plugins -->|emits StepFrame[]| Timeline
    Timeline -->|active StepFrame| Narration
    Timeline -->|active StepFrame| Inspector
    Timeline -->|active StepFrame| Viewport
    Viewport -->|calls renderScene| Plugins
    Plugins -->|computes coordinates| Layout
```

---

## 3. The Immutable Snapshot Timeline Pattern

A common pitfall in algorithm visualizers is tightly coupling algorithm recursion with `async/await sleep()` timers. That approach makes **stepping backward**, **scrubbing a slider**, **replaying past operations**, and **automated unit testing** extremely difficult.

DSViz decouples execution from presentation via **StepFrame recording**:

```mermaid
sequenceDiagram
    participant User
    participant Plugin as Simulator Controller & Engine
    participant App as DSVizApp (History)
    participant Timeline as TimelinePlayer
    participant View as SvgViewport & Inspector

    User->>Plugin: Click "Run Range Query [1, 5]"
    Plugin->>Plugin: Execute algorithm synchronously
    Plugin->>Plugin: Capture immutable StepFrame at each micro-step
    Plugin-->>App: emitOperation({ label, frames[] })
    App->>App: Store frames[] in Operation History
    App->>Timeline: loadFrames(frames, { autoplay: true })
    loop On Play Timer, Step Forward/Back, or Scrubber Drag
        Timeline-->>App: notify(currentIndex, currentFrame)
        App->>View: Render SVG scene, highlight pseudocode line, update memory arrays
    end
```

### `StepFrame` Schema

Every emitted frame follows a uniform contract:

```js
{
  op: 'query',                // Key matching plugin.pseudocode[op]
  phase: 'overlap',           // Semantic badge token: visit | overlap | partial | no-overlap | push-lazy | update | merge | compress | attach | done
  title: 'Total Overlap ...', // Concise headline shown in the narration bar
  description: '...',         // Detailed pedagogical explanation of this micro-step
  pseudocodeLine: 2,          // 0-based active line index highlighted in Pseudocode tab (-1 = none)
  snapshot: {                 // Deep-cloned, immutable state at this exact moment
    // Simulator-specific arrays, nodeStates, edgeStates, activeRange, resultBanner, metrics
  }
}
```

**Benefits:**
- **O(1) Reverse Stepping & Scrubbing**: Jumping from step 18 back to step 4 simply reads `frames[3]` and re-renders.
- **Deterministic History Replay**: Clicking any previous entry in the **History** tab reloads its saved `frames[]` directly into `TimelinePlayer`.
- **Headless Unit Testing**: `tests/test-runner.html` invokes the exact same engine methods (`rangeQuery`, `rangeAdd`, `union`, `find`) with zero UI mocks or async waits.

---

## 4. Plugin Contract (`src/core/registry.js`)

Any simulator registering with `DSViz.registry.register(definition)` supplies:

| Field | Type | Purpose |
| :--- | :--- | :--- |
| `id` | `string` | Unique URL hash key (e.g. `'segment-tree'`, `'dsu'`). |
| `name` / `shortName` | `string` | Full title for header and compact label for top tab bar. |
| `category` / `tagline` | `string` | Descriptive metadata shown in the control sidebar. |
| `legend` | `Array<{ label, token }>` | Color legend pills overlaid on the canvas. |
| `complexity` | `Array<{ op, time, space }>` | Asymptotic complexity quick-reference table. |
| `pseudocode` | `Record<string, string[]>` | Named algorithm listings indexed by `frame.op`. |
| `createController(callbacks)` | `Function` | Instantiates engine state and wires `callbacks.emitOperation`. |
| `renderControls(el, ctrl)` | `Function` | Renders simulator-specific inputs, tabs, and preset chips. |
| `renderScene(svgGroup, frame)` | `Function` | Draws SVG primitives and returns `{ bounds }` for viewport auto-fit. |
| `renderInspector(el, frame, ctrl)` | `Function` | Renders live internal arrays and metrics inside the **Memory** tab. |

See [`docs/ADDING_A_SIMULATOR.md`](ADDING_A_SIMULATOR.md) for a complete contributor template.

---

## 5. Layout Algorithms & Viewport Geometry

### 5.1 Segment Tree Leaf-Aligned Layout (`layoutSegmentTree`)

For an arbitrary base array of length $n \in [1, 16]$ (including non-power-of-two sizes like $n = 6$ or $n = 11$):

- Each leaf index $i \in [0, n - 1]$ is assigned horizontal coordinate:
  $$x_{\text{leaf}}(i) = \text{padX} + i \cdot \text{leafGap}$$
- Every tree node covering interval $[l, r]$ at recursion depth $d$ is placed at:
  $$x(l, r) = \frac{x_{\text{leaf}}(l) + x_{\text{leaf}}(r)}{2}, \qquad y(d) = \text{padY} + d \cdot \text{levelGap}$$

**Zero-Overlap Guarantee:**
Any two distinct nodes at the same depth $d$ cover disjoint intervals $[l_1, r_1]$ and $[l_2, r_2]$ with $r_1 < l_2$. Therefore:
$$\frac{l_2 + r_2}{2} - \frac{l_1 + r_1}{2} \ge l_2 - r_1 \ge 1$$
So centers at the same level are always separated by at least `leafGap > 2 * nodeRadius`, while every leaf aligns vertically above its corresponding cell in the `arr[0..n-1]` strip beneath the tree.

Edges are clipped radially from circle center to circle center using unit vector $(\hat{u}_x, \hat{u}_y)$ so `[l, r]` interval labels positioned directly beneath each circle remain completely unobstructed.

### 5.2 Disjoint Set Forest Layout (`layoutForest`)

`layoutForest(parent)` converts the flat `parent[]` array into an ordered forest of rooted trees (`parent[r] === r`):

1. **Bottom-Up Measurement**: Computes `subtreeWidth[u] = max(minSlot, Σ subtreeWidth[child] + (k - 1) * siblingGap)` and node depth `depthOf[u]`.
2. **Top-Down Placement**: Centers each parent directly above the horizontal span of its children and lays out disjoint component trees left-to-right separated by `treeGap`.
3. **Component Bounding Boxes**: Computes padded bounding boxes for each connected component (`Set #root`), allowing the renderer to frame each disjoint set cleanly.

### 5.3 Pan, Zoom, and Portable SVG Export (`src/core/svg-canvas.js`)

- **Cursor-Centered Zoom**: Given pointer coordinates $(p_x, p_y)$ and scale ratio $r = s_{\text{next}} / s$, the viewport translation updates as:
  $$t_x' = p_x - (p_x - t_x) \cdot r, \qquad t_y' = p_y - (p_y - t_y) \cdot r$$
  keeping the point directly underneath the cursor stationary.
- **Standalone SVG Export**: Clones the live `<svg>`, resets the interactive pan/zoom transform to a clean tightly-cropped `viewBox`, injects a background rect, and snapshots all active CSS custom properties (`--bg-canvas`, `--accent-cyan`, etc.) into an embedded `<style>` block so exported `.svg` files render identically outside the browser.

---

## 6. Data Structure Engine Internals

### 6.1 Segment Tree & Lazy Propagation Invariant

`SegmentTreeEngine` stores nodes in a 1-indexed binary heap array of size `4N` (`left = 2*node`, `right = 2*node + 1`) alongside a parallel `lazy[]` array initialized to `0`.

**Core Lazy Invariant:**
> For every node covering `[l, r]`, `tree[node]` **always** holds the exact aggregate for `[l, r]` incorporating its own `lazy[node]` tag, while `lazy[node]` represents the deferred additive delta still owed to `node`'s proper descendants. Leaves never hold non-zero lazy tags (`lazy[leaf] === 0`).

To preserve this invariant across arbitrary interleavings of operations:

- **Mode-Specific Lazy Application**:
  - `sum`: `tree[node] += delta * (r - l + 1)`
  - `min` / `max`: `tree[node] += delta`
- **Mandatory Push-Down (`push`)**: Whenever an internal node with `lazy[node] !== 0` is descended through during **`rangeQuery`**, **`pointUpdate`**, OR **`rangeAdd`**, `push(node, l, r)` propagates `lazy[node]` to both children and resets `lazy[node] = 0` *before* recursing.
- **Logical Base Array**: `arr[]` is kept synchronized with range additions and point updates so the base array strip always displays the ground-truth element values while tree nodes and violet badges clearly distinguish deferred subtrees.

### 6.2 Disjoint Set Union (Union-Find) Internals

`DSUEngine` maintains three parallel `N`-element arrays: `parent[]`, `rank[]`, and `size[]`.

- **Union Heuristics**:
  - **By Rank**: Attaches the shallower root under the deeper root; increments `rank[winner]` only on equal-rank merges.
  - **By Size**: Attaches the root with fewer elements under the larger root and adds `size[loser]` into `size[winner]`.
  - **Naive**: Sets `parent[rootU] = rootV` unconditionally (allowing sequential unions `0–1, 1–2, ..., (k-1)–k` to construct a textbook depth-$k$ worst-case chain).
- **Two-Phase Path Compression Visualization**:
  1. **Preview Frame**: Identifies all visited nodes on the path whose parent is not already `root` and emits curved dashed violet `previewArcs` showing the impending pointer rewrites.
  2. **Commit Frame**: Mutates `parent[u] = root` for every compressible node, recomputes the tidy forest layout, and highlights the newly compressed edges so the tree visibly collapses into a flat star.

---

## 7. Verification Strategy

Correctness is validated through browser-executable differential and geometric tests in [`tests/test-runner.html`](../tests/test-runner.html):

- **Segment Tree Differential Fuzzing**: Runs **120 randomized interleaved operations** (range queries, point updates, positive & negative lazy range adds) across all 3 modes (`sum`, `min`, `max`) × 5 array sizes (`n = 1, 6, 8, 11, 16`) = **1,800+ operations**, verifying every single query result and final leaf value against an independent brute-force array oracle.
- **DSU Differential Fuzzing**: Runs **100 randomized interleaved operations** (`union`, `find`, `connected`) across all 6 combinations of `(rank | size | naive) × (pathCompression: true | false)` = **600+ operations**, verifying every connectivity answer and component count against an independent adjacency-list BFS oracle.
- **Path Compression Regression Test**: Constructs a depth-7 naive chain, activates path compression, executes `find(0)`, and asserts `compressions === 6` and `maxHeight === 1`.
- **Geometric Non-Overlap Proofs**: Exhaustively verifies pairwise Euclidean center distances `dist >= 2 * nodeRadius + 4` across Segment Trees for every $n \in [1, 16]$ and diverse DSU forest topologies.
