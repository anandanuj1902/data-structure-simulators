/**
 * Deterministic SVG Layout Algorithms for Trees and Forests.
 *
 * 1. layoutSegmentTree:
 *    Assigns leaf i to horizontal slot padX + i * leafGap, and places every
 *    internal node covering [l, r] at the midpoint (x(l) + x(r)) / 2.
 *    This mathematically guarantees zero node collisions for any array size n
 *    (power-of-two or non-power-of-two) and vertically aligns leaves with the
 *    base array strip directly beneath the tree.
 *
 * 2. layoutForest:
 *    Bottom-up subtree-width layout for Disjoint Set Union forests. Groups nodes
 *    by root component, places trees side-by-side with stable child ordering, and
 *    computes bounding boxes for each connected component.
 */
(function (DSViz) {
  'use strict';

  function layoutSegmentTree(n, activeNodesMap) {
    const padX = 72;
    const padY = 64;
    const leafGap = n <= 8 ? 104 : n <= 12 ? 86 : 74;
    const levelGap = 96;
    const nodeRadius = n <= 12 ? 26 : 22;

    const leafX = (idx) => padX + idx * leafGap;

    const positions = {};
    let maxDepth = 0;

    function place(nodeIdx, l, r, depth) {
      if (depth > maxDepth) maxDepth = depth;
      const x = (leafX(l) + leafX(r)) / 2;
      const y = padY + depth * levelGap;
      positions[nodeIdx] = { idx: nodeIdx, l, r, depth, x, y, isLeaf: l === r };
      if (l < r) {
        const mid = (l + r) >> 1;
        place(nodeIdx * 2, l, mid, depth + 1);
        place(nodeIdx * 2 + 1, mid + 1, r, depth + 1);
      }
    }

    if (n > 0) {
      place(1, 0, n - 1, 0);
    }

    const arrayY = padY + (maxDepth + 1) * levelGap + 30;
    const cellWidth = Math.min(72, leafGap - 12);
    const cellHeight = 44;

    const arrayCells = [];
    for (let i = 0; i < n; i++) {
      arrayCells.push({
        index: i,
        cx: leafX(i),
        x: leafX(i) - cellWidth / 2,
        y: arrayY,
        width: cellWidth,
        height: cellHeight
      });
    }

    const totalWidth = Math.max(420, padX * 2 + Math.max(0, n - 1) * leafGap);
    const totalHeight = arrayY + cellHeight + 72;

    return {
      positions,
      arrayCells,
      nodeRadius,
      leafGap,
      levelGap,
      maxDepth,
      arrayY,
      bounds: { x: 0, y: 0, width: totalWidth, height: totalHeight }
    };
  }

  function layoutForest(parent) {
    const n = parent.length;
    const nodeRadius = 24;
    const minSlot = 78;
    const siblingGap = 18;
    const treeGap = 62;
    const levelGap = 92;
    const padX = 64;
    const padY = 76;

    const children = Array.from({ length: n }, () => []);
    const roots = [];

    for (let i = 0; i < n; i++) {
      if (parent[i] === i) {
        roots.push(i);
      } else if (parent[i] >= 0 && parent[i] < n) {
        children[parent[i]].push(i);
      }
    }

    const subtreeWidth = new Array(n).fill(minSlot);
    const depthOf = new Array(n).fill(0);
    const subtreeMembers = Array.from({ length: n }, () => []);
    let maxDepth = 0;

    function measure(u, depth) {
      depthOf[u] = depth;
      if (depth > maxDepth) maxDepth = depth;
      const kids = children[u];
      const members = [u];
      if (kids.length === 0) {
        subtreeWidth[u] = minSlot;
        subtreeMembers[u] = members;
        return minSlot;
      }
      let total = 0;
      for (let i = 0; i < kids.length; i++) {
        total += measure(kids[i], depth + 1);
        if (i > 0) total += siblingGap;
        members.push(...subtreeMembers[kids[i]]);
      }
      subtreeMembers[u] = members;
      subtreeWidth[u] = Math.max(minSlot, total);
      return subtreeWidth[u];
    }

    for (const r of roots) {
      measure(r, 0);
    }

    const positions = {};
    const componentBoxes = [];
    let cursorX = padX;

    function assign(u, leftX) {
      const w = subtreeWidth[u];
      const cx = leftX + w / 2;
      const cy = padY + depthOf[u] * levelGap;
      positions[u] = {
        id: u,
        x: cx,
        y: cy,
        depth: depthOf[u],
        isRoot: parent[u] === u
      };

      const kids = children[u];
      if (kids.length === 0) return;

      let kidsTotalW = 0;
      for (let i = 0; i < kids.length; i++) {
        kidsTotalW += subtreeWidth[kids[i]];
        if (i > 0) kidsTotalW += siblingGap;
      }

      let childLeft = cx - kidsTotalW / 2;
      for (const c of kids) {
        assign(c, childLeft);
        childLeft += subtreeWidth[c] + siblingGap;
      }
    }

    for (const r of roots) {
      const w = subtreeWidth[r];
      assign(r, cursorX);

      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      const members = subtreeMembers[r].slice().sort((a, b) => a - b);
      for (const m of members) {
        const p = positions[m];
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }

      componentBoxes.push({
        root: r,
        members,
        x: minX - nodeRadius - 24,
        y: minY - nodeRadius - 30,
        width: maxX - minX + (nodeRadius + 24) * 2,
        height: maxY - minY + (nodeRadius + 26) * 2
      });

      cursorX += w + treeGap;
    }

    const totalWidth = Math.max(460, cursorX - treeGap + padX);
    const totalHeight = Math.max(320, padY + maxDepth * levelGap + 96);

    return {
      positions,
      roots,
      children,
      componentBoxes,
      nodeRadius,
      maxDepth,
      bounds: { x: 0, y: 0, width: totalWidth, height: totalHeight }
    };
  }

  DSViz.layout = {
    layoutSegmentTree,
    layoutForest
  };
})(window.DSViz);
