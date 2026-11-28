/**
 * Segment Tree Interactive Simulator (with Lazy Propagation).
 *
 * Supports:
 *   - Aggregation modes: Range Sum, Range Min, Range Max
 *   - Build tree from custom array (1..16 elements) or presets
 *   - Range Query [L, R] with total / partial / no-overlap visualization
 *   - Point Update A[idx] = val with root-to-leaf descent & bottom-up pull
 *   - Range Add [L, R] += delta with deferred lazy tags & animated push-down
 *
 * Exposes SegmentTreeEngine on DSViz.engines.SegmentTree for unit testing
 * and registers the complete visual plugin with DSViz.registry.
 */
(function (DSViz) {
  'use strict';

  const { createSvgEl, createEl, formatNumber, parseIntList } = DSViz.utils;

  const MODES = {
    sum: {
      id: 'sum',
      label: 'Range Sum',
      symbol: '+',
      identity: 0,
      combine: (a, b) => a + b,
      applyLazy: (val, l, r, delta) => val + delta * (r - l + 1)
    },
    min: {
      id: 'min',
      label: 'Range Min',
      symbol: 'min',
      identity: Infinity,
      combine: (a, b) => Math.min(a, b),
      applyLazy: (val, _l, _r, delta) => val + delta
    },
    max: {
      id: 'max',
      label: 'Range Max',
      symbol: 'max',
      identity: -Infinity,
      combine: (a, b) => Math.max(a, b),
      applyLazy: (val, _l, _r, delta) => val + delta
    }
  };

  const PSEUDOCODE = {
    build: [
      'function build(node, l, r):',
      '  if l == r:',
      '    tree[node] = arr[l]',
      '    return',
      '  mid = (l + r) // 2',
      '  build(2*node, l, mid)',
      '  build(2*node + 1, mid + 1, r)',
      '  tree[node] = merge(tree[2*node], tree[2*node + 1])'
    ],
    query: [
      'function query(node, l, r, ql, qr):',
      '  if qr < l or r < ql: return IDENTITY      // No overlap',
      '  if ql <= l and r <= qr: return tree[node] // Total overlap',
      '  if lazy[node] != 0: push(node, l, r)      // Push lazy tag',
      '  mid = (l + r) // 2',
      '  leftVal  = query(2*node, l, mid, ql, qr)',
      '  rightVal = query(2*node + 1, mid + 1, r, ql, qr)',
      '  return merge(leftVal, rightVal)'
    ],
    pointUpdate: [
      'function updatePoint(node, l, r, idx, val):',
      '  if l == r:',
      '    tree[node] = arr[idx] = val',
      '    return',
      '  if lazy[node] != 0: push(node, l, r)',
      '  mid = (l + r) // 2',
      '  if idx <= mid: updatePoint(2*node, l, mid, idx, val)',
      '  else:          updatePoint(2*node + 1, mid + 1, r, idx, val)',
      '  tree[node] = merge(tree[2*node], tree[2*node + 1])'
    ],
    rangeAdd: [
      'function rangeAdd(node, l, r, ql, qr, delta):',
      '  if qr < l or r < ql: return               // No overlap',
      '  if ql <= l and r <= qr:                   // Total overlap',
      '    applyLazy(node, l, r, delta)            // Update & tag lazy',
      '    return',
      '  if lazy[node] != 0: push(node, l, r)      // Push before descent',
      '  mid = (l + r) // 2',
      '  rangeAdd(2*node, l, mid, ql, qr, delta)',
      '  rangeAdd(2*node + 1, mid + 1, r, ql, qr, delta)',
      '  tree[node] = merge(tree[2*node], tree[2*node + 1])'
    ]
  };

  const PRESETS = [
    {
      id: 'classic-8',
      label: 'Classic 8 (Sum)',
      mode: 'sum',
      array: [2, 5, 1, 4, 9, 3, 7, 6],
      description: 'Balanced power-of-2 tree for Range Sum.'
    },
    {
      id: 'non-pow2',
      label: 'Non-Power-of-2 (6)',
      mode: 'sum',
      array: [4, 2, 8, 1, 6, 3],
      description: 'Asymmetric tree split with 6 leaves.'
    },
    {
      id: 'rmq-min',
      label: 'Range Min (RMQ)',
      mode: 'min',
      array: [12, 4, 9, 2, 15, 7, 3, 11],
      description: 'Classic Range Minimum Query array.'
    },
    {
      id: 'lazy-demo',
      label: 'Lazy Add Demo',
      mode: 'sum',
      array: [1, 3, 5, 2, 4, 6, 2, 8],
      followUpRangeAdd: { ql: 1, qr: 5, delta: 4 },
      description: 'Pre-applies Range Add [1, 5] += 4 to demonstrate lazy tags.'
    }
  ];

  class SegmentTreeEngine {
    constructor(arr = [2, 5, 1, 4, 9, 3, 7, 6], mode = 'sum') {
      this.mode = MODES[mode] ? mode : 'sum';
      this.arr = arr.slice();
      this.n = this.arr.length;
      this.tree = new Array(Math.max(4, this.n * 4)).fill(null);
      this.lazy = new Array(Math.max(4, this.n * 4)).fill(0);
      this.maxNodeIndex = 1;
      this._buildImmediate();
    }

    getModeConfig() {
      return MODES[this.mode];
    }

    _buildImmediate() {
      this.tree.fill(null);
      this.lazy.fill(0);
      this.maxNodeIndex = 1;
      const cfg = this.getModeConfig();
      const buildRec = (node, l, r) => {
        if (node > this.maxNodeIndex) this.maxNodeIndex = node;
        if (l === r) {
          this.tree[node] = this.arr[l];
          return;
        }
        const mid = (l + r) >> 1;
        buildRec(node * 2, l, mid);
        buildRec(node * 2 + 1, mid + 1, r);
        this.tree[node] = cfg.combine(this.tree[node * 2], this.tree[node * 2 + 1]);
      };
      if (this.n > 0) buildRec(1, 0, this.n - 1);
    }

    snapshot(extra = {}) {
      return {
        mode: this.mode,
        n: this.n,
        maxNodeIndex: this.maxNodeIndex,
        arr: this.arr.slice(),
        tree: this.tree.slice(0, this.maxNodeIndex + 1),
        lazy: this.lazy.slice(0, this.maxNodeIndex + 1),
        nodeStates: Object.assign({}, extra.nodeStates || {}),
        edgeStates: Object.assign({}, extra.edgeStates || {}),
        activeRange: extra.activeRange || null,
        activeArrayIdx: extra.activeArrayIdx !== undefined ? extra.activeArrayIdx : null,
        changedTreeNodes: (extra.changedTreeNodes || []).slice(),
        changedLazyNodes: (extra.changedLazyNodes || []).slice(),
        changedArrIndices: (extra.changedArrIndices || []).slice(),
        resultBanner: extra.resultBanner || null,
        metrics: Object.assign({}, extra.metrics || {})
      };
    }

    createIdleFrame(title = 'Segment Tree Ready', description = null) {
      const cfg = this.getModeConfig();
      return {
        op: 'build',
        phase: 'idle',
        title,
        description:
          description ||
          `${cfg.label} Segment Tree over ${this.n} elements. Run a Range Query, Point Update, or Lazy Range Add to trace execution.`,
        pseudocodeLine: -1,
        snapshot: this.snapshot({
          metrics: { nodesVisited: 0, lazyPushes: 0, arraySize: this.n }
        })
      };
    }

    build(newArr, newMode = this.mode) {
      this.mode = MODES[newMode] ? newMode : 'sum';
      this.arr = newArr.slice();
      this.n = this.arr.length;
      this.tree = new Array(Math.max(4, this.n * 4)).fill(null);
      this.lazy = new Array(Math.max(4, this.n * 4)).fill(0);
      this.maxNodeIndex = 1;

      const cfg = this.getModeConfig();
      const frames = [];
      const builtNodes = {};
      let nodesVisited = 0;

      // First compute maxNodeIndex so tree array length is consistent across all frames
      const calcMax = (node, l, r) => {
        if (node > this.maxNodeIndex) this.maxNodeIndex = node;
        if (l < r) {
          const mid = (l + r) >> 1;
          calcMax(node * 2, l, mid);
          calcMax(node * 2 + 1, mid + 1, r);
        }
      };
      if (this.n > 0) calcMax(1, 0, this.n - 1);

      frames.push({
        op: 'build',
        phase: 'visit',
        title: `Build ${cfg.label} Tree`,
        description: `Initializing Segment Tree for [${this.arr.join(', ')}] (${this.n} elements) using post-order recursion.`,
        pseudocodeLine: 0,
        snapshot: this.snapshot({
          metrics: { nodesVisited, lazyPushes: 0, arraySize: this.n }
        })
      });

      const rec = (node, l, r) => {
        nodesVisited += 1;
        if (l === r) {
          this.tree[node] = this.arr[l];
          builtNodes[node] = 'updated';
          frames.push({
            op: 'build',
            phase: 'update',
            title: `Leaf #${node} [${l}, ${r}] = ${this.arr[l]}`,
            description: `Base case l == r == ${l}: set tree[${node}] = arr[${l}] = ${this.arr[l]}.`,
            pseudocodeLine: 2,
            snapshot: this.snapshot({
              nodeStates: Object.assign({}, builtNodes, { [node]: 'active' }),
              activeArrayIdx: l,
              changedTreeNodes: [node],
              metrics: { nodesVisited, lazyPushes: 0, arraySize: this.n }
            })
          });
          builtNodes[node] = 'done';
          return;
        }

        const mid = (l + r) >> 1;
        rec(node * 2, l, mid);
        rec(node * 2 + 1, mid + 1, r);

        const lv = this.tree[node * 2];
        const rv = this.tree[node * 2 + 1];
        this.tree[node] = cfg.combine(lv, rv);

        const edgeStates = {};
        edgeStates[`${node}-${node * 2}`] = 'active';
        edgeStates[`${node}-${node * 2 + 1}`] = 'active';

        frames.push({
          op: 'build',
          phase: 'merge',
          title: `Merge #${node} [${l}, ${r}] = ${formatNumber(this.tree[node])}`,
          description: `Combine children [${l}, ${mid}] (${formatNumber(lv)}) and [${mid + 1}, ${r}] (${formatNumber(rv)}) via ${cfg.symbol} → ${formatNumber(this.tree[node])}.`,
          pseudocodeLine: 7,
          snapshot: this.snapshot({
            nodeStates: Object.assign({}, builtNodes, {
              [node]: 'updated',
              [node * 2]: 'total',
              [node * 2 + 1]: 'total'
            }),
            edgeStates,
            changedTreeNodes: [node],
            metrics: { nodesVisited, lazyPushes: 0, arraySize: this.n }
          })
        });
        builtNodes[node] = 'done';
      };

      if (this.n > 0) rec(1, 0, this.n - 1);

      frames.push({
        op: 'build',
        phase: 'done',
        title: `Build Complete (Root = ${formatNumber(this.tree[1])})`,
        description: `Built ${nodesVisited} nodes in O(N) time. Root node #1 holds the full-range ${cfg.label.toLowerCase()} = ${formatNumber(this.tree[1])}.`,
        pseudocodeLine: -1,
        snapshot: this.snapshot({
          nodeStates: { 1: 'total' },
          resultBanner: `Tree Ready • Root = ${formatNumber(this.tree[1])}`,
          metrics: { nodesVisited, lazyPushes: 0, arraySize: this.n }
        })
      });

      return { frames, rootValue: this.tree[1] };
    }

    _pushWithFrames(node, l, r, op, frames, persistentNodeStates, persistentEdgeStates, activeRange, counters) {
      if (this.lazy[node] === 0 || l === r) return;
      const cfg = this.getModeConfig();
      const delta = this.lazy[node];
      const mid = (l + r) >> 1;
      const left = node * 2;
      const right = node * 2 + 1;

      this.tree[left] = cfg.applyLazy(this.tree[left], l, mid, delta);
      if (l < mid) this.lazy[left] += delta;

      this.tree[right] = cfg.applyLazy(this.tree[right], mid + 1, r, delta);
      if (mid + 1 < r) this.lazy[right] += delta;

      this.lazy[node] = 0;
      counters.lazyPushes += 1;

      const edgeStates = Object.assign({}, persistentEdgeStates, {
        [`${node}-${left}`]: 'lazy',
        [`${node}-${right}`]: 'lazy'
      });
      const nodeStates = Object.assign({}, persistentNodeStates, {
        [node]: 'lazy',
        [left]: 'lazy',
        [right]: 'lazy'
      });

      const lineMap = { query: 3, pointUpdate: 4, rangeAdd: 5 };
      frames.push({
        op,
        phase: 'push-lazy',
        title: `Push Lazy (${delta >= 0 ? '+' : ''}${delta}) from #${node} [${l}, ${r}]`,
        description: `Propagated deferred tag (${delta >= 0 ? '+' : ''}${delta}) from #${node} down to left #${left} [${l}, ${mid}] and right #${right} [${mid + 1}, ${r}], clearing lazy[${node}].`,
        pseudocodeLine: lineMap[op] ?? 3,
        snapshot: this.snapshot({
          nodeStates,
          edgeStates,
          activeRange,
          changedTreeNodes: [left, right],
          changedLazyNodes: [node, left, right],
          metrics: {
            nodesVisited: counters.nodesVisited,
            lazyPushes: counters.lazyPushes,
            arraySize: this.n
          }
        })
      });
    }

    rangeQuery(ql, qr) {
      const cfg = this.getModeConfig();
      const frames = [];
      const nodeStates = {};
      const edgeStates = {};
      const activeRange = { l: ql, r: qr, label: `Query [${ql}, ${qr}]`, kind: 'query' };
      const counters = { nodesVisited: 0, lazyPushes: 0 };

      frames.push({
        op: 'query',
        phase: 'visit',
        title: `Start ${cfg.label} Query [${ql}, ${qr}]`,
        description: `Querying interval [${ql}, ${qr}] starting at root node #1 [0, ${this.n - 1}].`,
        pseudocodeLine: 0,
        snapshot: this.snapshot({
          nodeStates: { 1: 'active' },
          activeRange,
          metrics: { nodesVisited: 0, lazyPushes: 0, arraySize: this.n }
        })
      });

      const rec = (node, l, r, parentEdge) => {
        counters.nodesVisited += 1;
        if (parentEdge) edgeStates[parentEdge] = 'active';

        // Case 1: No overlap
        if (qr < l || r < ql) {
          nodeStates[node] = 'none';
          if (parentEdge) edgeStates[parentEdge] = 'none';
          frames.push({
            op: 'query',
            phase: 'no-overlap',
            title: `No Overlap at #${node} [${l}, ${r}]`,
            description: `[${l}, ${r}] is disjoint from [${ql}, ${qr}]. Prune branch and return identity (${formatNumber(cfg.identity)}).`,
            pseudocodeLine: 1,
            snapshot: this.snapshot({
              nodeStates: Object.assign({}, nodeStates),
              edgeStates: Object.assign({}, edgeStates),
              activeRange,
              metrics: Object.assign({ arraySize: this.n }, counters)
            })
          });
          return cfg.identity;
        }

        // Case 2: Total overlap
        if (ql <= l && r <= qr) {
          nodeStates[node] = 'total';
          if (parentEdge) edgeStates[parentEdge] = 'total';
          frames.push({
            op: 'query',
            phase: 'overlap',
            title: `Total Overlap at #${node} [${l}, ${r}] → ${formatNumber(this.tree[node])}`,
            description: `[${l}, ${r}] lies completely inside [${ql}, ${qr}]. Return cached tree[${node}] = ${formatNumber(this.tree[node])} without descending!`,
            pseudocodeLine: 2,
            snapshot: this.snapshot({
              nodeStates: Object.assign({}, nodeStates),
              edgeStates: Object.assign({}, edgeStates),
              activeRange,
              metrics: Object.assign({ arraySize: this.n }, counters)
            })
          });
          return this.tree[node];
        }

        // Case 3: Partial overlap
        nodeStates[node] = 'partial';
        frames.push({
          op: 'query',
          phase: 'partial',
          title: `Partial Overlap at #${node} [${l}, ${r}]`,
          description: `[${l}, ${r}] partially intersects [${ql}, ${qr}]. Must recurse into both children.`,
          pseudocodeLine: 4,
          snapshot: this.snapshot({
            nodeStates: Object.assign({}, nodeStates, { [node]: 'active' }),
            edgeStates: Object.assign({}, edgeStates),
            activeRange,
            metrics: Object.assign({ arraySize: this.n }, counters)
          })
        });

        if (this.lazy[node] !== 0) {
          this._pushWithFrames(node, l, r, 'query', frames, nodeStates, edgeStates, activeRange, counters);
        }

        const mid = (l + r) >> 1;
        const lv = rec(node * 2, l, mid, `${node}-${node * 2}`);
        const rv = rec(node * 2 + 1, mid + 1, r, `${node}-${node * 2 + 1}`);
        const merged = cfg.combine(lv, rv);

        frames.push({
          op: 'query',
          phase: 'merge',
          title: `Combine at #${node} [${l}, ${r}] → ${formatNumber(merged)}`,
          description: `Merged left (${formatNumber(lv)}) and right (${formatNumber(rv)}) via ${cfg.symbol} = ${formatNumber(merged)}.`,
          pseudocodeLine: 7,
          snapshot: this.snapshot({
            nodeStates: Object.assign({}, nodeStates, { [node]: 'active' }),
            edgeStates: Object.assign({}, edgeStates),
            activeRange,
            resultBanner: `Partial Result at #${node} = ${formatNumber(merged)}`,
            metrics: Object.assign({ arraySize: this.n }, counters)
          })
        });

        return merged;
      };

      const answer = rec(1, 0, this.n - 1, null);

      frames.push({
        op: 'query',
        phase: 'done',
        title: `${cfg.label}[${ql}, ${qr}] = ${formatNumber(answer)}`,
        description: `Query complete! Visited ${counters.nodesVisited} node(s)${counters.lazyPushes ? ` with ${counters.lazyPushes} lazy push(es)` : ''}. Final answer = ${formatNumber(answer)}.`,
        pseudocodeLine: 7,
        snapshot: this.snapshot({
          nodeStates: Object.assign({}, nodeStates),
          edgeStates: Object.assign({}, edgeStates),
          activeRange,
          resultBanner: `${cfg.label}[${ql}, ${qr}] = ${formatNumber(answer)}`,
          metrics: Object.assign({ arraySize: this.n, answer }, counters)
        })
      });

      return { frames, result: answer };
    }

    pointUpdate(idx, newVal) {
      const cfg = this.getModeConfig();
      const frames = [];
      const nodeStates = {};
      const edgeStates = {};
      const counters = { nodesVisited: 0, lazyPushes: 0 };
      const oldVal = this.arr[idx];

      frames.push({
        op: 'pointUpdate',
        phase: 'visit',
        title: `Point Update: arr[${idx}] = ${newVal}`,
        description: `Updating index ${idx} from ${oldVal} to ${newVal}. Tracing root-to-leaf path in O(log N).`,
        pseudocodeLine: 0,
        snapshot: this.snapshot({
          nodeStates: { 1: 'active' },
          activeArrayIdx: idx,
          metrics: Object.assign({ arraySize: this.n }, counters)
        })
      });

      const rec = (node, l, r, parentEdge) => {
        counters.nodesVisited += 1;
        if (parentEdge) edgeStates[parentEdge] = 'active';

        if (l === r) {
          this.arr[idx] = newVal;
          this.tree[node] = newVal;
          this.lazy[node] = 0;
          nodeStates[node] = 'updated';
          frames.push({
            op: 'pointUpdate',
            phase: 'update',
            title: `Update Leaf #${node} [${l}, ${r}] → ${newVal}`,
            description: `Reached leaf for index ${idx}. Updated arr[${idx}] and tree[${node}] from ${oldVal} to ${newVal}.`,
            pseudocodeLine: 2,
            snapshot: this.snapshot({
              nodeStates: Object.assign({}, nodeStates),
              edgeStates: Object.assign({}, edgeStates),
              activeArrayIdx: idx,
              changedTreeNodes: [node],
              changedArrIndices: [idx],
              metrics: Object.assign({ arraySize: this.n }, counters)
            })
          });
          return;
        }

        nodeStates[node] = 'partial';
        const mid = (l + r) >> 1;
        const goLeft = idx <= mid;

        frames.push({
          op: 'pointUpdate',
          phase: 'visit',
          title: `Descend from #${node} [${l}, ${r}] → ${goLeft ? 'Left' : 'Right'}`,
          description: `mid = ${mid}. Since index ${idx} ${goLeft ? '<=' : '>'} ${mid}, descend into ${goLeft ? `left child #${node * 2} [${l}, ${mid}]` : `right child #${node * 2 + 1} [${mid + 1}, ${r}]`}.`,
          pseudocodeLine: goLeft ? 6 : 7,
          snapshot: this.snapshot({
            nodeStates: Object.assign({}, nodeStates, { [node]: 'active' }),
            edgeStates: Object.assign({}, edgeStates),
            activeArrayIdx: idx,
            metrics: Object.assign({ arraySize: this.n }, counters)
          })
        });

        if (this.lazy[node] !== 0) {
          this._pushWithFrames(node, l, r, 'pointUpdate', frames, nodeStates, edgeStates, null, counters);
        }

        if (goLeft) {
          rec(node * 2, l, mid, `${node}-${node * 2}`);
        } else {
          rec(node * 2 + 1, mid + 1, r, `${node}-${node * 2 + 1}`);
        }

        const prevNodeVal = this.tree[node];
        this.tree[node] = cfg.combine(this.tree[node * 2], this.tree[node * 2 + 1]);
        nodeStates[node] = 'updated';
        if (parentEdge) edgeStates[parentEdge] = 'total';

        frames.push({
          op: 'pointUpdate',
          phase: 'merge',
          title: `Recalculate #${node} [${l}, ${r}]: ${formatNumber(prevNodeVal)} → ${formatNumber(this.tree[node])}`,
          description: `Pulling up updated child values: merge(${formatNumber(this.tree[node * 2])}, ${formatNumber(this.tree[node * 2 + 1])}) = ${formatNumber(this.tree[node])}.`,
          pseudocodeLine: 8,
          snapshot: this.snapshot({
            nodeStates: Object.assign({}, nodeStates),
            edgeStates: Object.assign({}, edgeStates),
            activeArrayIdx: idx,
            changedTreeNodes: [node],
            metrics: Object.assign({ arraySize: this.n }, counters)
          })
        });
      };

      rec(1, 0, this.n - 1, null);

      frames.push({
        op: 'pointUpdate',
        phase: 'done',
        title: `Updated arr[${idx}] = ${newVal} (Root = ${formatNumber(this.tree[1])})`,
        description: `Point update complete in ${counters.nodesVisited} steps. Root ${cfg.label.toLowerCase()} is now ${formatNumber(this.tree[1])}.`,
        pseudocodeLine: -1,
        snapshot: this.snapshot({
          nodeStates: Object.assign({}, nodeStates),
          edgeStates: Object.assign({}, edgeStates),
          activeArrayIdx: idx,
          resultBanner: `arr[${idx}] = ${newVal} • New Root = ${formatNumber(this.tree[1])}`,
          metrics: Object.assign({ arraySize: this.n }, counters)
        })
      });

      return { frames, rootValue: this.tree[1] };
    }

    rangeAdd(ql, qr, delta) {
      const cfg = this.getModeConfig();
      const frames = [];
      const nodeStates = {};
      const edgeStates = {};
      const sign = delta >= 0 ? `+${delta}` : String(delta);
      const activeRange = { l: ql, r: qr, label: `Range Add [${ql}, ${qr}] ${sign}`, kind: 'update' };
      const counters = { nodesVisited: 0, lazyPushes: 0 };

      // Keep logical base array synchronized for educational clarity
      const touchedArr = [];
      for (let i = ql; i <= qr; i++) {
        this.arr[i] += delta;
        touchedArr.push(i);
      }

      frames.push({
        op: 'rangeAdd',
        phase: 'visit',
        title: `Range Add [${ql}, ${qr}] ${sign} (Lazy Propagation)`,
        description: `Adding ${delta} to every index in [${ql}, ${qr}]. Fully covered subtrees will be updated in O(1) with deferred lazy tags!`,
        pseudocodeLine: 0,
        snapshot: this.snapshot({
          nodeStates: { 1: 'active' },
          activeRange,
          changedArrIndices: touchedArr,
          metrics: Object.assign({ arraySize: this.n }, counters)
        })
      });

      const rec = (node, l, r, parentEdge) => {
        counters.nodesVisited += 1;
        if (parentEdge) edgeStates[parentEdge] = 'active';

        // No overlap
        if (qr < l || r < ql) {
          nodeStates[node] = 'none';
          if (parentEdge) edgeStates[parentEdge] = 'none';
          frames.push({
            op: 'rangeAdd',
            phase: 'no-overlap',
            title: `No Overlap at #${node} [${l}, ${r}]`,
            description: `[${l}, ${r}] does not intersect [${ql}, ${qr}]. Skip subtree.`,
            pseudocodeLine: 1,
            snapshot: this.snapshot({
              nodeStates: Object.assign({}, nodeStates),
              edgeStates: Object.assign({}, edgeStates),
              activeRange,
              metrics: Object.assign({ arraySize: this.n }, counters)
            })
          });
          return;
        }

        // Total overlap — apply immediately & defer children via lazy tag
        if (ql <= l && r <= qr) {
          const prev = this.tree[node];
          this.tree[node] = cfg.applyLazy(this.tree[node], l, r, delta);
          const taggedLazy = l < r;
          if (taggedLazy) {
            this.lazy[node] += delta;
          }
          nodeStates[node] = taggedLazy ? 'lazy' : 'updated';
          if (parentEdge) edgeStates[parentEdge] = taggedLazy ? 'lazy' : 'total';

          frames.push({
            op: 'rangeAdd',
            phase: taggedLazy ? 'push-lazy' : 'update',
            title: taggedLazy
              ? `Lazy Tag #${node} [${l}, ${r}]: ${formatNumber(prev)} → ${formatNumber(this.tree[node])}`
              : `Update Leaf #${node} [${l}, ${r}]: ${formatNumber(prev)} → ${formatNumber(this.tree[node])}`,
            description: taggedLazy
              ? `Total overlap! Updated tree[${node}] = ${formatNumber(this.tree[node])} and set lazy[${node}] = ${this.lazy[node] >= 0 ? '+' : ''}${this.lazy[node]}. Children are deferred until needed.`
              : `Total overlap at leaf #${node}. Updated tree[${node}] directly to ${formatNumber(this.tree[node])}.`,
            pseudocodeLine: 3,
            snapshot: this.snapshot({
              nodeStates: Object.assign({}, nodeStates),
              edgeStates: Object.assign({}, edgeStates),
              activeRange,
              changedTreeNodes: [node],
              changedLazyNodes: taggedLazy ? [node] : [],
              metrics: Object.assign({ arraySize: this.n }, counters)
            })
          });
          return;
        }

        // Partial overlap
        nodeStates[node] = 'partial';
        frames.push({
          op: 'rangeAdd',
          phase: 'partial',
          title: `Partial Overlap at #${node} [${l}, ${r}]`,
          description: `[${l}, ${r}] partially intersects [${ql}, ${qr}]. Push any pending lazy tag, then recurse left and right.`,
          pseudocodeLine: 6,
          snapshot: this.snapshot({
            nodeStates: Object.assign({}, nodeStates, { [node]: 'active' }),
            edgeStates: Object.assign({}, edgeStates),
            activeRange,
            metrics: Object.assign({ arraySize: this.n }, counters)
          })
        });

        if (this.lazy[node] !== 0) {
          this._pushWithFrames(node, l, r, 'rangeAdd', frames, nodeStates, edgeStates, activeRange, counters);
        }

        const mid = (l + r) >> 1;
        rec(node * 2, l, mid, `${node}-${node * 2}`);
        rec(node * 2 + 1, mid + 1, r, `${node}-${node * 2 + 1}`);

        const prev = this.tree[node];
        this.tree[node] = cfg.combine(this.tree[node * 2], this.tree[node * 2 + 1]);
        nodeStates[node] = 'updated';

        frames.push({
          op: 'rangeAdd',
          phase: 'merge',
          title: `Pull Up #${node} [${l}, ${r}]: ${formatNumber(prev)} → ${formatNumber(this.tree[node])}`,
          description: `Recomputed tree[${node}] from updated children: merge(${formatNumber(this.tree[node * 2])}, ${formatNumber(this.tree[node * 2 + 1])}) = ${formatNumber(this.tree[node])}.`,
          pseudocodeLine: 9,
          snapshot: this.snapshot({
            nodeStates: Object.assign({}, nodeStates),
            edgeStates: Object.assign({}, edgeStates),
            activeRange,
            changedTreeNodes: [node],
            metrics: Object.assign({ arraySize: this.n }, counters)
          })
        });
      };

      rec(1, 0, this.n - 1, null);

      const pendingCount = this.lazy.filter((v) => v !== 0).length;
      frames.push({
        op: 'rangeAdd',
        phase: 'done',
        title: `Range Add [${ql}, ${qr}] ${sign} Complete`,
        description: `Visited ${counters.nodesVisited} node(s) in O(log N). Active pending lazy tags in tree: ${pendingCount}. Run a Range Query intersecting [${ql}, ${qr}] to watch lazy push-down!`,
        pseudocodeLine: -1,
        snapshot: this.snapshot({
          nodeStates: Object.assign({}, nodeStates),
          edgeStates: Object.assign({}, edgeStates),
          activeRange,
          resultBanner: `Added ${sign} to [${ql}, ${qr}] • Pending Lazy Tags: ${pendingCount}`,
          metrics: Object.assign({ arraySize: this.n, pendingLazyTags: pendingCount }, counters)
        })
      });

      return { frames, rootValue: this.tree[1] };
    }
  }

  // Expose engine for automated verification tests
  DSViz.engines = DSViz.engines || {};
  DSViz.engines.SegmentTree = SegmentTreeEngine;

  // Map node visual state token to CSS variables
  const STATE_STYLE = {
    default: { fill: 'var(--node-fill)', stroke: 'var(--node-stroke)', strokeWidth: 2, text: 'var(--text-primary)' },
    done: { fill: 'var(--node-fill)', stroke: 'var(--node-stroke)', strokeWidth: 2, text: 'var(--text-primary)' },
    active: { fill: 'rgba(56, 189, 248, 0.22)', stroke: 'var(--accent-cyan)', strokeWidth: 3, text: 'var(--text-primary)', glow: true },
    total: { fill: 'rgba(16, 185, 129, 0.22)', stroke: 'var(--accent-emerald)', strokeWidth: 3, text: 'var(--text-primary)', glow: true },
    partial: { fill: 'rgba(245, 158, 11, 0.20)', stroke: 'var(--accent-amber)', strokeWidth: 2.6, text: 'var(--text-primary)' },
    none: { fill: 'rgba(100, 116, 139, 0.14)', stroke: 'var(--accent-slate)', strokeWidth: 1.8, text: 'var(--text-muted)', dashed: true },
    updated: { fill: 'rgba(16, 185, 129, 0.24)', stroke: 'var(--accent-emerald)', strokeWidth: 3, text: 'var(--text-primary)', glow: true },
    lazy: { fill: 'rgba(167, 139, 250, 0.24)', stroke: 'var(--accent-violet)', strokeWidth: 3, text: 'var(--text-primary)', glow: true }
  };

  const EDGE_COLOR = {
    default: 'var(--edge-default)',
    active: 'var(--accent-cyan)',
    total: 'var(--accent-emerald)',
    lazy: 'var(--accent-violet)',
    none: 'var(--accent-slate)'
  };

  function renderSegmentTreeScene(sceneGroup, frame) {
    const snap = frame.snapshot;
    const layout = DSViz.layout.layoutSegmentTree(snap.n);
    const { positions, arrayCells, nodeRadius, bounds } = layout;

    // 1. Optional result banner at top-right of scene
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

    // 2. Subtle vertical guides from leaves down to array strip
    const guideLayer = createSvgEl('g', { class: 'seg-leaf-guides' });
    for (const key of Object.keys(positions)) {
      const pos = positions[key];
      if (!pos.isLeaf) continue;
      const cell = arrayCells[pos.l];
      if (!cell) continue;
      guideLayer.appendChild(
        createSvgEl('line', {
          x1: pos.x,
          y1: pos.y + nodeRadius + 16,
          x2: cell.cx,
          y2: cell.y - 4,
          stroke: 'var(--border-subtle)',
          'stroke-width': 1.2,
          'stroke-dasharray': '4 4',
          opacity: '0.65'
        })
      );
    }
    sceneGroup.appendChild(guideLayer);

    // 3. Tree edges (radiate cleanly from circle perimeters so [l, r] labels stay clear)
    const edgeLayer = createSvgEl('g', { class: 'seg-edges' });
    for (const key of Object.keys(positions)) {
      const p = positions[key];
      if (p.isLeaf) continue;
      const children = [p.idx * 2, p.idx * 2 + 1];
      for (const cIdx of children) {
        const c = positions[cIdx];
        if (!c) continue;
        const eKey = `${p.idx}-${cIdx}`;
        const state = snap.edgeStates[eKey] || 'default';
        const color = EDGE_COLOR[state] || EDGE_COLOR.default;
        const width = state === 'default' ? 1.8 : state === 'none' ? 1.5 : 3;

        const dx = c.x - p.x;
        const dy = c.y - p.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;

        edgeLayer.appendChild(
          createSvgEl('line', {
            x1: p.x + ux * nodeRadius,
            y1: p.y + uy * nodeRadius,
            x2: c.x - ux * nodeRadius,
            y2: c.y - uy * nodeRadius,
            stroke: color,
            'stroke-width': width,
            'stroke-dasharray': state === 'none' ? '5 4' : null,
            opacity: state === 'none' ? '0.45' : '0.92'
          })
        );
      }
    }
    sceneGroup.appendChild(edgeLayer);

    // 4. Tree nodes
    const nodeLayer = createSvgEl('g', { class: 'seg-nodes' });
    for (const key of Object.keys(positions)) {
      const p = positions[key];
      const val = snap.tree[p.idx];
      const lazyVal = snap.lazy[p.idx] || 0;
      const stateKey = snap.nodeStates[p.idx] || 'default';
      const st = STATE_STYLE[stateKey] || STATE_STYLE.default;

      const g = createSvgEl('g', { class: 'viz-node' });
      g.appendChild(
        createSvgEl(
          'title',
          {},
          `Node #${p.idx} | Range [${p.l}, ${p.r}] | Value: ${formatNumber(val)} | Lazy: ${lazyVal}`
        )
      );

      // Node circle
      g.appendChild(
        createSvgEl('circle', {
          cx: p.x,
          cy: p.y,
          r: nodeRadius,
          fill: st.fill,
          stroke: st.stroke,
          'stroke-width': st.strokeWidth,
          'stroke-dasharray': st.dashed ? '4 3' : null,
          filter: st.glow ? 'url(#node-glow)' : null
        })
      );

      // Node value
      const valText = val === null || val === undefined ? '·' : formatNumber(val);
      g.appendChild(
        createSvgEl(
          'text',
          {
            x: p.x,
            y: p.y + 5,
            'text-anchor': 'middle',
            fill: st.text,
            'font-size': valText.length > 4 ? '12' : '14',
            'font-weight': '700',
            'font-family': 'var(--font-mono)'
          },
          valText
        )
      );

      // Heap index pill (#i) top-left
      const idxBadgeX = p.x - nodeRadius + 2;
      const idxBadgeY = p.y - nodeRadius + 2;
      g.appendChild(
        createSvgEl('rect', {
          x: idxBadgeX - 11,
          y: idxBadgeY - 9,
          width: p.idx >= 10 ? 24 : 20,
          height: 16,
          rx: 5,
          fill: 'var(--bg-elevated)',
          stroke: 'var(--border-subtle)',
          'stroke-width': 1
        })
      );
      g.appendChild(
        createSvgEl(
          'text',
          {
            x: idxBadgeX + (p.idx >= 10 ? 1 : -1),
            y: idxBadgeY + 3,
            'text-anchor': 'middle',
            fill: 'var(--text-muted)',
            'font-size': '9.5',
            'font-weight': '600',
            'font-family': 'var(--font-mono)'
          },
          `#${p.idx}`
        )
      );

      // Interval range label [l, r] directly below circle
      g.appendChild(
        createSvgEl(
          'text',
          {
            x: p.x,
            y: p.y + nodeRadius + 14,
            'text-anchor': 'middle',
            fill: 'var(--text-secondary)',
            'font-size': '10.5',
            'font-weight': '500',
            'font-family': 'var(--font-mono)'
          },
          p.isLeaf ? `[${p.l}]` : `[${p.l}, ${p.r}]`
        )
      );

      // Pending Lazy Tag badge top-right when lazyVal != 0
      if (lazyVal !== 0) {
        const lazyStr = lazyVal > 0 ? `+${lazyVal}` : String(lazyVal);
        const bw = Math.max(28, lazyStr.length * 7 + 12);
        const bx = p.x + nodeRadius - 6;
        const by = p.y - nodeRadius - 8;
        g.appendChild(
          createSvgEl('rect', {
            x: bx,
            y: by,
            width: bw,
            height: 18,
            rx: 9,
            fill: 'var(--accent-violet)',
            stroke: 'var(--bg-canvas)',
            'stroke-width': 1.5
          })
        );
        g.appendChild(
          createSvgEl(
            'text',
            {
              x: bx + bw / 2,
              y: by + 12.5,
              'text-anchor': 'middle',
              fill: '#0b1120',
              'font-size': '10.5',
              'font-weight': '800',
              'font-family': 'var(--font-mono)'
            },
            lazyStr
          )
        );
      }

      nodeLayer.appendChild(g);
    }
    sceneGroup.appendChild(nodeLayer);

    // 5. Base Array Strip aligned under leaves
    const arrLayer = createSvgEl('g', { class: 'seg-base-array' });
    arrLayer.appendChild(
      createSvgEl(
        'text',
        {
          x: arrayCells[0] ? arrayCells[0].x : 40,
          y: layout.arrayY - 10,
          fill: 'var(--text-muted)',
          'font-size': '11',
          'font-weight': '600',
          'letter-spacing': '0.06em'
        },
        'BASE ARRAY  arr[0 .. ' + (snap.n - 1) + ']'
      )
    );

    for (const cell of arrayCells) {
      const inRange =
        snap.activeRange && cell.index >= snap.activeRange.l && cell.index <= snap.activeRange.r;
      const isPoint = snap.activeArrayIdx === cell.index;
      const isChanged = snap.changedArrIndices && snap.changedArrIndices.includes(cell.index);

      let fill = 'var(--bg-surface)';
      let stroke = 'var(--border-subtle)';
      let sw = 1.5;
      if (isPoint || isChanged) {
        fill = 'rgba(16, 185, 129, 0.22)';
        stroke = 'var(--accent-emerald)';
        sw = 2.4;
      } else if (inRange) {
        fill =
          snap.activeRange.kind === 'update'
            ? 'rgba(167, 139, 250, 0.20)'
            : 'rgba(56, 189, 248, 0.18)';
        stroke =
          snap.activeRange.kind === 'update' ? 'var(--accent-violet)' : 'var(--accent-cyan)';
        sw = 2.2;
      }

      arrLayer.appendChild(
        createSvgEl('rect', {
          x: cell.x,
          y: cell.y,
          width: cell.width,
          height: cell.height,
          rx: 8,
          fill,
          stroke,
          'stroke-width': sw
        })
      );

      arrLayer.appendChild(
        createSvgEl(
          'text',
          {
            x: cell.cx,
            y: cell.y + 27,
            'text-anchor': 'middle',
            fill: 'var(--text-primary)',
            'font-size': '14',
            'font-weight': '700',
            'font-family': 'var(--font-mono)'
          },
          formatNumber(snap.arr[cell.index])
        )
      );

      arrLayer.appendChild(
        createSvgEl(
          'text',
          {
            x: cell.cx,
            y: cell.y + cell.height + 16,
            'text-anchor': 'middle',
            fill: 'var(--text-muted)',
            'font-size': '11',
            'font-family': 'var(--font-mono)'
          },
          `[${cell.index}]`
        )
      );
    }

    // Active range bracket underneath the base array strip
    if (snap.activeRange && arrayCells[snap.activeRange.l] && arrayCells[snap.activeRange.r]) {
      const leftCell = arrayCells[snap.activeRange.l];
      const rightCell = arrayCells[snap.activeRange.r];
      const bx1 = leftCell.x + 4;
      const bx2 = rightCell.x + rightCell.width - 4;
      const by = leftCell.y + leftCell.height + 26;
      const color =
        snap.activeRange.kind === 'update' ? 'var(--accent-violet)' : 'var(--accent-cyan)';

      arrLayer.appendChild(
        createSvgEl('path', {
          d: `M ${bx1} ${by - 6} L ${bx1} ${by} L ${bx2} ${by} L ${bx2} ${by - 6}`,
          fill: 'none',
          stroke: color,
          'stroke-width': 2.2,
          'stroke-linecap': 'round'
        })
      );
      arrLayer.appendChild(
        createSvgEl(
          'text',
          {
            x: (bx1 + bx2) / 2,
            y: by + 16,
            'text-anchor': 'middle',
            fill: color,
            'font-size': '11.5',
            'font-weight': '700',
            'font-family': 'var(--font-mono)'
          },
          snap.activeRange.label
        )
      );
    }

    sceneGroup.appendChild(arrLayer);
    return { bounds };
  }

  function renderSegmentTreeInspector(container, frame) {
    container.innerHTML = '';
    const snap = frame.snapshot;
    const cfg = MODES[snap.mode];

    // Summary stat chips
    const statsGrid = createEl('div', { className: 'inspector-stats' }, [
      createEl('div', { className: 'stat-card' }, [
        createEl('span', { className: 'stat-label', text: 'Mode' }),
        createEl('span', { className: 'stat-value', text: cfg.label })
      ]),
      createEl('div', { className: 'stat-card' }, [
        createEl('span', { className: 'stat-label', text: 'Visited' }),
        createEl('span', { className: 'stat-value', text: String(snap.metrics.nodesVisited ?? 0) })
      ]),
      createEl('div', { className: 'stat-card' }, [
        createEl('span', { className: 'stat-label', text: 'Lazy Pushes' }),
        createEl('span', { className: 'stat-value', text: String(snap.metrics.lazyPushes ?? 0) })
      ])
    ]);
    container.appendChild(statsGrid);

    const buildArrayBlock = (title, items, changedSet, isLazy = false) => {
      const section = createEl('div', { className: 'mem-section' });
      section.appendChild(createEl('h4', { className: 'mem-title', text: title }));
      const grid = createEl('div', { className: 'mem-grid' });
      for (const item of items) {
        const isChanged = changedSet && changedSet.includes(item.idx);
        const isNonZeroLazy = isLazy && item.val !== 0;
        const cell = createEl(
          'div',
          {
            className: `mem-cell${isChanged ? ' is-changed' : ''}${isNonZeroLazy ? ' is-lazy' : ''}`
          },
          [
            createEl('span', { className: 'mem-idx', text: String(item.idx) }),
            createEl('span', {
              className: 'mem-val',
              text:
                item.val === null || item.val === undefined
                  ? '·'
                  : isLazy && item.val > 0
                    ? `+${item.val}`
                    : formatNumber(item.val)
            })
          ]
        );
        grid.appendChild(cell);
      }
      section.appendChild(grid);
      return section;
    };

    // Logical base array arr[]
    container.appendChild(
      buildArrayBlock(
        `arr[0..${snap.n - 1}] (Logical Base Array)`,
        snap.arr.map((v, i) => ({ idx: i, val: v })),
        snap.changedArrIndices
      )
    );

    // 1-indexed heap tree[] (only indices that hold tree nodes)
    const treeItems = [];
    const lazyItems = [];
    for (let i = 1; i <= snap.maxNodeIndex; i++) {
      if (snap.tree[i] !== null && snap.tree[i] !== undefined) {
        treeItems.push({ idx: i, val: snap.tree[i] });
        lazyItems.push({ idx: i, val: snap.lazy[i] || 0 });
      }
    }

    container.appendChild(
      buildArrayBlock(`tree[] (1-Indexed Heap Array)`, treeItems, snap.changedTreeNodes)
    );

    container.appendChild(
      buildArrayBlock(`lazy[] (Deferred Range Tags)`, lazyItems, snap.changedLazyNodes, true)
    );
  }

  function createSegmentTreeController(callbacks) {
    const engine = new SegmentTreeEngine([2, 5, 1, 4, 9, 3, 7, 6], 'sum');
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
        return [engine.createIdleFrame()];
      },
      buildArray(values, mode, autoplay = true) {
        const { frames } = engine.build(values, mode);
        callbacks.emitOperation({
          label: `Build ${MODES[mode].label} [${values.join(', ')}]`,
          frames,
          autoplay
        });
        notifyUi();
      },
      setMode(mode) {
        if (!MODES[mode] || mode === engine.mode) return;
        const { frames } = engine.build(engine.arr.slice(), mode);
        callbacks.emitOperation({
          label: `Switch to ${MODES[mode].label} & Rebuild`,
          frames,
          autoplay: true
        });
        notifyUi();
      },
      runQuery(ql, qr) {
        const { frames, result } = engine.rangeQuery(ql, qr);
        callbacks.emitOperation({
          label: `${MODES[engine.mode].label}[${ql}, ${qr}] → ${formatNumber(result)}`,
          frames,
          autoplay: true
        });
        notifyUi();
      },
      runPointUpdate(idx, val) {
        const { frames } = engine.pointUpdate(idx, val);
        callbacks.emitOperation({
          label: `Point Update arr[${idx}] = ${val}`,
          frames,
          autoplay: true
        });
        notifyUi();
      },
      runRangeAdd(ql, qr, delta) {
        const { frames } = engine.rangeAdd(ql, qr, delta);
        const sign = delta >= 0 ? `+${delta}` : String(delta);
        callbacks.emitOperation({
          label: `Range Add [${ql}, ${qr}] ${sign}`,
          frames,
          autoplay: true
        });
        notifyUi();
      },
      applyPreset(preset) {
        if (preset.followUpRangeAdd) {
          engine.build(preset.array, preset.mode);
          const { ql, qr, delta } = preset.followUpRangeAdd;
          const { frames } = engine.rangeAdd(ql, qr, delta);
          callbacks.emitOperation({
            label: `Preset "${preset.label}": Range Add [${ql}, ${qr}] +${delta}`,
            frames,
            autoplay: true
          });
        } else {
          const { frames } = engine.build(preset.array, preset.mode);
          callbacks.emitOperation({
            label: `Preset "${preset.label}"`,
            frames,
            autoplay: true
          });
        }
        notifyUi();
      },
      randomize() {
        const len = 8;
        const arr = Array.from({ length: len }, () => Math.floor(Math.random() * 19) + 1);
        const { frames } = engine.build(arr, engine.mode);
        callbacks.emitOperation({
          label: `Random Array [${arr.join(', ')}]`,
          frames,
          autoplay: true
        });
        notifyUi();
      }
    };
  }

  function renderSegmentTreeControls(container, controller) {
    container.innerHTML = '';

    const errorBox = createEl('div', { className: 'control-error', style: 'display:none;' });

    const showError = (msg) => {
      if (!msg) {
        errorBox.style.display = 'none';
        errorBox.textContent = '';
      } else {
        errorBox.style.display = 'block';
        errorBox.textContent = msg;
      }
    };

    // 1. Aggregation Mode Switcher
    const modeSection = createEl('section', { className: 'control-group' });
    modeSection.appendChild(createEl('label', { className: 'control-label', text: 'Aggregation Mode' }));
    const modeRow = createEl('div', { className: 'segmented-control' });
    const modeButtons = {};
    for (const m of Object.values(MODES)) {
      const btn = createEl('button', {
        type: 'button',
        className: `seg-btn${controller.engine.mode === m.id ? ' is-active' : ''}`,
        text: m.label.replace('Range ', ''),
        onClick: () => {
          showError('');
          controller.setMode(m.id);
        }
      });
      modeButtons[m.id] = btn;
      modeRow.appendChild(btn);
    }
    modeSection.appendChild(modeRow);
    container.appendChild(modeSection);

    // 2. Build Array Input
    const buildSection = createEl('section', { className: 'control-group' });
    buildSection.appendChild(
      createEl('label', { className: 'control-label', for: 'seg-arr-input', text: 'Base Array (1–16 ints)' })
    );
    const arrInput = createEl('input', {
      id: 'seg-arr-input',
      type: 'text',
      className: 'text-input mono',
      value: controller.engine.arr.join(', '),
      placeholder: 'e.g. 2, 5, 1, 4, 9, 3'
    });
    const buildBtnRow = createEl('div', { className: 'btn-row' }, [
      createEl('button', {
        type: 'button',
        className: 'btn btn-primary',
        text: 'Build Tree',
        onClick: () => {
          const parsed = parseIntList(arrInput.value, { minLen: 1, maxLen: 16 });
          if (!parsed.ok) return showError(parsed.error);
          showError('');
          controller.buildArray(parsed.values, controller.engine.mode, true);
        }
      }),
      createEl('button', {
        type: 'button',
        className: 'btn btn-secondary',
        text: 'Random',
        onClick: () => {
          showError('');
          controller.randomize();
        }
      })
    ]);
    buildSection.appendChild(arrInput);
    buildSection.appendChild(buildBtnRow);
    container.appendChild(buildSection);

    // 3. Operation Tabs: Query / Point Update / Lazy Range Add
    const opsSection = createEl('section', { className: 'control-group' });
    opsSection.appendChild(createEl('label', { className: 'control-label', text: 'Operations' }));

    const opTabs = createEl('div', { className: 'mini-tabs' });
    const opPanels = {};
    let activeOp = 'query';

    const setActiveOp = (opId) => {
      activeOp = opId;
      showError('');
      for (const [id, info] of Object.entries(opPanels)) {
        info.btn.classList.toggle('is-active', id === opId);
        info.panel.style.display = id === opId ? 'flex' : 'none';
      }
    };

    // Range Query Form
    const qL = createEl('input', { type: 'number', className: 'num-input mono', min: 0, max: 15, value: 1 });
    const qR = createEl('input', { type: 'number', className: 'num-input mono', min: 0, max: 15, value: 5 });
    const queryPanel = createEl('div', { className: 'op-panel' }, [
      createEl('div', { className: 'field-pair' }, [
        createEl('label', { className: 'field-mini' }, [createEl('span', { text: 'Left L' }), qL]),
        createEl('label', { className: 'field-mini' }, [createEl('span', { text: 'Right R' }), qR])
      ]),
      createEl('button', {
        type: 'button',
        className: 'btn btn-cyan btn-full',
        text: 'Run Range Query [L, R]',
        onClick: () => {
          const l = parseInt(qL.value, 10);
          const r = parseInt(qR.value, 10);
          const n = controller.engine.n;
          if (Number.isNaN(l) || Number.isNaN(r) || l < 0 || r >= n || l > r) {
            return showError(`Enter valid bounds: 0 <= L <= R <= ${n - 1}.`);
          }
          showError('');
          controller.runQuery(l, r);
        }
      })
    ]);

    // Point Update Form
    const pIdx = createEl('input', { type: 'number', className: 'num-input mono', min: 0, max: 15, value: 3 });
    const pVal = createEl('input', { type: 'number', className: 'num-input mono', min: -999, max: 999, value: 12 });
    const pointPanel = createEl('div', { className: 'op-panel', style: 'display:none;' }, [
      createEl('div', { className: 'field-pair' }, [
        createEl('label', { className: 'field-mini' }, [createEl('span', { text: 'Index' }), pIdx]),
        createEl('label', { className: 'field-mini' }, [createEl('span', { text: 'New Value' }), pVal])
      ]),
      createEl('button', {
        type: 'button',
        className: 'btn btn-emerald btn-full',
        text: 'Apply Point Update',
        onClick: () => {
          const idx = parseInt(pIdx.value, 10);
          const val = parseInt(pVal.value, 10);
          const n = controller.engine.n;
          if (Number.isNaN(idx) || idx < 0 || idx >= n) {
            return showError(`Index must be between 0 and ${n - 1}.`);
          }
          if (Number.isNaN(val) || val < -999 || val > 999) {
            return showError('Value must be an integer between -999 and 999.');
          }
          showError('');
          controller.runPointUpdate(idx, val);
        }
      })
    ]);

    // Lazy Range Add Form
    const rL = createEl('input', { type: 'number', className: 'num-input mono', min: 0, max: 15, value: 1 });
    const rR = createEl('input', { type: 'number', className: 'num-input mono', min: 0, max: 15, value: 5 });
    const rDelta = createEl('input', { type: 'number', className: 'num-input mono', min: -100, max: 100, value: 4 });
    const rangeAddPanel = createEl('div', { className: 'op-panel', style: 'display:none;' }, [
      createEl('div', { className: 'field-triple' }, [
        createEl('label', { className: 'field-mini' }, [createEl('span', { text: 'Left L' }), rL]),
        createEl('label', { className: 'field-mini' }, [createEl('span', { text: 'Right R' }), rR]),
        createEl('label', { className: 'field-mini' }, [createEl('span', { text: 'Delta' }), rDelta])
      ]),
      createEl('button', {
        type: 'button',
        className: 'btn btn-violet btn-full',
        text: 'Lazy Range Add [L, R] += Δ',
        onClick: () => {
          const l = parseInt(rL.value, 10);
          const r = parseInt(rR.value, 10);
          const d = parseInt(rDelta.value, 10);
          const n = controller.engine.n;
          if (Number.isNaN(l) || Number.isNaN(r) || l < 0 || r >= n || l > r) {
            return showError(`Enter valid bounds: 0 <= L <= R <= ${n - 1}.`);
          }
          if (Number.isNaN(d) || d === 0 || d < -200 || d > 200) {
            return showError('Delta must be a non-zero integer between -200 and 200.');
          }
          showError('');
          controller.runRangeAdd(l, r, d);
        }
      })
    ]);

    const defs = [
      { id: 'query', label: 'Query', panel: queryPanel },
      { id: 'point', label: 'Point Set', panel: pointPanel },
      { id: 'rangeAdd', label: 'Lazy Add', panel: rangeAddPanel }
    ];
    for (const d of defs) {
      const btn = createEl('button', {
        type: 'button',
        className: `mini-tab${d.id === activeOp ? ' is-active' : ''}`,
        text: d.label,
        onClick: () => setActiveOp(d.id)
      });
      opTabs.appendChild(btn);
      opPanels[d.id] = { btn, panel: d.panel };
    }

    opsSection.appendChild(opTabs);
    opsSection.appendChild(queryPanel);
    opsSection.appendChild(pointPanel);
    opsSection.appendChild(rangeAddPanel);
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

    // Sync inputs whenever engine state changes
    controller.setUiSync(() => {
      const n = controller.engine.n;
      const maxIdx = Math.max(0, n - 1);
      arrInput.value = controller.engine.arr.join(', ');
      for (const inp of [qL, qR, pIdx, rL, rR]) {
        inp.max = String(maxIdx);
        if (parseInt(inp.value, 10) > maxIdx) inp.value = String(maxIdx);
      }
      for (const [id, btn] of Object.entries(modeButtons)) {
        btn.classList.toggle('is-active', controller.engine.mode === id);
      }
    });
  }

  DSViz.registry.register({
    id: 'segment-tree',
    name: 'Segment Tree',
    shortName: 'Segment Tree',
    category: 'Range Query Tree',
    tagline: 'Hierarchical range aggregates with O(log N) queries, updates, and lazy propagation.',
    legend: [
      { label: 'Active / Visiting', token: 'cyan' },
      { label: 'Total Overlap / Updated', token: 'emerald' },
      { label: 'Partial Overlap', token: 'amber' },
      { label: 'Lazy Tag / Push', token: 'violet' },
      { label: 'No Overlap (Pruned)', token: 'slate' }
    ],
    complexity: [
      { op: 'Build', time: 'O(N)', space: 'O(4N)' },
      { op: 'Range Query', time: 'O(log N)', space: 'O(log N)' },
      { op: 'Point Update', time: 'O(log N)', space: 'O(log N)' },
      { op: 'Lazy Range Add', time: 'O(log N)', space: 'O(log N)' }
    ],
    pseudocode: PSEUDOCODE,
    createController: createSegmentTreeController,
    renderControls: renderSegmentTreeControls,
    renderScene: renderSegmentTreeScene,
    renderInspector: renderSegmentTreeInspector
  });
})(window.DSViz);
