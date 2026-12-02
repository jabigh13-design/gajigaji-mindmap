import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { MindMapEngine, type MapNode } from "./engine";

export type MindMapHandle = {
  fitAll: () => void;
  focusNode: (id: number) => void;
  zoomBy: (f: number) => void;
  exportPNG: (title: string, subtitle: string) => string;
};

type Props = {
  topic: string;
  nodes: MapNode[];
  selectedId?: number | null;
  activeBranch?: number | null;
  onSelect?: (id: number | null) => void;
  onInteract?: () => void;
  interactive?: boolean;
  autoFit?: boolean;
  className?: string;
  label?: string;
  ref?: Ref<MindMapHandle>;
};

export default function MindMap({ topic, nodes, selectedId = null, activeBranch = null, onSelect, onInteract, interactive = true, autoFit = false, className, label, ref }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const engine = useRef<MindMapEngine | null>(null);
  const handlers = useRef({ onSelect, onInteract });
  handlers.current = { onSelect, onInteract };

  useEffect(() => {
    const e = new MindMapEngine(box.current!, {
      interactive,
      onSelect: id => handlers.current.onSelect?.(id),
      onInteract: () => handlers.current.onInteract?.(),
    });
    engine.current = e;
    if (import.meta.env.DEV) (box.current as HTMLDivElement & { __map?: MindMapEngine }).__map = e;
    return () => { e.dispose(); engine.current = null; };
  }, [interactive]);

  useEffect(() => { engine.current?.setData(topic, nodes); }, [topic, nodes]);
  useEffect(() => { engine.current?.setSelected(selectedId); }, [selectedId]);
  useEffect(() => { engine.current?.setActiveBranch(activeBranch); }, [activeBranch]);
  useEffect(() => { if (engine.current) engine.current.autoFit = autoFit; }, [autoFit]);

  useImperativeHandle(ref, () => ({
    fitAll: () => engine.current?.fitAll(true),
    focusNode: id => engine.current?.focusNode(id),
    zoomBy: f => engine.current?.zoomBy(f),
    exportPNG: (t, s) => engine.current?.exportPNG(t, s) ?? "",
  }), []);

  return <div ref={box} className={className} role="img" aria-label={label ?? `${topic} 마인드맵`} />;
}
