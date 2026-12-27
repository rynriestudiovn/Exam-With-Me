import { useEffect, useRef, useState } from 'react';
import {
  Circle,
  Eraser,
  Minus,
  Pencil,
  Redo2,
  Save,
  Trash2,
  Undo2,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { Button, Modal } from './ui';

type Tool = 'pen' | 'eraser' | 'line' | 'compass';

const W = 1040;
const H = 660;
const COLORS = ['#0f172a', '#dc2626', '#2563eb', '#16a34a', '#9333ea', '#ea580c', '#0891b2', '#db2777'];

export function DrawingPad({
  open,
  onClose,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (dataUrl: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(3);
  const [history, setHistory] = useState<ImageData[]>([]);
  const [future, setFuture] = useState<ImageData[]>([]);
  const [cursor, setCursor] = useState<{ x: number; y: number; over: boolean }>({ x: 0, y: 0, over: false });
  const drawingRef = useRef(false);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const baseSnapshotRef = useRef<ImageData | null>(null);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const resetCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
    setHistory([]);
    setFuture([]);
  };

  useEffect(() => {
    if (open) {
      resetCanvas();
      setTool('pen');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const getPos = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * W,
      y: ((event.clientY - rect.top) / rect.height) * H,
    };
  };

  const pushHistory = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const snapshot = ctx.getImageData(0, 0, W, H);
    setHistory((prev) => [...prev.slice(-19), snapshot]);
    setFuture([]);
  };

  const configureStroke = (ctx: CanvasRenderingContext2D, activeTool: Tool) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = activeTool === 'eraser' ? size * 5 : size;
    ctx.strokeStyle = activeTool === 'eraser' ? 'rgba(0,0,0,1)' : color;
    ctx.fillStyle = activeTool === 'eraser' ? 'rgba(0,0,0,1)' : color;
    ctx.globalCompositeOperation = activeTool === 'eraser' ? 'destination-out' : 'source-over';
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pushHistory();
    const pos = getPos(event);
    drawingRef.current = true;
    startRef.current = pos;
    lastPointRef.current = pos;
    baseSnapshotRef.current = ctx.getImageData(0, 0, W, H);
    configureStroke(ctx, tool);

    if (tool === 'pen' || tool === 'eraser') {
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      // Chấm 1 điểm ngay tâm con trỏ khi bấm.
      ctx.lineTo(pos.x + 0.01, pos.y + 0.01);
      ctx.stroke();
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    setCursor({ x: event.clientX - rect.left, y: event.clientY - rect.top, over: true });
    if (!drawingRef.current || !startRef.current) return;
    const pos = getPos(event);
    configureStroke(ctx, tool);

    if (tool === 'pen' || tool === 'eraser') {
      const last = lastPointRef.current || startRef.current;
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      lastPointRef.current = pos;
      return;
    }

    // Thước thẳng / compa: vẽ lại từ ảnh chụp trước khi kéo để xem trước chính xác.
    if (baseSnapshotRef.current) ctx.putImageData(baseSnapshotRef.current, 0, 0);
    configureStroke(ctx, 'pen');
    ctx.lineWidth = size;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    if (tool === 'line') {
      ctx.beginPath();
      ctx.moveTo(startRef.current.x, startRef.current.y);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    } else if (tool === 'compass') {
      const radius = Math.hypot(pos.x - startRef.current.x, pos.y - startRef.current.y);
      ctx.beginPath();
      ctx.arc(startRef.current.x, startRef.current.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(startRef.current.x, startRef.current.y, Math.max(2, size * 0.9), 0, Math.PI * 2);
      ctx.fill();
      // Bán kính nét đứt để đo.
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(startRef.current.x, startRef.current.y);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      ctx.restore();
    }
  };

  const onPointerUp = () => {
    drawingRef.current = false;
    startRef.current = null;
    lastPointRef.current = null;
    baseSnapshotRef.current = null;
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) ctx.globalCompositeOperation = 'source-over';
  };

  const undo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || history.length === 0) return;
    const prev = history[history.length - 1];
    const current = ctx.getImageData(0, 0, W, H);
    setFuture((items) => [...items.slice(-19), current]);
    ctx.putImageData(prev, 0, 0);
    setHistory((items) => items.slice(0, -1));
  };

  const redo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || future.length === 0) return;
    const next = future[future.length - 1];
    const current = ctx.getImageData(0, 0, W, H);
    setHistory((items) => [...items.slice(-19), current]);
    ctx.putImageData(next, 0, 0);
    setFuture((items) => items.slice(0, -1));
  };

  const save = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Ghép lên nền trắng để ảnh xuất ra có nền giấy.
    const out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    const octx = out.getContext('2d');
    if (!octx) return;
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, W, H);
    octx.drawImage(canvas, 0, 0);
    onSave(out.toDataURL('image/png'));
    onClose();
  };

  const tools: Array<{ id: Tool; label: string; icon: React.ReactNode }> = [
    { id: 'pen', label: 'Bút vẽ', icon: <Pencil size={15} /> },
    { id: 'eraser', label: 'Tẩy (xóa thật)', icon: <Eraser size={15} /> },
    { id: 'line', label: 'Thước thẳng', icon: <Minus size={15} /> },
    { id: 'compass', label: 'Compa (vẽ đường tròn)', icon: <Circle size={15} /> },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Bảng vẽ hình"
      subtitle="Bút, tẩy thật, thước thẳng, compa. Đầu bút luôn nằm ngay tâm con trỏ."
      size="xl"
      footer={
        <>
          <Button variant="ghost" icon={<Trash2 />} onClick={resetCanvas}>
            Xóa hết
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Hủy
          </Button>
          <Button variant="primary" icon={<Save />} onClick={save}>
            Chèn vào bài làm
          </Button>
        </>
      }
    >
      <div className="drawing-pad">
        <div className="drawing-toolbar">
          <div className="row wrap" style={{ gap: 5 }}>
            {tools.map((item) => (
              <button
                key={item.id}
                type="button"
                className={cn('tool-btn', tool === item.id && 'active')}
                onClick={() => setTool(item.id)}
                title={item.label}
              >
                {item.icon}
                <span>{item.label.split(' ')[0]}</span>
              </button>
            ))}
          </div>
          <div className="row wrap" style={{ gap: 6 }}>
            {COLORS.map((item) => (
              <button
                key={item}
                type="button"
                className={cn('draw-swatch', color === item && tool !== 'eraser' && 'active')}
                style={{ background: item }}
                onClick={() => {
                  setColor(item);
                  if (tool === 'eraser') setTool('pen');
                }}
                title={`Màu ${item}`}
              />
            ))}
            <input
              type="color"
              value={color}
              onChange={(event) => setColor(event.target.value)}
              title="Màu khác"
              className="draw-color-input"
            />
          </div>
          <div className="row" style={{ gap: 8 }}>
            <label className="row" style={{ gap: 6, fontSize: 12 }} title="Độ dày nét">
              <span className="muted">Nét</span>
              <input
                type="range"
                min={1}
                max={14}
                value={size}
                onChange={(event) => setSize(Number(event.target.value))}
                style={{ width: 92 }}
              />
              <span className="tiny muted" style={{ width: 22 }}>{size}</span>
            </label>
            <button type="button" className="tool-btn" onClick={undo} disabled={!history.length} title="Hoàn tác">
              <Undo2 size={15} />
            </button>
            <button type="button" className="tool-btn" onClick={redo} disabled={!future.length} title="Làm lại">
              <Redo2 size={15} />
            </button>
          </div>
        </div>

        <div
          ref={wrapperRef}
          className="drawing-canvas-wrap"
          onPointerLeave={() => setCursor((prev) => ({ ...prev, over: false }))}
        >
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            className="drawing-canvas"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          />
          {cursor.over && (
            <div
              className={cn('drawing-cursor', tool === 'eraser' && 'eraser')}
              style={{
                left: cursor.x,
                top: cursor.y,
                width: tool === 'eraser' ? size * 5 : tool === 'compass' ? 10 : Math.max(6, size + 2),
                height: tool === 'eraser' ? size * 5 : tool === 'compass' ? 10 : Math.max(6, size + 2),
                borderColor: tool === 'eraser' ? '#ef4444' : color,
                background: tool === 'eraser' ? 'transparent' : color,
              }}
            />
          )}
        </div>
        <div className="tiny muted" style={{ marginTop: 8 }}>
          {tool === 'pen' && 'Bút vẽ: nét bắt đầu đúng tại tâm con trỏ.'}
          {tool === 'eraser' && 'Tẩy thật: xóa hẳn nét đã vẽ (không phải đè mực trắng).'}
          {tool === 'line' && 'Thước thẳng: kéo từ điểm đầu đến điểm cuối để vẽ đường thẳng.'}
          {tool === 'compass' && 'Compa: bấm giữ tâm, kéo ra để mở bán kính, nhả chuột để hoàn tất đường tròn.'}
        </div>
      </div>
    </Modal>
  );
}
