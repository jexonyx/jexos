import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';

export type ArchitectureNodeKind = 'phase' | 'gate' | 'agent';

export interface ArchitectureNode {
  id: string;
  label: string;
  kind: ArchitectureNodeKind;
  detail: string;
  meta?: string[];
  code?: string;
  children?: ArchitectureNode[];
}

export interface ArchitectureTreeProps {
  nodes: ArchitectureNode[];
  title?: string;
  defaultSelectedId?: string;
  onSelectNode?: (node: ArchitectureNode) => void;
  className?: string;
}

interface FlatTreeItem {
  node: ArchitectureNode;
  depth: number;
  parentId: string | null;
  pathIds: string[];
  hasChildren: boolean;
}

function collectExpandableIds(nodes: ArchitectureNode[], acc: Set<string>): void {
  for (const node of nodes) {
    if (node.children && node.children.length > 0) {
      acc.add(node.id);
      collectExpandableIds(node.children, acc);
    }
  }
}

function collectGateNodes(
  nodes: ArchitectureNode[],
  parentPath: string[] = [],
  acc: FlatTreeItem[] = []
): FlatTreeItem[] {
  for (const node of nodes) {
    const pathIds = [...parentPath, node.id];
    if (node.kind === 'gate') {
      acc.push({
        node,
        depth: 0,
        parentId: null,
        pathIds,
        hasChildren: false,
      });
    }
    if (node.children && node.children.length > 0) {
      collectGateNodes(node.children, pathIds, acc);
    }
  }
  return acc;
}

function flattenVisibleTree(
  nodes: ArchitectureNode[],
  expandedIds: Set<string>,
  depth = 0,
  parentId: string | null = null,
  parentPath: string[] = [],
  acc: FlatTreeItem[] = []
): FlatTreeItem[] {
  for (const node of nodes) {
    const hasChildren = Boolean(node.children && node.children.length > 0);
    const pathIds = [...parentPath, node.id];
    acc.push({
      node,
      depth,
      parentId,
      pathIds,
      hasChildren,
    });
    if (hasChildren && expandedIds.has(node.id) && node.children) {
      flattenVisibleTree(node.children, expandedIds, depth + 1, node.id, pathIds, acc);
    }
  }
  return acc;
}

function findNodeById(nodes: ArchitectureNode[], id: string): ArchitectureNode | undefined {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.children) {
      const found = findNodeById(node.children, id);
      if (found) return found;
    }
  }
  return undefined;
}

function findPathById(
  nodes: ArchitectureNode[],
  id: string,
  trail: string[] = []
): string[] | null {
  for (const node of nodes) {
    const next = [...trail, node.id];
    if (node.id === id) return next;
    if (node.children) {
      const found = findPathById(node.children, id, next);
      if (found) return found;
    }
  }
  return null;
}

