# DSViz — Interactive Data Structure Simulators

[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-38bdf8?style=for-the-badge)](https://anandanuj1902.github.io/data-structure-simulators/)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero_(Vanilla_JS_+_SVG)-10b981?style=for-the-badge)](#quick-start)
[![License: MIT](https://img.shields.io/badge/License-MIT-a78bfa?style=for-the-badge)](LICENSE)

Interactive, step-by-step renderable visualization simulators for core algorithmic data structures — featuring **Segment Tree (with Lazy Propagation)** and **Disjoint Set Union (Union-Find)**, built on an extensible, zero-dependency plugin architecture.

> **Live Interactive Demo:** [https://anandanuj1902.github.io/data-structure-simulators/](https://anandanuj1902.github.io/data-structure-simulators/)

---

## Visual Previews

### Segment Tree Simulator
![Segment Tree Simulator](docs/assets/segment-tree.png)

### Disjoint Set Union (Union-Find) Simulator
![Disjoint Set Union Simulator](docs/assets/dsu.png)

---

## Key Features

- **Step-by-Step Snapshot Timeline**: Play, pause, step forward/backward (`←` / `→`), adjust playback speed (`0.5×` – `3.0×`), and scrub freely across every micro-step of an algorithm.
- **Synchronized Pseudocode Tracing**: Highlights the exact line of pseudocode executing at every animation frame.
- **Live Internal Memory Inspector**: Inspect underlying arrays (`arr[]`, `tree[]`, `lazy[]` for Segment Tree; `parent[]`, `rank[]`, `size[]`, and connected component groups for DSU) updating in real time.
- **Operation History Replay**: Every executed operation is logged; click any previous entry in the **History** tab to replay its complete step sequence.
- **Interactive Vector Canvas**: Smooth mouse drag panning, scroll-wheel cursor-centered zooming, auto-fit viewport, and one-click **Export SVG** for slides, notes, or documentation.
- **Dark & Light Themes**: Accessible studio-grade dark and light modes with semantic color coding.
- **Zero Build Step**: Pure HTML5, CSS3, SVG, and modular JavaScript — open directly from disk, serve locally, or deploy straight to GitHub Pages.

---

## Quick Start

### Option 1 — Use the Live Hosted App
Open [https://anandanuj1902.github.io/data-structure-simulators/](https://anandanuj1902.github.io/data-structure-simulators/) in any modern browser.
- Jump straight to Segment Tree: `.../#segment-tree`
- Jump straight to Disjoint Set Union: `.../#dsu`

### Option 2 — Run Locally (Zero Dependencies)
Clone the repository and open `index.html` directly in your browser — no Node.js, Python, or bundler required:

```bash
git clone https://github.com/anandanuj1902/data-structure-simulators.git
cd data-structure-simulators
```

Then double-click `index.html` (or open it from your browser's File menu).

### Option 3 — Serve Over Local HTTP (Optional)
If you prefer serving over `localhost`:

```bash
# Python 3
python3 -m http.server 8000

# or Node.js (npx)
npx serve .
```

Then visit `http://localhost:8000/`.

---

## How to Use the Simulators

### 1. Segment Tree Simulator (`#segment-tree`)

The Segment Tree simulator visualizes a 1-indexed binary tree built over a base array `arr[0..n-1]` (supporting 1 to 16 elements, both power-of-2 and non-power-of-2 lengths) with full **Lazy Propagation**.

#### Step-by-Step Guide
1. **Choose an Aggregation Mode**: Switch between **Sum** (`+`), **Min** (`min`), and **Max** (`max`) in the left panel. Changing modes automatically animates rebuilding the tree.
2. **Build from Custom Data**: Type comma- or space-separated integers into **Base Array** (e.g., `2, 5, 1, 4, 9, 3, 7, 6`) and click **Build Tree**, or click **Random** for fresh values.
3. **Run a Range Query `[L, R]`**:
   - Select the **Query** tab, choose bounds `L` and `R`, and click **Run Range Query [L, R]**.
   - Watch how each visited node is color-coded by its recursive overlap case:
     - **Emerald (Total Overlap)**: Node's interval lies completely inside `[L, R]` — returns its cached `tree[node]` value immediately without descending.
     - **Amber (Partial Overlap)**: Node's interval partially intersects `[L, R]` — descends into both children and merges their results.
     - **Slate / Dashed (No Overlap)**: Disjoint interval — pruned immediately, returning the mode identity (`0`, `+∞`, or `-∞`).
4. **Apply a Point Update**:
   - Select **Point Set**, enter `Index` and `New Value`, and click **Apply Point Update**.
   - Follow the `O(log N)` root-to-leaf descent and bottom-up recalculation of ancestor nodes.
5. **Explore Lazy Propagation (`Lazy Add`)**:
   - Click the **Lazy Add Demo** preset (or switch to the **Lazy Add** tab and add a delta to `[1, 5]`).
   - Observe **violet lazy badges** (e.g., `+4`) attached to fully covered internal nodes instead of traversing down to every leaf!
   - Now switch to **Query** and run a Range Query intersecting `[1, 5]` (such as `[2, 4]`) — watch the simulator animate **Push Down (`push`)**, propagating pending lazy tags to children just-in-time before descending!
6. **Inspect Memory**: Open the **Memory** tab on the right to see the flat `arr[]`, 1-indexed `tree[]`, and `lazy[]` arrays side-by-side.

---

### 2. Disjoint Set Union / Union-Find Simulator (`#dsu`)

The DSU simulator renders a live forest of disjoint sets with directed parent pointers (`child → parent`), dashed component cards, root rings, and `rank`/`size` badges.

#### Step-by-Step Guide
1. **Configure Optimizations**:
   - Choose a **Union Heuristic**: **By Rank**, **By Size**, or **Naive** (unbalanced).
   - Toggle **Path Compression** **ON** or **OFF** at any time to compare pointer traversal depth directly.
2. **Run Operations**:
   - **Union**: Merge the sets containing `u` and `v`. Watch `Find(u)` and `Find(v)` trace upward to their roots, compare rank/size, and attach the shallower/smaller tree under the deeper/larger root.
   - **Find**: Trace parent pointers upward from `x` to its root. When Path Compression is enabled on a path of length ≥ 2, watch curved violet preview arcs appear before all traversed nodes flatten straight onto the root!
   - **Connected**: Query whether `u` and `v` share the same set representative.
3. **Recommended Experiment — Watch Path Compression Flatten a Worst-Case Chain**:
   1. Click the **Worst-Case Chain** preset. It builds a skewed depth-7 chain (`0 → 1 → 2 → 3 → 4 → 5 → 6 → 7`) using Naive unions, then automatically enables **Path Compression**.
   2. Switch to the **Find** tab and click **Run Find(x)** for node `0`.
   3. Step through the animation to watch `Find(0)` climb 7 hops to root `7`, preview 6 violet compression shortcuts, and collapse the entire tree from **Max Height = 7** down to **Max Height = 1** in a single call!

---

## Controls & Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Space` | Play / Pause step animation |
| `←` / `→` | Step backward / forward one frame |
| `Home` / `End` | Jump to first / last frame |
| `F` | Fit visualization neatly to viewport |
| `1` / `2` | Switch between Segment Tree and Union-Find |
| `?` | Open / close Keyboard Shortcuts dialog |

- **Pan Canvas**: Click and drag anywhere on the SVG grid.
- **Zoom Canvas**: Scroll mouse wheel (zooms around cursor) or use the `+`, `−`, `Fit` buttons in the bottom-right corner.
- **Export SVG**: Click **Export SVG** in the top bar to download the current frame as a self-contained `.svg` vector image.

---

## Automated Verification Suite

The repository includes a zero-dependency browser test suite at [`tests/test-runner.html`](tests/test-runner.html) covering **26 test suites** (including **1,800+ randomized Segment Tree operations** across Sum/Min/Max & non-power-of-2 sizes against a brute-force oracle, **600+ randomized DSU operations** across all 6 heuristic × path-compression combinations against a BFS connectivity oracle, and mathematical zero-overlap layout proofs).

To run all tests, simply open `tests/test-runner.html` in any browser.

---

## Project Structure

```text
data-structure-simulators/
├── index.html                    # Application shell & semantic 3-pane workspace
├── styles/
│   └── main.css                  # Dark/light design tokens, layout & component styles
├── src/
│   ├── core/
│   │   ├── namespace.js          # Shared DSViz namespace, DOM/SVG & parsing utilities
│   │   ├── registry.js           # Plugin contract & simulator registry
│   │   ├── timeline.js           # Immutable snapshot playback engine
│   │   ├── layout.js             # Deterministic tree & tidy forest coordinate algorithms
│   │   └── svg-canvas.js         # Pan/zoom SVG viewport & standalone SVG exporter
│   ├── simulators/
│   │   ├── segment-tree.js       # Segment Tree engine (Sum/Min/Max + Lazy) & renderer
│   │   └── dsu.js                # Disjoint Set Union engine (Rank/Size/Naive + PC) & renderer
│   └── ui/
│       └── app.js                # Main shell controller, tabs, history, theme & shortcuts
├── tests/
│   └── test-runner.html          # Browser-runnable unit & differential fuzz test suite
├── docs/
│   ├── ARCHITECTURE.md           # Deep-dive system architecture & algorithmic proofs
│   ├── ADDING_A_SIMULATOR.md     # Step-by-step guide to adding new data structures
│   └── assets/                   # Rendered screenshots for documentation
├── LICENSE                       # MIT License
└── README.md                     # Project overview & usage documentation
```

---

## Documentation

- [**Architecture & Design Deep Dive (`docs/ARCHITECTURE.md`)**](docs/ARCHITECTURE.md) — Explains the layered architecture, Immutable Snapshot Timeline pattern, plugin interface, zero-overlap layout math, lazy propagation invariants, and testing strategy.
- [**Adding a New Simulator (`docs/ADDING_A_SIMULATOR.md`)**](docs/ADDING_A_SIMULATOR.md) — Contributor walkthrough and starter template for adding new simulators (such as Fenwick Tree, AVL Tree, Binary Heap, or Trie).

---

## License

Released under the [MIT License](LICENSE).
