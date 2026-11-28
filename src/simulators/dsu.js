/**
 * Disjoint Set Union (Union-Find) Interactive Simulator.
 *
 * Supports:
 *   - Configurable union heuristics: Union by Rank, Union by Size, or Naive
 *   - Live toggleable Path Compression so learners can compare deep chains vs flattened stars
 *   - Step-by-step animated Find(x), Union(u, v), and Connected(u, v)
 *   - Reingold-Tilford-style tidy forest layout with directed parent pointers & component cards
 *
 * Exposes DSUEngine on DSViz.engines.DSU for unit testing and registers
 * the complete visual plugin with DSViz.registry.
 */
(function (DSViz) {
  'use strict';

  const { createSvgEl, createEl } = DSViz.utils;

  const HEURISTICS = {
    rank: { id: 'rank', label: 'By Rank' },
    size: { id: 'size', label: 'By Size' },
    naive: { id: 'naive', label: 'Naive' }
  };

  const PSEUDOCODE = {
    init: [
      'function makeSet(n):',
      '  for i = 0 to n - 1:',
      '    parent[i] = i',
      '    rank[i] = 0',
      '    size[i] = 1'
    ],
    find: [
      'function find(x):',
      '  path = []',
      '  while parent[x] != x:',
      '    path.push(x)',
      '    x = parent[x]                  // Follow parent pointer',
      '  root = x',
      '  if PATH_COMPRESSION:',
      '    for node in path: parent[node] = root',
      '  return root'
    ],
    union: [
      'function union(u, v):',
      '  rootU = find(u)',
      '  rootV = find(v)',
      '  if rootU == rootV: return false  // Already in same set',
      '  // Attach smaller/shallower tree under larger/deeper root',
      '  if heuristic == "rank":',
      '    if rank[rootU] < rank[rootV]: swap(rootU, rootV)',
      '    parent[rootV] = rootU; if equal rank: rank[rootU]++',
      '  else if heuristic == "size":',
      '    if size[rootU] < size[rootV]: swap(rootU, rootV)',
      '    parent[rootV] = rootU; size[rootU] += size[rootV]',
      '  else: parent[rootU] = rootV      // Naive attach',
      '  return true'
    ],
    connected: [
      'function connected(u, v):',
      '  rootU = find(u)',
      '  rootV = find(v)',
      '  return rootU == rootV'
    ]
  };

  const PRESETS = [
    {
      id: 'balanced-rank',
      label: 'Balanced Rank Trees',
      n: 10,
      heuristic: 'rank',
      pathCompression: true,
      unions: [[0, 1], [2, 3], [0, 2], [4, 5], [6, 7], [4, 6], [8, 9]],
      description: 'Three well-balanced components built via Union by Rank.'
    },
    {
      id: 'deep-chain',
      label: 'Worst-Case Chain',
      n: 8,
      heuristic: 'naive',
      pathCompression: false,
      unions: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7]],
      postPathCompression: true,
      description: 'Builds a depth-7 skewed chain, then enables Path Compression — run Find(0) to watch it flatten!'
    },
    {
      id: 'network',
      label: 'Network Clusters',
      n: 12,
      heuristic: 'size',
      pathCompression: true,
      unions: [[0, 1], [1, 2], [3, 4], [5, 6], [6, 7], [5, 8], [9, 10], [10, 11]],
      description: 'Four network clusters maintained with Union by Size.'
    },
    {
      id: 'singletons',
      label: 'Reset (10 Sets)',
      n: 10,
      heuristic: 'rank',
      pathCompression: true,
      unions: [],
      description: 'Fresh forest of 10 disjoint singleton elements.'
    }
  ];

  class DSUEngine {
    constructor(n = 10, options = {}) {
      this.heuristic = HEURISTICS[options.heuristic] ? options.heuristic : 'rank';
      this.pathCompression = options.pathCompression !== undefined ? Boolean(options.pathCompression) : true;
      this.resetImmediate(n);
    }

    resetImmediate(n = this.n) {
      this.n = Math.max(2, Math.min(14, n));
      this.parent = Array.from({ length: this.n }, (_, i) => i);
      this.rank = new Array(this.n).fill(0);
      this.size = new Array(this.n).fill(1);
      this.components = this.n;
      this.totalHops = 0;
      this.totalCompressions = 0;
    }

    getComponents() {
      const groups = new Map();
      for (let i = 0; i < this.n; i++) {
        let cur = i;
        while (this.parent[cur] !== cur) cur = this.parent[cur];
        if (!groups.has(cur)) groups.set(cur, []);
        groups.get(cur).push(i);
      }
      return Array.from(groups.entries()).map(([root, members]) => ({ root, members }));
    }

    getMaxHeight() {
      let maxH = 0;
      for (let i = 0; i < this.n; i++) {
        let cur = i;
        let h = 0;
        while (this.parent[cur] !== cur && h < this.n) {
          cur = this.parent[cur];
          h += 1;
        }
        if (h > maxH) maxH = h;
      }
      return maxH;
    }

    snapshot(extra = {}) {
      return {
        n: this.n,
        parent: this.parent.slice(),
        rank: this.rank.slice(),
        size: this.size.slice(),
        heuristic: this.heuristic,
        pathCompression: this.pathCompression,
        nodeStates: Object.assign({}, extra.nodeStates || {}),
        edgeStates: Object.assign({}, extra.edgeStates || {}),
        previewArcs: (extra.previewArcs || []).slice(),
        changedParent: (extra.changedParent || []).slice(),
        changedRank: (extra.changedRank || []).slice(),
        changedSize: (extra.changedSize || []).slice(),
        resultBanner: extra.resultBanner || null,
        metrics: {
          components: this.components,
          maxHeight: this.getMaxHeight(),
          hops: extra.hops !== undefined ? extra.hops : this.totalHops,
          compressions: extra.compressions !== undefined ? extra.compressions : this.totalCompressions
        }
      };
    }

    createIdleFrame(title = 'Disjoint Set Forest Ready', description = null) {
      return {
        op: 'init',
        phase: 'idle',
        title,
        description:
          description ||
          `${this.n} elements organized into ${this.components} disjoint set(s). Run Union(u, v), Find(x), or Connected(u, v) to inspect pointer traversal and compression.`,
        pseudocodeLine: -1,
        snapshot: this.snapshot()
      };
    }

    reset(n = this.n) {
      this.resetImmediate(n);
      const frames = [
        {
          op: 'init',
          phase: 'done',
          title: `Initialized ${this.n} Disjoint Singletons`,
          description: `Each element i ∈ [0, ${this.n - 1}] starts as its own root with parent[i] = i, rank[i] = 0, and size[i] = 1.`,
          pseudocodeLine: 2,
          snapshot: this.snapshot({
            resultBanner: `${this.n} Disjoint Sets Created`
          })
        }
      ];
      return { frames };
    }

    /**
     * Internal helper that runs Find(x), mutating state if pathCompression is on,
     * and appends detailed micro-step frames into `frames`.
     */
    _traceFind(x, opName, pseudoFindLine, frames, baseNodeStates, baseEdgeStates, counters) {
      const nodeStates = Object.assign({}, baseNodeStates);
      const edgeStates = Object.assign({}, baseEdgeStates);
      const path = [];
      let curr = x;

      nodeStates[curr] = 'active';
      frames.push({
        op: opName,
        phase: 'visit',
        title: `Find(${x}): Start at Node ${x}`,
        description: `Tracing parent pointers upward from element ${x} to locate its set representative (root).`,
        pseudocodeLine: opName === 'find' ? 0 : pseudoFindLine,
        snapshot: this.snapshot({
          nodeStates: Object.assign({}, nodeStates),
          edgeStates: Object.assign({}, edgeStates),
          hops: counters.hops,
          compressions: counters.compressions
        })
      });

      while (this.parent[curr] !== curr) {
        const next = this.parent[curr];
        path.push(curr);
        edgeStates[`${curr}-${next}`] = 'active';
        nodeStates[curr] = 'path';
        nodeStates[next] = 'active';
        counters.hops += 1;
        this.totalHops += 1;

        frames.push({
          op: opName,
          phase: 'visit',
          title: `Follow Pointer: ${curr} → ${next}`,
          description: `parent[${curr}] = ${next} (not a root). Advancing pointer upward (hop #${counters.hops}).`,
          pseudocodeLine: opName === 'find' ? 4 : pseudoFindLine,
          snapshot: this.snapshot({
            nodeStates: Object.assign({}, nodeStates),
            edgeStates: Object.assign({}, edgeStates),
            hops: counters.hops,
            compressions: counters.compressions
          })
        });

        curr = next;
      }

      const root = curr;
      nodeStates[root] = 'root';

      frames.push({
        op: opName,
        phase: 'overlap',
        title: `Found Root ${root} for Element ${x}`,
        description: `parent[${root}] == ${root}, so ${root} is the canonical representative of ${x}'s set.`,
        pseudocodeLine: opName === 'find' ? 5 : pseudoFindLine,
        snapshot: this.snapshot({
          nodeStates: Object.assign({}, nodeStates),
          edgeStates: Object.assign({}, edgeStates),
          hops: counters.hops,
          compressions: counters.compressions
        })
      });

      // Path Compression: rewire all nodes on path whose parent is not already root
      const compressible = path.filter((u) => this.parent[u] !== root);
      if (this.pathCompression && compressible.length > 0) {
        const previewArcs = compressible.map((u) => ({ from: u, to: root }));
        const previewStates = Object.assign({}, nodeStates);
        for (const u of compressible) previewStates[u] = 'compress';

        frames.push({
          op: opName,
          phase: 'compress',
          title: `Path Compression Preview → Root ${root}`,
          description: `Path compression will directly rewire ${compressible.length} node(s) [${compressible.join(', ')}] to point straight to root ${root}!`,
          pseudocodeLine: opName === 'find' ? 7 : pseudoFindLine,
          snapshot: this.snapshot({
            nodeStates: previewStates,
            edgeStates: Object.assign({}, edgeStates),
            previewArcs,
            hops: counters.hops,
            compressions: counters.compressions
          })
        });

        const compressedEdges = {};
        for (const u of compressible) {
          this.parent[u] = root;
          counters.compressions += 1;
          this.totalCompressions += 1;
          compressedEdges[`${u}-${root}`] = 'compress';
        }

        frames.push({
          op: opName,
          phase: 'compress',
          title: `Compressed ${compressible.length} Pointer(s) to Root ${root}`,
          description: `Updated parent[${compressible.join(', ')}] = ${root}. Future Find operations along this branch now take O(1) hops!`,
          pseudocodeLine: opName === 'find' ? 7 : pseudoFindLine,
          snapshot: this.snapshot({
            nodeStates: previewStates,
            edgeStates: compressedEdges,
            changedParent: compressible,
            hops: counters.hops,
            compressions: counters.compressions
          })
        });
      }

      return { root, path, compressedCount: this.pathCompression ? compressible.length : 0 };
    }

    find(x) {
      const frames = [];
      const counters = { hops: 0, compressions: 0 };
      const { root, compressedCount } = this._traceFind(x, 'find', 0, frames, {}, {}, counters);

      frames.push({
        op: 'find',
        phase: 'done',
        title: `Find(${x}) = ${root}`,
        description: `Returned root ${root} in ${counters.hops} hop(s)${compressedCount ? ` and compressed ${compressedCount} pointer(s)` : ''}.`,
        pseudocodeLine: 8,
        snapshot: this.snapshot({
          nodeStates: { [x]: 'active', [root]: 'root' },
          resultBanner: `Find(${x}) = ${root}${compressedCount ? ` • ${compressedCount} Compressed` : ''}`,
          hops: counters.hops,
          compressions: counters.compressions
        })
      });

      return { frames, root, hops: counters.hops, compressions: counters.compressions };
    }

    union(u, v) {
      const frames = [];
      const counters = { hops: 0, compressions: 0 };

      frames.push({
        op: 'union',
        phase: 'visit',
        title: `Union(${u}, ${v}) — Heuristic: ${HEURISTICS[this.heuristic].label}`,
        description: `Merging the sets containing ${u} and ${v} (${this.pathCompression ? 'with' : 'without'} path compression).`,
        pseudocodeLine: 0,
        snapshot: this.snapshot({
          nodeStates: { [u]: 'active', [v]: 'active' },
          hops: 0,
          compressions: 0
        })
      });

      const resU = this._traceFind(u, 'union', 1, frames, { [v]: 'pending' }, {}, counters);
      const rootU = resU.root;

      const resV = this._traceFind(v, 'union', 2, frames, { [rootU]: 'root' }, {}, counters);
      const rootV = resV.root;

      if (rootU === rootV) {
        frames.push({
          op: 'union',
          phase: 'done',
          title: `${u} and ${v} Already Connected (Root ${rootU})`,
          description: `Both elements share representative root ${rootU}. Skipping merge to prevent creating a cycle.`,
          pseudocodeLine: 3,
          snapshot: this.snapshot({
            nodeStates: { [u]: 'path', [v]: 'path', [rootU]: 'root' },
            resultBanner: `Already Connected • Root = ${rootU}`,
            hops: counters.hops,
            compressions: counters.compressions
          })
        });
        return { frames, merged: false, root: rootU };
      }

      let winner = rootU;
      let loser = rootV;
      let rankBumped = false;
      let reason = '';
      let pseudoLine = 7;

      if (this.heuristic === 'rank') {
        pseudoLine = 7;
        if (this.rank[rootU] < this.rank[rootV]) {
          winner = rootV;
          loser = rootU;
          reason = `rank[${rootU}] (${this.rank[rootU]}) < rank[${rootV}] (${this.rank[rootV]}), so attach ${loser} under ${winner}.`;
        } else if (this.rank[rootU] > this.rank[rootV]) {
          winner = rootU;
          loser = rootV;
          reason = `rank[${rootU}] (${this.rank[rootU]}) > rank[${rootV}] (${this.rank[rootV]}), so attach ${loser} under ${winner}.`;
        } else {
          winner = rootU;
          loser = rootV;
          rankBumped = true;
          reason = `Equal rank (${this.rank[rootU]}). Attach ${loser} under ${winner} and increment rank[${winner}] to ${this.rank[winner] + 1}.`;
        }
      } else if (this.heuristic === 'size') {
        pseudoLine = 10;
        if (this.size[rootU] < this.size[rootV]) {
          winner = rootV;
          loser = rootU;
          reason = `size[${rootU}] (${this.size[rootU]}) < size[${rootV}] (${this.size[rootV]}), so attach smaller set ${loser} under ${winner}.`;
        } else {
          winner = rootU;
          loser = rootV;
          reason = `size[${rootU}] (${this.size[rootU]}) >= size[${rootV}] (${this.size[rootV]}), so attach ${loser} under ${winner}.`;
        }
      } else {
        // Naive attach: parent[rootU] = rootV (makes sequential unions 0-1, 1-2, 2-3 build a visible chain)
        pseudoLine = 11;
        winner = rootV;
        loser = rootU;
        reason = `Naive mode: unconditionally set parent[${loser}] = ${winner} without balancing.`;
      }

      // Apply union mutation
      this.parent[loser] = winner;
      this.size[winner] += this.size[loser];
      if (this.heuristic === 'rank') {
        if (rankBumped) this.rank[winner] += 1;
      } else {
        // Keep rank reasonably consistent if user switches heuristic later
        if (this.rank[winner] < this.rank[loser] + 1) {
          this.rank[winner] = this.rank[loser] + 1;
        }
      }
      this.components -= 1;

      frames.push({
        op: 'union',
        phase: 'attach',
        title: `Attach Root ${loser} → Root ${winner}`,
        description: reason,
        pseudocodeLine: pseudoLine,
        snapshot: this.snapshot({
          nodeStates: { [winner]: 'root', [loser]: 'attached' },
          edgeStates: { [`${loser}-${winner}`]: 'success' },
          changedParent: [loser],
          changedRank: rankBumped ? [winner] : [],
          changedSize: [winner],
          hops: counters.hops,
          compressions: counters.compressions
        })
      });

      frames.push({
        op: 'union',
        phase: 'done',
        title: `Union(${u}, ${v}) Complete → Root ${winner}`,
        description: `Sets merged! New root ${winner} now has size ${this.size[winner]} and rank ${this.rank[winner]}. Remaining disjoint sets: ${this.components}.`,
        pseudocodeLine: 12,
        snapshot: this.snapshot({
          nodeStates: { [winner]: 'root', [loser]: 'attached' },
          edgeStates: { [`${loser}-${winner}`]: 'success' },
          resultBanner: `Merged (${u}, ${v}) → Root ${winner} • ${this.components} Sets`,
          hops: counters.hops,
          compressions: counters.compressions
        })
      });

      return { frames, merged: true, root: winner };
    }

    connected(u, v) {
      const frames = [];
      const counters = { hops: 0, compressions: 0 };

      frames.push({
        op: 'connected',
        phase: 'visit',
        title: `Connected(${u}, ${v})?`,
        description: `Checking whether elements ${u} and ${v} belong to the same disjoint set.`,
        pseudocodeLine: 0,
        snapshot: this.snapshot({
          nodeStates: { [u]: 'active', [v]: 'active' },
          hops: 0,
          compressions: 0
        })
      });

      const resU = this._traceFind(u, 'connected', 1, frames, { [v]: 'pending' }, {}, counters);
      const resV = this._traceFind(v, 'connected', 2, frames, { [resU.root]: 'root' }, {}, counters);
      const isSame = resU.root === resV.root;

      frames.push({
        op: 'connected',
        phase: 'done',
        title: `Connected(${u}, ${v}) = ${isSame ? 'TRUE' : 'FALSE'}`,
        description: isSame
          ? `Both ${u} and ${v} resolve to the same root ${resU.root} — they are connected!`
          : `Find(${u}) = ${resU.root} ≠ Find(${v}) = ${resV.root} — they belong to separate sets.`,
        pseudocodeLine: 3,
        snapshot: this.snapshot({
          nodeStates: isSame
            ? { [u]: 'attached', [v]: 'attached', [resU.root]: 'root' }
            : { [resU.root]: 'root', [resV.root]: 'path', [u]: 'active', [v]: 'active' },
          resultBanner: isSame
            ? `Connected(${u}, ${v}) = TRUE (Root ${resU.root})`
            : `Connected(${u}, ${v}) = FALSE (${resU.root} ≠ ${resV.root})`,
          hops: counters.hops,
          compressions: counters.compressions
        })
      });

      return { frames, connected: isSame, rootU: resU.root, rootV: resV.root };
    }
  }

  // Expose engine for unit tests
  DSViz.engines = DSViz.engines || {};
  DSViz.engines.DSU = DSUEngine;

  const NODE_STYLE = {
    default: { fill: 'var(--node-fill)', stroke: 'var(--node-stroke)', sw: 2, text: 'var(--text-primary)' },
    pending: { fill: 'rgba(245, 158, 11, 0.16)', stroke: 'var(--accent-amber)', sw: 2.2, text: 'var(--text-primary)' },
    active: { fill: 'rgba(56, 189, 248, 0.24)', stroke: 'var(--accent-cyan)', sw: 3, text: 'var(--text-primary)', glow: true },
    path: { fill: 'rgba(245, 158, 11, 0.22)', stroke: 'var(--accent-amber)', sw: 2.6, text: 'var(--text-primary)' },
    root: { fill: 'rgba(16, 185, 129, 0.24)', stroke: 'var(--accent-emerald)', sw: 3.2, text: 'var(--text-primary)', glow: true },
    attached: { fill: 'rgba(16, 185, 129, 0.18)', stroke: 'var(--accent-emerald)', sw: 2.6, text: 'var(--text-primary)' },
    compress: { fill: 'rgba(167, 139, 250, 0.24)', stroke: 'var(--accent-violet)', sw: 3, text: 'var(--text-primary)', glow: true }
  };

  function renderDsuScene(sceneGroup, frame) {
    const snap = frame.snapshot;
    const layout = DSViz.layout.layoutForest(snap.parent);
    const { positions, componentBoxes, nodeRadius, bounds } = layout;

    // 1. Optional result banner
    if (snap.resultBanner) {
      const bannerG = createSvgEl('g', { class: 'svg-result-banner' });
      const textLen = snap.resultBanner.length * 7.6 + 28;
      const bx = Math.max(20, bounds.width - textLen - 24);
      bannerG.appendChild(
        createSvgEl('rect', {
          x: bx,
          y: 12,
          width: textLen,
          height: 30,
          rx: 15,
          fill: 'rgba(16, 185, 129, 0.16)',
          stroke: 'var(--accent-emerald)',
          'stroke-width': 1.4
        })
      );
      bannerG.appendChild(
        createSvgEl(
          'text',
          {
            x: bx + textLen / 2,
            y: 31,
            'text-anchor': 'middle',
            fill: 'var(--accent-emerald)',
            'font-size': '12.5',
            'font-weight': '600'
          },
          snap.resultBanner
        )
      );
      sceneGroup.appendChild(bannerG);
    }

    // 2. Subtle component cluster containers
    const boxLayer = createSvgEl('g', { class: 'dsu-component-boxes' });
    for (const box of componentBoxes) {
      const isSingleton = box.members.length === 1;
      boxLayer.appendChild(
        createSvgEl('rect', {
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          rx: 16,
          fill: isSingleton ? 'rgba(148, 163, 184, 0.03)' : 'rgba(56, 189, 248, 0.04)',
          stroke: 'var(--border-subtle)',
          'stroke-width': 1.2,
          'stroke-dasharray': isSingleton ? '3 4' : '6 4'
        })
      );
      boxLayer.appendChild(
        createSvgEl(
          'text',
          {
            x: box.x + 10,
            y: box.y + 14,
            fill: 'var(--text-muted)',
            'font-size': '10',
            'font-weight': '600',
            'font-family': 'var(--font-mono)'
          },
          `Set #${box.root}`
        )
      );
    }
    sceneGroup.appendChild(boxLayer);

    // 3. Upward directed parent-pointer edges (child -> parent)
    const edgeLayer = createSvgEl('g', { class: 'dsu-edges' });
    for (let i = 0; i < snap.n; i++) {
      const pIdx = snap.parent[i];
      if (pIdx === i) continue;
      const from = positions[i];
      const to = positions[pIdx];
      if (!from || !to) continue;

      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist;
      const uy = dy / dist;

      // Start on child boundary, end slightly before parent boundary for crisp arrowhead
      const x1 = from.x + ux * nodeRadius;
      const y1 = from.y + uy * nodeRadius;
      const x2 = to.x - ux * (nodeRadius + 4);
      const y2 = to.y - uy * (nodeRadius + 4);

      const state = snap.edgeStates[`${i}-${pIdx}`] || 'default';
      let stroke = 'var(--edge-default)';
      let marker = 'url(#arrow-default)';
      let sw = 2;

      if (state === 'active') {
        stroke = 'var(--accent-cyan)';
        marker = 'url(#arrow-active)';
        sw = 3.2;
      } else if (state === 'success') {
        stroke = 'var(--accent-emerald)';
        marker = 'url(#arrow-success)';
        sw = 3.2;
      } else if (state === 'compress') {
        stroke = 'var(--accent-violet)';
        marker = 'url(#arrow-compress)';
        sw = 3.2;
      }

      edgeLayer.appendChild(
        createSvgEl('line', {
          x1,
          y1,
          x2,
          y2,
          stroke,
          'stroke-width': sw,
          'marker-end': marker
        })
      );
    }

    // Preview compression arcs (curved dashed violet shortcuts to root)
    if (snap.previewArcs && snap.previewArcs.length > 0) {
      for (const arc of snap.previewArcs) {
        const from = positions[arc.from];
        const to = positions[arc.to];
        if (!from || !to) continue;
        const midX = (from.x + to.x) / 2 + 44;
        const midY = (from.y + to.y) / 2;
        edgeLayer.appendChild(
          createSvgEl('path', {
            d: `M ${from.x + nodeRadius * 0.7} ${from.y - nodeRadius * 0.5} Q ${midX} ${midY} ${to.x + nodeRadius + 4} ${to.y + 4}`,
            fill: 'none',
            stroke: 'var(--accent-violet)',
            'stroke-width': 2.6,
            'stroke-dasharray': '6 4',
            'marker-end': 'url(#arrow-compress)'
          })
        );
      }
    }
    sceneGroup.appendChild(edgeLayer);

    // 4. Forest Nodes
    const nodeLayer = createSvgEl('g', { class: 'dsu-nodes' });
    for (let i = 0; i < snap.n; i++) {
      const pos = positions[i];
      if (!pos) continue;
      const isRoot = snap.parent[i] === i;
      const stKey = snap.nodeStates[i] || 'default';
      const st = NODE_STYLE[stKey] || NODE_STYLE.default;

      const g = createSvgEl('g', { class: 'viz-node' });
      g.appendChild(
        createSvgEl(
          'title',
          {},
          `Element ${i} | parent[${i}] = ${snap.parent[i]} | rank = ${snap.rank[i]} | size = ${snap.size[i]}${isRoot ? ' (ROOT)' : ''}`
        )
      );

      // Subtle double ring for roots
      if (isRoot) {
        g.appendChild(
          createSvgEl('circle', {
            cx: pos.x,
            cy: pos.y,
            r: nodeRadius + 5,
            fill: 'none',
            stroke: stKey === 'default' ? 'rgba(16, 185, 129, 0.45)' : st.stroke,
            'stroke-width': 1.5,
            'stroke-dasharray': '4 3'
          })
        );
      }

      g.appendChild(
        createSvgEl('circle', {
          cx: pos.x,
          cy: pos.y,
          r: nodeRadius,
          fill: st.fill,
          stroke: st.stroke,
          'stroke-width': st.sw,
          filter: st.glow ? 'url(#node-glow)' : null
        })
      );

      g.appendChild(
        createSvgEl(
          'text',
          {
            x: pos.x,
            y: pos.y + 5,
            'text-anchor': 'middle',
            fill: st.text,
            'font-size': '14.5',
            'font-weight': '700',
            'font-family': 'var(--font-mono)'
          },
          String(i)
        )
      );

      // Show rank or size badge on roots (or rank/size pill bottom-right)
      if (isRoot) {
        const badgeText =
          snap.heuristic === 'size'
            ? `sz:${snap.size[i]}`
            : snap.heuristic === 'rank'
              ? `r:${snap.rank[i]}`
              : `sz:${snap.size[i]}`;
        const bw = badgeText.length * 6.5 + 12;
        const bx = pos.x + nodeRadius - 10;
        const by = pos.y - nodeRadius - 10;
        g.appendChild(
          createSvgEl('rect', {
            x: bx,
            y: by,
            width: bw,
            height: 17,
            rx: 8,
            fill: 'var(--bg-elevated)',
            stroke: 'var(--accent-emerald)',
            'stroke-width': 1.2
          })
        );
        g.appendChild(
          createSvgEl(
            'text',
            {
              x: bx + bw / 2,
              y: by + 12,
              'text-anchor': 'middle',
              fill: 'var(--accent-emerald)',
              'font-size': '10',
              'font-weight': '700',
              'font-family': 'var(--font-mono)'
            },
            badgeText
          )
        );
      }

      nodeLayer.appendChild(g);
    }
    sceneGroup.appendChild(nodeLayer);

    return { bounds };
  }

  function renderDsuInspector(container, frame) {
    container.innerHTML = '';
    const snap = frame.snapshot;

    // Stats cards
    const stats = createEl('div', { className: 'inspector-stats inspector-stats-4' }, [
      createEl('div', { className: 'stat-card' }, [
        createEl('span', { className: 'stat-label', text: 'Sets' }),
        createEl('span', { className: 'stat-value', text: String(snap.metrics.components) })
      ]),
      createEl('div', { className: 'stat-card' }, [
        createEl('span', { className: 'stat-label', text: 'Max Height' }),
        createEl('span', { className: 'stat-value', text: String(snap.metrics.maxHeight) })
      ]),
      createEl('div', { className: 'stat-card' }, [
        createEl('span', { className: 'stat-label', text: 'Op Hops' }),
        createEl('span', { className: 'stat-value', text: String(snap.metrics.hops) })
      ]),
      createEl('div', { className: 'stat-card' }, [
        createEl('span', { className: 'stat-label', text: 'Compressed' }),
        createEl('span', { className: 'stat-value', text: String(snap.metrics.compressions) })
      ])
    ]);
    container.appendChild(stats);

    // Connected components chips
    const groups = new Map();
    for (let i = 0; i < snap.n; i++) {
      let cur = i;
      while (snap.parent[cur] !== cur) cur = snap.parent[cur];
      if (!groups.has(cur)) groups.set(cur, []);
      groups.get(cur).push(i);
    }

    const compSection = createEl('div', { className: 'mem-section' });
    compSection.appendChild(
      createEl('h4', { className: 'mem-title', text: `Connected Components (${groups.size})` })
    );
    const chipWrap = createEl('div', { className: 'component-chips' });
    for (const [root, members] of groups.entries()) {
      chipWrap.appendChild(
        createEl('div', { className: 'component-chip mono' }, [
          createEl('span', { className: 'chip-root', text: `R${root}` }),
          createEl('span', { text: `{ ${members.join(', ')} }` })
        ])
      );
    }
    compSection.appendChild(chipWrap);
    container.appendChild(compSection);

    const makeArrayGrid = (title, arr, changedIndices, highlightRoots = false) => {
      const sec = createEl('div', { className: 'mem-section' });
      sec.appendChild(createEl('h4', { className: 'mem-title', text: title }));
      const grid = createEl('div', { className: 'mem-grid' });
      arr.forEach((val, idx) => {
        const isChanged = changedIndices && changedIndices.includes(idx);
        const isRootCell = highlightRoots && val === idx;
        grid.appendChild(
          createEl(
            'div',
            {
              className: `mem-cell${isChanged ? ' is-changed' : ''}${isRootCell ? ' is-root' : ''}`
            },
            [
              createEl('span', { className: 'mem-idx', text: String(idx) }),
              createEl('span', { className: 'mem-val', text: String(val) })
            ]
          )
        );
      });
      sec.appendChild(grid);
      return sec;
    };

    container.appendChild(makeArrayGrid('parent[]', snap.parent, snap.changedParent, true));
    container.appendChild(makeArrayGrid('rank[]', snap.rank, snap.changedRank));
    container.appendChild(makeArrayGrid('size[]', snap.size, snap.changedSize));
  }

  function createDsuController(callbacks) {
    const engine = new DSUEngine(10, { heuristic: 'rank', pathCompression: true });
    // Pre-populate a clean starter forest so the initial render immediately looks rich
    engine.union(0, 1);
    engine.union(2, 3);
    engine.union(0, 2);
    engine.union(4, 5);
    engine.union(6, 7);
    engine.union(4, 6);
    engine.totalHops = 0;
    engine.totalCompressions = 0;

    let onUiSync = null;
    const notifyUi = () => {
      if (typeof onUiSync === 'function') onUiSync();
    };

    return {
      engine,
      setUiSync(fn) {
        onUiSync = fn;
      },
      getInitialFrames() {
        return [
          engine.createIdleFrame(
            'Disjoint Set Forest Ready',
            'Explore Union(u, v), Find(x), and Connected(u, v). Try the "Worst-Case Chain" preset and run Find(0) to see Path Compression collapse an entire chain!'
          )
        ];
      },
      setHeuristic(h) {
        if (!HEURISTICS[h]) return;
        engine.heuristic = h;
        callbacks.emitOperation({
          label: `Heuristic → ${HEURISTICS[h].label}`,
          frames: [
            engine.createIdleFrame(
              `Union Heuristic: ${HEURISTICS[h].label}`,
              `Future Union operations will use ${HEURISTICS[h].label} balancing.`
            )
          ],
          autoplay: false
        });
        notifyUi();
      },
      setPathCompression(enabled) {
        engine.pathCompression = Boolean(enabled);
        callbacks.emitOperation({
          label: `Path Compression → ${enabled ? 'ON' : 'OFF'}`,
          frames: [
            engine.createIdleFrame(
              `Path Compression ${enabled ? 'Enabled' : 'Disabled'}`,
              enabled
                ? 'Find() will now flatten visited paths directly to the root.'
                : 'Find() will traverse parent pointers without rewiring edges.'
            )
          ],
          autoplay: false
        });
        notifyUi();
      },
      runReset(n) {
        const { frames } = engine.reset(n);
        callbacks.emitOperation({
          label: `Reset DSU (${n} elements)`,
          frames,
          autoplay: false
        });
        notifyUi();
      },
      runUnion(u, v) {
        const { frames, merged } = engine.union(u, v);
        callbacks.emitOperation({
          label: `Union(${u}, ${v}) ${merged ? '✓ merged' : '(already connected)'}`,
          frames,
          autoplay: true
        });
        notifyUi();
      },
      runFind(x) {
        const { frames, root } = engine.find(x);
        callbacks.emitOperation({
          label: `Find(${x}) → ${root}`,
          frames,
          autoplay: true
        });
        notifyUi();
      },
      runConnected(u, v) {
        const { frames, connected } = engine.connected(u, v);
        callbacks.emitOperation({
          label: `Connected(${u}, ${v}) → ${connected ? 'TRUE' : 'FALSE'}`,
          frames,
          autoplay: true
        });
        notifyUi();
      },
      applyPreset(preset) {
        engine.heuristic = preset.heuristic;
        engine.pathCompression = preset.pathCompression;
        engine.resetImmediate(preset.n);
        for (const [u, v] of preset.unions) {
          engine.union(u, v);
        }
        if (preset.postPathCompression !== undefined) {
          engine.pathCompression = preset.postPathCompression;
        }
        engine.totalHops = 0;
        engine.totalCompressions = 0;

        callbacks.emitOperation({
          label: `Preset "${preset.label}"`,
          frames: [engine.createIdleFrame(`Preset: ${preset.label}`, preset.description)],
          autoplay: false
        });
        notifyUi();
      }
    };
  }

  function renderDsuControls(container, controller) {
    container.innerHTML = '';

    const errorBox = createEl('div', { className: 'control-error', style: 'display:none;' });
    const showError = (msg) => {
      errorBox.style.display = msg ? 'block' : 'none';
      errorBox.textContent = msg || '';
    };

    // 1. Heuristic & Path Compression Settings
    const cfgSection = createEl('section', { className: 'control-group' });
    cfgSection.appendChild(createEl('label', { className: 'control-label', text: 'Union Heuristic' }));

    const hRow = createEl('div', { className: 'segmented-control' });
    const hBtns = {};
    for (const h of Object.values(HEURISTICS)) {
      const btn = createEl('button', {
        type: 'button',
        className: `seg-btn${controller.engine.heuristic === h.id ? ' is-active' : ''}`,
        text: h.label,
        onClick: () => {
          showError('');
          controller.setHeuristic(h.id);
        }
      });
      hBtns[h.id] = btn;
      hRow.appendChild(btn);
    }
    cfgSection.appendChild(hRow);

    const pcToggle = createEl('input', {
      type: 'checkbox',
      id: 'dsu-pc-toggle',
      onChange: (e) => controller.setPathCompression(e.target.checked)
    });
    pcToggle.checked = controller.engine.pathCompression;

    const pcRow = createEl('label', { className: 'toggle-row', for: 'dsu-pc-toggle' }, [
      createEl('span', { className: 'toggle-text' }, [
        createEl('strong', { text: 'Path Compression' }),
        createEl('small', { text: 'Flatten paths directly to root on Find()' })
      ]),
      pcToggle
    ]);
    cfgSection.appendChild(pcRow);
    container.appendChild(cfgSection);

    // 2. Element Count / Reset
    const initSection = createEl('section', { className: 'control-group' });
    initSection.appendChild(createEl('label', { className: 'control-label', text: 'Elements (2–14)' }));
    const nInput = createEl('input', {
      type: 'number',
      className: 'num-input mono',
      min: 2,
      max: 14,
      value: controller.engine.n
    });
    initSection.appendChild(
      createEl('div', { className: 'btn-row' }, [
        nInput,
        createEl('button', {
          type: 'button',
          className: 'btn btn-secondary',
          text: 'Reset Sets',
          onClick: () => {
            const n = parseInt(nInput.value, 10);
            if (Number.isNaN(n) || n < 2 || n > 14) {
              return showError('Element count must be between 2 and 14.');
            }
            showError('');
            controller.runReset(n);
          }
        })
      ])
    );
    container.appendChild(initSection);

    // 3. Operations: Union / Find / Connected
    const opsSection = createEl('section', { className: 'control-group' });
    opsSection.appendChild(createEl('label', { className: 'control-label', text: 'Operations' }));

    const opTabs = createEl('div', { className: 'mini-tabs' });
    const panels = {};
    let activeOp = 'union';

    const setActive = (id) => {
      activeOp = id;
      showError('');
      for (const [k, v] of Object.entries(panels)) {
        v.btn.classList.toggle('is-active', k === id);
        v.panel.style.display = k === id ? 'flex' : 'none';
      }
    };

    const uIn = createEl('input', { type: 'number', className: 'num-input mono', min: 0, max: 13, value: 1 });
    const vIn = createEl('input', { type: 'number', className: 'num-input mono', min: 0, max: 13, value: 5 });
    const unionPanel = createEl('div', { className: 'op-panel' }, [
      createEl('div', { className: 'field-pair' }, [
        createEl('label', { className: 'field-mini' }, [createEl('span', { text: 'Node u' }), uIn]),
        createEl('label', { className: 'field-mini' }, [createEl('span', { text: 'Node v' }), vIn])
      ]),
      createEl('button', {
        type: 'button',
        className: 'btn btn-emerald btn-full',
        text: 'Run Union(u, v)',
        onClick: () => {
          const u = parseInt(uIn.value, 10);
          const v = parseInt(vIn.value, 10);
          const n = controller.engine.n;
          if (Number.isNaN(u) || Number.isNaN(v) || u < 0 || u >= n || v < 0 || v >= n) {
            return showError(`Nodes u and v must be in [0, ${n - 1}].`);
          }
          showError('');
          controller.runUnion(u, v);
        }
      })
    ]);

    const fIn = createEl('input', { type: 'number', className: 'num-input mono', min: 0, max: 13, value: 0 });
    const findPanel = createEl('div', { className: 'op-panel', style: 'display:none;' }, [
      createEl('label', { className: 'field-mini' }, [createEl('span', { text: 'Target Element x' }), fIn]),
      createEl('button', {
        type: 'button',
        className: 'btn btn-violet btn-full',
        text: 'Run Find(x)',
        onClick: () => {
          const x = parseInt(fIn.value, 10);
          const n = controller.engine.n;
          if (Number.isNaN(x) || x < 0 || x >= n) {
            return showError(`Element x must be in [0, ${n - 1}].`);
          }
          showError('');
          controller.runFind(x);
        }
      })
    ]);

    const cU = createEl('input', { type: 'number', className: 'num-input mono', min: 0, max: 13, value: 0 });
    const cV = createEl('input', { type: 'number', className: 'num-input mono', min: 0, max: 13, value: 3 });
    const connPanel = createEl('div', { className: 'op-panel', style: 'display:none;' }, [
      createEl('div', { className: 'field-pair' }, [
        createEl('label', { className: 'field-mini' }, [createEl('span', { text: 'Node u' }), cU]),
        createEl('label', { className: 'field-mini' }, [createEl('span', { text: 'Node v' }), cV])
      ]),
      createEl('button', {
        type: 'button',
        className: 'btn btn-cyan btn-full',
        text: 'Check Connected(u, v)',
        onClick: () => {
          const u = parseInt(cU.value, 10);
          const v = parseInt(cV.value, 10);
          const n = controller.engine.n;
          if (Number.isNaN(u) || Number.isNaN(v) || u < 0 || u >= n || v < 0 || v >= n) {
            return showError(`Nodes u and v must be in [0, ${n - 1}].`);
          }
          showError('');
          controller.runConnected(u, v);
        }
      })
    ]);

    for (const def of [
      { id: 'union', label: 'Union', panel: unionPanel },
      { id: 'find', label: 'Find', panel: findPanel },
      { id: 'connected', label: 'Connected', panel: connPanel }
    ]) {
      const btn = createEl('button', {
        type: 'button',
        className: `mini-tab${def.id === activeOp ? ' is-active' : ''}`,
        text: def.label,
        onClick: () => setActive(def.id)
      });
      opTabs.appendChild(btn);
      panels[def.id] = { btn, panel: def.panel };
    }

    opsSection.appendChild(opTabs);
    opsSection.appendChild(unionPanel);
    opsSection.appendChild(findPanel);
    opsSection.appendChild(connPanel);
    opsSection.appendChild(errorBox);
    container.appendChild(opsSection);

    // 4. Presets
    const presetSection = createEl('section', { className: 'control-group' });
    presetSection.appendChild(createEl('label', { className: 'control-label', text: 'Quick Presets' }));
    const presetGrid = createEl('div', { className: 'preset-grid' });
    for (const preset of PRESETS) {
      presetGrid.appendChild(
        createEl('button', {
          type: 'button',
          className: 'preset-chip',
          title: preset.description,
          text: preset.label,
          onClick: () => {
            showError('');
            controller.applyPreset(preset);
          }
        })
      );
    }
    presetSection.appendChild(presetGrid);
    container.appendChild(presetSection);

    controller.setUiSync(() => {
      const maxIdx = controller.engine.n - 1;
      nInput.value = String(controller.engine.n);
      pcToggle.checked = controller.engine.pathCompression;
      for (const [id, btn] of Object.entries(hBtns)) {
        btn.classList.toggle('is-active', controller.engine.heuristic === id);
      }
      for (const inp of [uIn, vIn, fIn, cU, cV]) {
        inp.max = String(maxIdx);
        if (parseInt(inp.value, 10) > maxIdx) inp.value = String(maxIdx);
      }
    });
  }

  DSViz.registry.register({
    id: 'dsu',
    name: 'Disjoint Set Union (Union-Find)',
    shortName: 'Union-Find (DSU)',
    category: 'Disjoint Set Forest',
    tagline: 'Near-O(1) dynamic connectivity with Union by Rank/Size and Path Compression.',
    legend: [
      { label: 'Active Pointer', token: 'cyan' },
      { label: 'Root / Merged', token: 'emerald' },
      { label: 'Traversal Path', token: 'amber' },
      { label: 'Path Compression', token: 'violet' }
    ],
    complexity: [
      { op: 'MakeSet(N)', time: 'O(N)', space: 'O(N)' },
      { op: 'Find (Optimized)', time: 'O(α(N))', space: 'O(1)' },
      { op: 'Union (Optimized)', time: 'O(α(N))', space: 'O(1)' },
      { op: 'Find (Naive)', time: 'O(N)', space: 'O(1)' }
    ],
    pseudocode: PSEUDOCODE,
    createController: createDsuController,
    renderControls: renderDsuControls,
    renderScene: renderDsuScene,
    renderInspector: renderDsuInspector
  });
})(window.DSViz);
