"use client";

import React from "react";

interface FlowNode {
  id: string;
  label: string;
}

function parseMermaidNodes(mermaid?: string): FlowNode[] {
  if (!mermaid) return [];
  const out: FlowNode[] = [];
  const seen = new Set<string>();
  const re = /([A-Za-z0-9_]+)\s*[\[\(\{]+([^\]\)\}]+)[\]\)\}]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(mermaid)) !== null) {
    const id = m[1];
    const label = m[2].trim();
    if (!seen.has(id) && label) {
      seen.add(id);
      out.push({ id, label });
    }
  }
  return out;
}

export function FlowchartSvg({
  title,
  caption,
  nodes,
  mermaid,
  accent = "#2563eb",
}: {
  title: string;
  caption?: string;
  nodes?: Array<string | { id?: string; label: string }>;
  mermaid?: string;
  accent?: string;
}) {
  const normalized: FlowNode[] =
    nodes && nodes.length > 0
      ? nodes.map((n, idx) =>
          typeof n === "string"
            ? { id: `N${idx}`, label: n }
            : { id: n.id || `N${idx}`, label: n.label }
        )
      : parseMermaidNodes(mermaid);

  const items = normalized.slice(0, 6);
  if (items.length === 0) return null;

  const cols = Math.min(3, items.length);
  const rows = Math.ceil(items.length / cols);
  const cardW = 172;
  const cardH = 54;
  const gapX = 36;
  const gapY = 34;
  const padX = 18;
  const padY = 18;
  const svgW = padX * 2 + cols * cardW + (cols - 1) * gapX;
  const svgH = padY * 2 + rows * cardH + (rows - 1) * gapY;

  return (
    <div className="rounded-2xl border-2 border-indigo-400/50 bg-white/85 p-4 shadow-sm">
      <div className="mb-1 font-hand-heading text-2xl font-bold text-indigo-950">
        {title}
      </div>
      {caption && <p className="mb-2 text-xs text-slate-600">{caption}</p>}
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="h-auto w-full max-w-2xl"
          role="img"
          aria-label={title}
        >
          <defs>
            <marker
              id="study-arrow"
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L0,6 L7,3 z" fill={accent} />
            </marker>
          </defs>

          {items.map((node, idx) => {
            const r = Math.floor(idx / cols);
            const c = idx % cols;
            const x = padX + c * (cardW + gapX);
            const y = padY + r * (cardH + gapY);

            const hasNextInRow = idx < items.length - 1 && (idx + 1) % cols !== 0;
            const hasNextRow = idx < items.length - 1 && (idx + 1) % cols === 0;
            const nextX = padX;
            const nextY = padY + (r + 1) * (cardH + gapY);

            const label = node.label.length > 26 ? `${node.label.slice(0, 24)}…` : node.label;

            return (
              <g key={node.id || idx}>
                {hasNextInRow && (
                  <line
                    x1={x + cardW + 2}
                    y1={y + cardH / 2}
                    x2={x + cardW + gapX - 5}
                    y2={y + cardH / 2}
                    stroke={accent}
                    strokeWidth="2"
                    markerEnd="url(#study-arrow)"
                  />
                )}
                {hasNextRow && (
                  <path
                    d={`M ${x + cardW / 2} ${y + cardH + 2} C ${x + cardW / 2} ${y + cardH + 18}, ${nextX + cardW / 2} ${nextY - 18}, ${nextX + cardW / 2} ${nextY - 5}`}
                    fill="none"
                    stroke={accent}
                    strokeWidth="2"
                    strokeDasharray="4 3"
                    markerEnd="url(#study-arrow)"
                  />
                )}
                <rect
                  x={x}
                  y={y}
                  width={cardW}
                  height={cardH}
                  rx="10"
                  fill="#eff6ff"
                  stroke={accent}
                  strokeWidth="1.8"
                />
                <text
                  x={x + cardW / 2}
                  y={y + cardH / 2 + 4}
                  textAnchor="middle"
                  fill="#0f172a"
                  fontSize="12"
                  fontWeight="600"
                >
                  {label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function MindMapSvg({
  center,
  branches,
}: {
  center: string;
  branches: Array<{ branch: string; leaves: string[] }>;
}) {
  const items = (branches || []).slice(0, 4);
  if (!items.length) return null;

  const svgW = 580;
  const svgH = 220;
  const cx = svgW / 2;
  const cy = svgH / 2;
  const positions = [
    { x: 96, y: 48 },
    { x: 484, y: 48 },
    { x: 96, y: 172 },
    { x: 484, y: 172 },
  ];

  return (
    <div className="rounded-2xl border-2 border-amber-400/60 bg-amber-50/70 p-4 shadow-sm">
      <div className="mb-2 font-hand-heading text-2xl font-bold text-amber-950">
        Mind Map: {center}
      </div>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="h-auto w-full max-w-2xl" role="img" aria-label={`Mind map for ${center}`}>
          {items.map((br, idx) => {
            const pos = positions[idx];
            return (
              <g key={idx}>
                <path
                  d={`M ${cx} ${cy} Q ${(cx + pos.x) / 2} ${cy}, ${pos.x} ${pos.y}`}
                  fill="none"
                  stroke="#d97706"
                  strokeWidth="2"
                />
                <rect
                  x={pos.x - 84}
                  y={pos.y - 26}
                  width="168"
                  height="52"
                  rx="10"
                  fill="#ffffff"
                  stroke="#f59e0b"
                  strokeWidth="1.6"
                />
                <text x={pos.x} y={pos.y - 5} textAnchor="middle" fill="#78350f" fontSize="11.5" fontWeight="700">
                  {br.branch.slice(0, 22)}
                </text>
                <text x={pos.x} y={pos.y + 13} textAnchor="middle" fill="#475569" fontSize="9.5">
                  {(br.leaves || []).slice(0, 2).join(" · ").slice(0, 28)}
                </text>
              </g>
            );
          })}
          <rect x={cx - 72} y={cy - 22} width="144" height="44" rx="22" fill="#d97706" stroke="#78350f" strokeWidth="1.8" />
          <text x={cx} y={cy + 4} textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="700">
            {center.slice(0, 20)}
          </text>
        </svg>
      </div>
    </div>
  );
}