export function ArchitectureTree({
  nodes,
  title = 'TOPOLOGY // DETERMINISTIC PIPELINE',
  defaultSelectedId,
  onSelectNode,
  className,
}: ArchitectureTreeProps) {
  const [gatesOnly, setGatesOnly] = useState(false);

  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    collectExpandableIds(nodes, initial);
    return initial;
  });

  const initialSelectedId = useMemo(() => {
    if (defaultSelectedId && findNodeById(nodes, defaultSelectedId)) {
      return defaultSelectedId;
    }
    return nodes[0]?.id ?? '';
  }, [defaultSelectedId, nodes]);

  const [selectedId, setSelectedId] = useState<string>(initialSelectedId);
  const [focusedId, setFocusedId] = useState<string>(initialSelectedId);

  const buttonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const setButtonRef = useCallback((id: string, el: HTMLButtonElement | null) => {
    if (el) {
      buttonRefs.current.set(id, el);
    } else {
      buttonRefs.current.delete(id);
    }
  }, []);

  const visibleItems = useMemo<FlatTreeItem[]>(() => {
    if (gatesOnly) {
      return collectGateNodes(nodes);
    }
    return flattenVisibleTree(nodes, expandedIds);
  }, [nodes, gatesOnly, expandedIds]);

  const visibleIndexById = useMemo(() => {
    const map = new Map<string, number>();
    visibleItems.forEach((item, idx) => {
      map.set(item.node.id, idx);
    });
    return map;
  }, [visibleItems]);

  // Keep selection valid if current node is filtered out (e.g. GATES ONLY toggled or nodes changed)
  useEffect(() => {
    if (visibleItems.length === 0) return;
    if (!visibleIndexById.has(selectedId)) {
      const fallback = visibleItems[0].node;
      setSelectedId(fallback.id);
      setFocusedId(fallback.id);
      onSelectNode?.(fallback);
    }
  }, [visibleItems, visibleIndexById, selectedId, onSelectNode]);

  useEffect(() => {
    if (visibleItems.length === 0) return;
    if (!visibleIndexById.has(focusedId)) {
      setFocusedId(visibleIndexById.has(selectedId) ? selectedId : visibleItems[0].node.id);
    }
  }, [visibleItems, visibleIndexById, focusedId, selectedId]);

  const selectedNode = useMemo(() => {
    const visibleHit = visibleItems.find((item) => item.node.id === selectedId);
    if (visibleHit) return visibleHit.node;
    if (visibleItems.length > 0) return visibleItems[0].node;
    return undefined;
  }, [visibleItems, selectedId]);

  const selectedPath = useMemo(() => {
    if (!selectedNode) return [];
    return findPathById(nodes, selectedNode.id) ?? [selectedNode.id];
  }, [nodes, selectedNode]);

  const focusNodeById = useCallback((id: string) => {
    setFocusedId(id);
    buttonRefs.current.get(id)?.focus();
  }, []);

  const selectNode = useCallback(
    (node: ArchitectureNode) => {
      setSelectedId(node.id);
      setFocusedId(node.id);
      onSelectNode?.(node);
    },
    [onSelectNode]
  );

  const toggleExpand = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleNodeKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, node: ArchitectureNode) => {
      const currentIdx = visibleIndexById.get(node.id);
      if (currentIdx === undefined) return;
      const item = visibleItems[currentIdx];

      switch (event.key) {
        case 'ArrowDown': {
          event.preventDefault();
          const next = visibleItems[currentIdx + 1];
          if (next) focusNodeById(next.node.id);
          break;
        }
        case 'ArrowUp': {
          event.preventDefault();
          const prev = visibleItems[currentIdx - 1];
          if (prev) focusNodeById(prev.node.id);
          break;
        }
        case 'ArrowRight': {
          event.preventDefault();
          if (!gatesOnly && item.hasChildren) {
            if (!expandedIds.has(node.id)) {
              toggleExpand(node.id);
            } else if (node.children && node.children.length > 0) {
              focusNodeById(node.children[0].id);
            }
          }
          break;
        }
        case 'ArrowLeft': {
          event.preventDefault();
          if (!gatesOnly && item.hasChildren && expandedIds.has(node.id)) {
            toggleExpand(node.id);
          } else if (item.parentId) {
            focusNodeById(item.parentId);
          }
          break;
        }
        case 'Home': {
          event.preventDefault();
          if (visibleItems.length > 0) focusNodeById(visibleItems[0].node.id);
          break;
        }
        case 'End': {
          event.preventDefault();
          if (visibleItems.length > 0) {
            focusNodeById(visibleItems[visibleItems.length - 1].node.id);
          }
          break;
        }
        case 'Enter':
        case ' ': {
          event.preventDefault();
          selectNode(node);
          break;
        }
        default:
          break;
      }
    },
    [
      visibleIndexById,
      visibleItems,
      focusNodeById,
      gatesOnly,
      expandedIds,
      toggleExpand,
      selectNode,
    ]
  );

  const renderTreeBranch = (branchNodes: ArchitectureNode[], depth: number) => (
    <ul
      className={depth === 0 ? 'ms-tree-list' : 'ms-tree-children'}
      role={depth === 0 ? undefined : 'group'}
    >
      {branchNodes.map((node) => {
        const hasChildren = Boolean(node.children && node.children.length > 0);
        const isExpanded = hasChildren && expandedIds.has(node.id);
        const isSelected = selectedNode?.id === node.id;
        const isFocusable = focusedId === node.id;

        return (
          <li
            key={node.id}
            role="treeitem"
            aria-selected={isSelected}
            aria-expanded={hasChildren ? isExpanded : undefined}
            aria-level={depth + 1}
            data-node-id={node.id}
            data-node-kind={node.kind}
            className="ms-tree-item"
          >
            <div className="ms-tree-row">
              {hasChildren && (
                <button
                  type="button"
                  tabIndex={-1}
                  className="ms-tree-disclosure"
                  aria-expanded={isExpanded}
                  aria-label={isExpanded ? `Collapse ${node.label}` : `Expand ${node.label}`}
                  onClick={() => toggleExpand(node.id)}
                >
                  {isExpanded ? '▾' : '▸'}
                </button>
              )}
              <button
                type="button"
                ref={(el) => setButtonRef(node.id, el)}
                tabIndex={isFocusable ? 0 : -1}
                className="ms-tree-node-btn"
                data-node-id={node.id}
                data-kind={node.kind}
                data-selected={isSelected}
                onClick={() => selectNode(node)}
                onKeyDown={(e) => handleNodeKeyDown(e, node)}
              >
                <span className="ms-tree-node-label">{node.label}</span>
                <span className="ms-tree-node-id">{node.id}</span>
              </button>
            </div>
            {hasChildren &&
              isExpanded &&
              node.children &&
              renderTreeBranch(node.children, depth + 1)}
          </li>
        );
      })}
    </ul>
  );

  const rootClassName = className ? `ms-arch-tree ${className}` : 'ms-arch-tree';

  return (
    <section className={rootClassName} aria-label={title}>
      <div className="ms-slab-header ms-arch-tree-header">
        <span>{title}</span>
        <div className="ms-arch-tree-controls">
          <button
            type="button"
            className="ms-btn"
            data-tone="signal"
            data-active={gatesOnly}
            aria-pressed={gatesOnly}
            onClick={() => setGatesOnly((prev) => !prev)}
          >
            {gatesOnly ? 'GATES ONLY [ON]' : 'GATES ONLY'}
          </button>
        </div>
      </div>

      <div className="ms-arch-tree-body">
        <div className="ms-arch-tree-rail" role="tree" aria-label={title}>
          {visibleItems.length === 0 ? (
            <div className="ms-tree-empty">
              {gatesOnly ? '[NO GATE NODES IN TOPOLOGY]' : '[EMPTY TOPOLOGY]'}
            </div>
          ) : gatesOnly ? (
            <ul className="ms-tree-list">
              {visibleItems.map(({ node }) => {
                const isSelected = selectedNode?.id === node.id;
                const isFocusable = focusedId === node.id;
                return (
                  <li
                    key={node.id}
                    role="treeitem"
                    aria-selected={isSelected}
                    aria-level={1}
                    data-node-id={node.id}
                    data-node-kind={node.kind}
                    className="ms-tree-item"
                  >
                    <div className="ms-tree-row">
                      <button
                        type="button"
                        ref={(el) => setButtonRef(node.id, el)}
                        tabIndex={isFocusable ? 0 : -1}
                        className="ms-tree-node-btn"
                        data-node-id={node.id}
                        data-kind={node.kind}
                        data-selected={isSelected}
                        onClick={() => selectNode(node)}
                        onKeyDown={(e) => handleNodeKeyDown(e, node)}
                      >
                        <span className="ms-tree-node-label">{node.label}</span>
                        <span className="ms-tree-node-id">{node.id}</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            renderTreeBranch(nodes, 0)
          )}
        </div>

        <div className="ms-arch-tree-inspector" aria-live="polite">
          {selectedNode ? (
            <>
              <div className="ms-tree-inspector-top">
                <span
                  className="ms-badge"
                  data-tone={selectedNode.kind === 'gate' ? 'signal' : 'organic'}
                >
                  {selectedNode.kind} // {selectedNode.id}
                </span>
                <span className="ms-tree-inspector-path">PATH: {selectedPath.join(' / ')}</span>
              </div>

              <h3 className="ms-tree-inspector-title">{selectedNode.label}</h3>
              <p className="ms-tree-inspector-detail">{selectedNode.detail}</p>

              {selectedNode.meta && selectedNode.meta.length > 0 && (
                <ul className="ms-tree-meta-list" aria-label="Node metadata">
                  {selectedNode.meta.map((chip) => (
                    <li key={chip} className="ms-tree-meta-chip">
                      {chip}
                    </li>
                  ))}
                </ul>
              )}

              {selectedNode.code && (
                <pre className="ms-tree-inspector-code">
                  <code>{selectedNode.code}</code>
                </pre>
              )}
            </>
          ) : (
            <div className="ms-tree-empty">[SELECT A TOPOLOGY NODE TO INSPECT]</div>
          )}
        </div>
      </div>
    </section>
  );
}

export default ArchitectureTree;
