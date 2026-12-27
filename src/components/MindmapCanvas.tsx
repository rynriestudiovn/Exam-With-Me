import { useId, useMemo, useRef, useState } from 'react';
import { Download, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import type { Mindmap, MindmapNode } from '../types';
import { clamp, sanitizeFilename, saveDataUrl } from '../lib/utils';
import { useAppStore } from '../store';
import { IconButton } from './ui';

const NODE_W = 210;
const NODE_H = 76;
const COL_GAP = 280;
const ROW_GAP = 98;
const PAD = 40;
const PAD_TOP = 78;

const PALETTE = ['#6d5dfc', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6', '#ef4444'];

interface Positioned {
  node: MindmapNode;
  x: number;
  y: number;
  depth: number;
  color: string;
  parentId: string | null;
}

function wrapText(text: string, maxChars: number, maxLines = 3): string[] {
  const clean = String(text || '').replace(/\s+/g, ' ').trim() || 'Ý mới';
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (word.length > maxChars) {
        let rest = word;
        while (rest.length > maxChars) {
          lines.push(rest.slice(0, maxChars));
          rest = rest.slice(maxChars);
        }
        current = rest;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  if (lines.length > maxLines) {
    const trimmed = lines.slice(0, maxLines);
    trimmed[maxLines - 1] = `${trimmed[maxLines - 1].slice(0, Math.max(1, maxChars - 1))}…`;
    return trimmed;
  }
  return lines;
}

function computeLayout(nodes: MindmapNode[]): {
  positioned: Positioned[];
  edges: Array<{ from: Positioned; to: Positioned }>;
  width: number;
  height: number;
} {
  if (!nodes.length) return { positioned: [], edges: [], width: 600, height: 400 };
  const root = nodes.find((node) => !node.parentId) || nodes[0];
  const ids = new Set(nodes.map((node) => node.id));
  const children = new Map<string, MindmapNode[]>();
  nodes.forEach((node) => {
    if (node.id === root.id) return;
    const parentId = node.parentId && ids.has(node.parentId) && node.parentId !== node.id ? node.parentId : root.id;
    const list = children.get(parentId) || [];
    list.push(node);
    children.set(parentId, list);
  });

  const positions = new Map<string, { x: number; y: number; depth: number }>();
  const visited = new Set<string>();
  let cursorY = PAD_TOP;
  let maxDepth = 0;

  const place = (node: MindmapNode, depth: number): number => {
    if (visited.has(node.id)) return cursorY;
    visited.add(node.id);
    maxDepth = Math.max(maxDepth, depth);
    const kids = (children.get(node.id) || []).filter((kid) => !visited.has(kid.id));
    let centerY: number;
    if (!kids.length) {
      centerY = cursorY + NODE_H / 2;
      cursorY += ROW_GAP;
    } else {
      const centers = kids.map((kid) => place(kid, depth + 1));
      centerY = (centers[0] + centers[centers.length - 1]) / 2;
    }
    positions.set(node.id, { x: PAD + depth * COL_GAP, y: centerY - NODE_H / 2, depth });
    return centerY;
  };

  place(root, 0);
  // Attach any orphan nodes (cycles or disconnected) to the root so nothing is lost.
  nodes.forEach((node) => {
    if (!positions.has(node.id)) {
      const centerY = cursorY + NODE_H / 2;
      cursorY += ROW_GAP;
      positions.set(node.id, { x: PAD + COL_GAP, y: centerY - NODE_H / 2, depth: 1 });
    }
  });

  const positioned: Positioned[] = nodes.map((node) => {
    const pos = positions.get(node.id) || { x: PAD, y: PAD_TOP, depth: 0 };
    const color = node.color || (pos.depth === 0 ? PALETTE[0] : PALETTE[(pos.depth + node.id.length) % PALETTE.length]);
    return { node, x: pos.x, y: pos.y, depth: pos.depth, color, parentId: node.parentId };
  });
  const byId = new Map(positioned.map((item) => [item.node.id, item]));
  const edges: Array<{ from: Positioned; to: Positioned }> = [];
  positioned.forEach((item) => {
    if (item.node.id === root.id) return;
    const parent = byId.get(item.parentId || '') || byId.get(root.id);
    if (parent && parent.node.id !== item.node.id) edges.push({ from: parent, to: item });
  });

  return {
    positioned,
    edges,
    width: Math.max(620, PAD * 2 + maxDepth * COL_GAP + NODE_W),
    height: Math.max(420, cursorY - ROW_GAP + NODE_H + PAD),
  };
}

export function MindmapCanvas({
  mindmap,
  selectedId,
  onSelect,
  onAddChild,
}: {
  mindmap: Mindmap;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAddChild?: (parentId: string) => void;
}) {
  const toast = useAppStore((state) => state.toast);
  const svgRef = useRef<SVGSVGElement>(null);
  const [zoom, setZoom] = useState(1);
  const uid = useId().replace(/:/g, '');
  const layout = useMemo(() => computeLayout(mindmap.nodes), [mindmap.nodes]);

  const exportPng = () => {
    const svg = svgRef.current;
    if (!svg) return;
    try {
      const clone = svg.cloneNode(true) as SVGSVGElement;
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', String(layout.width));
      clone.setAttribute('height', String(layout.height));
      clone.removeAttribute('style');
      const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      bg.setAttribute('x', '0');
      bg.setAttribute('y', '0');
      bg.setAttribute('width', String(layout.width));
      bg.setAttribute('height', String(layout.height));
      bg.setAttribute('fill', '#0b1024');
      clone.insertBefore(bg, clone.firstChild);
      const xml = new XMLSerializer().serializeToString(clone);
      const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = async () => {
        const scale = 2;
        const canvas = document.createElement('canvas');
        canvas.width = layout.width * scale;
        canvas.height = layout.height * scale;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          toast('Không xuất được ảnh mindmap.', 'error');
          return;
        }
        ctx.fillStyle = '#0b1024';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        const dataUrl = canvas.toDataURL('image/png');
        const res = await saveDataUrl(`${sanitizeFilename(mindmap.title)}-mindmap.png`, dataUrl);
        if (res.ok) toast('Đã tải mindmap dạng PNG.', 'success');
        else toast(`Không lưu được ảnh: ${res.error || 'lỗi không xác định'}`, 'error');
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        toast('Không xuất được ảnh mindmap.', 'error');
      };
      img.src = url;
    } catch (error) {
      toast(`Không xuất được ảnh: ${(error as Error).message}`, 'error');
    }
  };

  return (
    <div style={{ position: 'relative' }}>
      <div className="mindmap-toolbar">
        <IconButton label="Thu nhỏ" onClick={() => setZoom((z) => clamp(Math.round((z - 0.1) * 10) / 10, 0.5, 1.6))}>
          <ZoomOut />
        </IconButton>
        <IconButton label="Phóng to" onClick={() => setZoom((z) => clamp(Math.round((z + 0.1) * 10) / 10, 0.5, 1.6))}>
          <ZoomIn />
        </IconButton>
        <IconButton label="Về kích thước gốc" onClick={() => setZoom(1)}>
          <Maximize2 />
        </IconButton>
        <IconButton label="Tải mindmap dạng PNG" onClick={exportPng}>
          <Download />
        </IconButton>
      </div>
      <div className="mindmap-canvas-wrap">
        <svg
          ref={svgRef}
          className="mindmap-canvas"
          width={layout.width * zoom}
          height={layout.height * zoom}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          style={{ minWidth: '100%' }}
        >
          <defs>
            <linearGradient id={`mm-shine-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffffff" stopOpacity="0.22" />
              <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
            <filter id={`mm-shadow-${uid}`} x="-20%" y="-20%" width="140%" height="150%">
              <feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#000000" floodOpacity="0.28" />
            </filter>
          </defs>

          {layout.edges.map(({ from, to }) => {
            const x1 = from.x + NODE_W;
            const y1 = from.y + NODE_H / 2;
            const x2 = to.x;
            const y2 = to.y + NODE_H / 2;
            const midX = (x1 + x2) / 2;
            return (
              <path
                key={`${from.node.id}-${to.node.id}`}
                d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`}
                fill="none"
                stroke={from.color}
                strokeOpacity={0.55}
                strokeWidth={2.5}
                strokeLinecap="round"
              />
            );
          })}

          {layout.positioned.map(({ node, x, y, depth, color }) => {
            const selected = selectedId === node.id;
            const hasImage = Boolean(node.image);
            const maxChars = hasImage ? 16 : 24;
            const lines = wrapText(node.text, maxChars, 3);
            const textX = x + (hasImage ? 68 : 16);
            const startY = y + NODE_H / 2 - ((lines.length - 1) * 17) / 2 + 4.5;
            const clipId = `mm-clip-${uid}-${node.id}`;
            return (
              <g
                key={node.id}
                className={`mm-node ${selected ? 'selected' : ''}`}
                onClick={() => onSelect(node.id)}
                onDoubleClick={() => onAddChild?.(node.id)}
              >
                <title>{node.note ? `${node.text}\n${node.note}` : node.text}</title>
                <rect
                  x={x}
                  y={y}
                  width={NODE_W}
                  height={NODE_H}
                  rx={17}
                  fill={color}
                  stroke={selected ? '#ffffff' : 'rgba(255,255,255,0.22)'}
                  strokeWidth={selected ? 3 : 1.2}
                  filter={`url(#mm-shadow-${uid})`}
                />
                <rect
                  x={x + 1}
                  y={y + 1}
                  width={NODE_W - 2}
                  height={NODE_H * 0.55}
                  rx={16}
                  fill={`url(#mm-shine-${uid})`}
                  pointerEvents="none"
                />
                {hasImage && (
                  <>
                    <clipPath id={clipId}>
                      <rect x={x + 12} y={y + 16} width={44} height={44} rx={11} />
                    </clipPath>
                    <image
                      href={node.image}
                      x={x + 12}
                      y={y + 16}
                      width={44}
                      height={44}
                      preserveAspectRatio="xMidYMid slice"
                      clipPath={`url(#${clipId})`}
                    />
                  </>
                )}
                <text
                  x={textX}
                  y={startY}
                  fill="#ffffff"
                  fontSize={13}
                  fontWeight={depth === 0 ? 700 : 600}
                  style={{ fontFamily: 'Be Vietnam Pro, Segoe UI, sans-serif' }}
                >
                  {lines.map((line, index) => (
                    <tspan key={index} x={textX} dy={index === 0 ? 0 : 17}>
                      {line}
                    </tspan>
                  ))}
                </text>
                {node.note && <circle cx={x + NODE_W - 14} cy={y + 14} r={4} fill="#ffffff" opacity={0.85} />}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
