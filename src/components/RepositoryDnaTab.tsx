import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Code2,
  FileCode,
  Folder,
  FolderOpen,
  Layers,
  ShieldAlert,
  X,
} from 'lucide-react';
import { FileNode, HealthStatus, ScanResult } from '../types/audit';
import { formatBytes } from '../utils/format';

interface RepositoryDnaTabProps {
  scan: ScanResult;
}

type ViewMode = 'health' | 'language';

const HEALTH_FILL: Record<HealthStatus, { fill: string; stroke: string; badge: string }> = {
  healthy: {
    fill: 'rgba(16, 185, 129, 0.16)',
    stroke: '#10B981',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  warning: {
    fill: 'rgba(245, 158, 11, 0.2)',
    stroke: '#F59E0B',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  critical: {
    fill: 'rgba(244, 63, 94, 0.24)',
    stroke: '#F43F5E',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
};

const LANG_COLORS: Record<string, string> = {
  TypeScript: '#3178C6',
  JavaScript: '#EAB308',
  Python: '#3776AB',
  Go: '#00ADD8',
  Rust: '#DEA584',
  Java: '#B07219',
  'C++': '#F34B7D',
  CSS: '#8B5CF6',
  SCSS: '#EC4899',
  HTML: '#F97316',
  JSON: '#6366F1',
  YAML: '#EF4444',
  Markdown: '#06B6D4',
  Shell: '#10B981',
  Other: '#52525B',
};

function findNodeByPath(root: FileNode, path: string): FileNode | null {
  if (root.path === path) return root;
  for (const child of root.children || []) {
    const found = findNodeByPath(child, path);
    if (found) return found;
  }
  return null;
}

export const RepositoryDnaTab: React.FC<RepositoryDnaTabProps> = ({ scan }) => {
  const [viewMode, setViewMode] = useState<ViewMode>('health');
  const [zoomPath, setZoomPath] = useState<string>('');
  const [selectedNode, setSelectedNode] = useState<FileNode | null>(scan.files[0] || null);
  const [expandedDirs, setExpandedDirs] = useState<Record<string, boolean>>({ '': true, src: true });

  const currentRoot = useMemo(() => {
    if (!zoomPath) return scan.rootNode;
    return findNodeByPath(scan.rootNode, zoomPath) || scan.rootNode;
  }, [scan.rootNode, zoomPath]);

  const treemapLeaves = useMemo(() => {
    const width = 880;
    const height = 430;
    const hierarchy = d3
      .hierarchy<FileNode>(currentRoot, (d) => d.children)
      .sum((d) => (d.type === 'file' ? Math.max(d.size, 3200) : 0))
      .sort((a, b) => (b.value || 0) - (a.value || 0));

    const layout = d3.treemap<FileNode>().size([width, height]).paddingOuter(6).paddingTop(22).paddingInner(4);
    const root = layout(hierarchy);

    const groups = root.descendants().filter((d) => d.depth === 1 && d.data.type === 'dir');
    const leaves = root.leaves();
    return { width, height, groups, leaves };
  }, [currentRoot]);

  const toggleDir = (path: string) => {
    setExpandedDirs((prev) => ({ ...prev, [path]: !prev[path] }));
  };

  const renderTreeItem = (node: FileNode, depth: number) => {
    const isDir = node.type === 'dir';
    const isExpanded = !!expandedDirs[node.path];
    const isSelected = selectedNode?.path === node.path;
    const statusDot =
      node.healthStatus === 'critical'
        ? 'bg-rose-500'
        : node.healthStatus === 'warning'
          ? 'bg-amber-500'
          : 'bg-emerald-500';

    return (
      <div key={node.path || 'root'}>
        <button
          type="button"
          onClick={() => {
            if (isDir) toggleDir(node.path);
            setSelectedNode(node);
          }}
          style={{ paddingLeft: `${depth * 14 + 10}px` }}
          className={`w-full flex items-center justify-between gap-2 pr-3 py-1.5 rounded-lg text-left text-xs transition-colors ${
            isSelected
              ? 'bg-indigo-500/20 text-white border border-indigo-500/40'
              : 'hover:bg-zinc-900 text-zinc-300 border border-transparent'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {isDir ? (
              isExpanded ? (
                <FolderOpen className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              ) : (
                <Folder className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              )
            ) : (
              <FileCode className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            )}
            <span className="font-mono truncate">{node.name}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-[10px] text-zinc-500">{formatBytes(node.size)}</span>
            <span className={`w-2 h-2 rounded-full ${statusDot}`} />
          </div>
        </button>

        {isDir && isExpanded && node.children && (
          <div className="mt-0.5 space-y-0.5">
            {node.children
              .slice()
              .sort((a, b) => {
                if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
                return b.size - a.size;
              })
              .map((child) => renderTreeItem(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const breadcrumbs = zoomPath ? zoomPath.split('/') : [];

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
            Visual Architecture Map
          </span>
          <h2 className="text-lg font-bold text-zinc-100">
            Repository DNA & Byte-Size Explorer
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex p-1 rounded-xl bg-[#09090B] border border-[#27272A]">
            <button
              type="button"
              onClick={() => setViewMode('health')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                viewMode === 'health'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Health Heatmap View</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('language')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                viewMode === 'language'
                  ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                  : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Language & Stack Breakdown</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Grid: Treemap + Side Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Treemap + Language Bar */}
        <div className="lg:col-span-8 space-y-5">
          <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-4 sm:p-5 space-y-3">
            {/* Breadcrumb & Legend */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 text-xs font-mono">
                <button
                  type="button"
                  onClick={() => setZoomPath('')}
                  className={`px-2 py-0.5 rounded hover:bg-zinc-800 ${
                    !zoomPath ? 'text-cyan-400 font-semibold' : 'text-zinc-400'
                  }`}
                >
                  {scan.repoName}
                </button>
                {breadcrumbs.map((seg, i) => {
                  const targetPath = breadcrumbs.slice(0, i + 1).join('/');
                  return (
                    <React.Fragment key={targetPath}>
                      <ChevronRight className="w-3.5 h-3.5 text-zinc-600" />
                      <button
                        type="button"
                        onClick={() => setZoomPath(targetPath)}
                        className="px-2 py-0.5 rounded hover:bg-zinc-800 text-cyan-400"
                      >
                        {seg}
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>

              {viewMode === 'health' ? (
                <div className="flex items-center gap-3 text-[11px] font-mono text-zinc-400">
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/60 border border-emerald-400" />
                    Healthy
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/60 border border-amber-400" />
                    Debt / Large
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-rose-500/60 border border-rose-400" />
                    Junk / Secret
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-400">
                  <span>Primary:</span>
                  <span className="text-cyan-300 font-semibold">{scan.stack.primaryLanguage}</span>
                </div>
              )}
            </div>

            {/* Interactive D3 Treemap SVG */}
            <div className="rounded-xl bg-[#09090B] border border-[#27272A] overflow-hidden">
              <svg
                viewBox={`0 0 ${treemapLeaves.width} ${treemapLeaves.height}`}
                className="w-full h-auto block select-none"
              >
                {/* Directory Group Frames */}
                {treemapLeaves.groups.map((grp) => {
                  const w = Math.max(0, grp.x1 - grp.x0);
                  const h = Math.max(0, grp.y1 - grp.y0);
                  const hStyle = HEALTH_FILL[grp.data.healthStatus];
                  return (
                    <g
                      key={grp.data.path}
                      className="cursor-pointer"
                      onClick={() => {
                        setZoomPath(grp.data.path);
                        setSelectedNode(grp.data);
                      }}
                    >
                      <rect
                        x={grp.x0}
                        y={grp.y0}
                        width={w}
                        height={h}
                        rx={6}
                        fill="rgba(24,24,27,0.7)"
                        stroke={viewMode === 'health' ? hStyle.stroke : '#3F3F46'}
                        strokeOpacity={0.5}
                        strokeWidth={1}
                      />
                      {w > 55 && (
                        <text
                          x={grp.x0 + 8}
                          y={grp.y0 + 15}
                          fill="#A1A1AA"
                          fontSize={10}
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight={600}
                        >
                          {grp.data.name}/ ({formatBytes(grp.data.size)})
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* File Leaf Nodes */}
                {treemapLeaves.leaves.map((leaf) => {
                  const w = Math.max(0, leaf.x1 - leaf.x0);
                  const h = Math.max(0, leaf.y1 - leaf.y0);
                  const node = leaf.data;
                  const isSelected = selectedNode?.path === node.path;
                  const hStyle = HEALTH_FILL[node.healthStatus];
                  const langHex = LANG_COLORS[node.language] || LANG_COLORS.Other;
                  const fill =
                    viewMode === 'health' ? hStyle.fill : `${langHex}33`;
                  const stroke = isSelected
                    ? '#FFFFFF'
                    : viewMode === 'health'
                      ? hStyle.stroke
                      : langHex;

                  return (
                    <g
                      key={node.path}
                      className="cursor-pointer transition-opacity hover:opacity-90"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedNode(node);
                      }}
                    >
                      <rect
                        x={leaf.x0}
                        y={leaf.y0}
                        width={w}
                        height={h}
                        rx={4}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isSelected ? 2 : 1}
                      />
                      {w > 64 && h > 26 && (
                        <text
                          x={leaf.x0 + 6}
                          y={leaf.y0 + 15}
                          fill="#F4F4F5"
                          fontSize={10}
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {node.name.length > Math.floor(w / 7)
                            ? `${node.name.slice(0, Math.max(4, Math.floor(w / 7) - 2))}..`
                            : node.name}
                        </text>
                      )}
                      {w > 70 && h > 40 && (
                        <text
                          x={leaf.x0 + 6}
                          y={leaf.y0 + 29}
                          fill="#A1A1AA"
                          fontSize={9}
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {formatBytes(node.size)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Language & Stack Breakdown Bar */}
            <div className="pt-2 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-200">Language & Stack Distribution</span>
                <span className="font-mono text-zinc-400">
                  {scan.stack.packageManager ? `Package Manager: ${scan.stack.packageManager}` : 'Detected Stack'}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-zinc-900 overflow-hidden flex">
                {scan.stack.languages.map((lang) => (
                  <div
                    key={lang.name}
                    style={{ width: `${lang.percentage}%`, backgroundColor: lang.color }}
                    title={`${lang.name}: ${lang.percentage}%`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-3 text-[11px] font-mono text-zinc-300">
                {scan.stack.languages.map((lang) => (
                  <span key={lang.name} className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: lang.color }}
                    />
                    <span>{lang.name}</span>
                    <span className="text-zinc-500">{lang.percentage}%</span>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Interactive File Tree List */}
          <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-100">File Tree Navigator</h3>
              <span className="text-[11px] font-mono text-zinc-400">
                Click any file or folder to inspect diagnostics
              </span>
            </div>
            <div className="max-h-72 overflow-y-auto pr-1 space-y-0.5">
              {renderTreeItem(scan.rootNode, 0)}
            </div>
          </div>
        </div>

        {/* Right: Side Inspector Drawer */}
        <div className="lg:col-span-4">
          <div className="sticky top-28 bg-[#111114] border border-[#27272A] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#27272A] pb-3">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  Node Inspector
                </span>
                <h3 className="text-sm font-bold text-zinc-100">Diagnostics & Telemetry</h3>
              </div>
              {selectedNode && (
                <button
                  type="button"
                  onClick={() => setSelectedNode(null)}
                  className="p-1 rounded hover:bg-zinc-800 text-zinc-400"
                  aria-label="Clear selection"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {selectedNode ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-[#09090B] border border-[#27272A] space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-xs text-cyan-300 break-all font-semibold">
                      {selectedNode.path || '/'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border font-mono text-[10px] uppercase shrink-0 ${
                        HEALTH_FILL[selectedNode.healthStatus].badge
                      }`}
                    >
                      {selectedNode.healthStatus}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#27272A]/80 text-xs">
                    <div>
                      <span className="text-zinc-500 block text-[10px] uppercase font-mono">
                        Byte Size
                      </span>
                      <span className="font-mono text-zinc-200">{formatBytes(selectedNode.size)}</span>
                    </div>
                    <div>
                      <span className="text-zinc-500 block text-[10px] uppercase font-mono">
                        Detected Role
                      </span>
                      <span className="text-zinc-200">{selectedNode.role}</span>
                    </div>
                    <div>
                      <span className="text-zinc-500 block text-[10px] uppercase font-mono">
                        Language
                      </span>
                      <span className="text-zinc-200">{selectedNode.language}</span>
                    </div>
                    {selectedNode.lineCount !== undefined && (
                      <div>
                        <span className="text-zinc-500 block text-[10px] uppercase font-mono">
                          Line Count
                        </span>
                        <span className="font-mono text-zinc-200">
                          {selectedNode.lineCount.toLocaleString()} lines
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-semibold text-zinc-300">Health Diagnostics</span>
                  {selectedNode.diagnostics.length === 0 ? (
                    <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20 flex items-center gap-2.5 text-xs text-emerald-300">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>No hygiene, bloat, or secret-path issues detected on this node.</span>
                    </div>
                  ) : (
                    selectedNode.diagnostics.map((diag, i) => (
                      <div
                        key={i}
                        className={`p-3 rounded-xl border flex items-start gap-2.5 text-xs ${
                          selectedNode.healthStatus === 'critical'
                            ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                            : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                        }`}
                      >
                        {selectedNode.healthStatus === 'critical' ? (
                          <AlertOctagon className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        )}
                        <span>{diag}</span>
                      </div>
                    ))
                  )}
                </div>

                {selectedNode.role === 'Sensitive Credential' && (
                  <div className="p-3 rounded-xl bg-zinc-900 border border-[#27272A] flex items-start gap-2 text-[11px] text-zinc-400">
                    <ShieldAlert className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      Content preview disabled for security. RepoPulse inspects path metadata only.
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-12 text-center text-xs text-zinc-500">
                Click any rectangle in the Treemap or item in the File Tree to inspect its telemetry.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
