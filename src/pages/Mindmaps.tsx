import { useEffect, useRef, useState } from 'react';
import {
  ImagePlus,
  Network,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { Mindmap, MindmapNode } from '../types';
import { useAppStore } from '../store';
import { fileToDataUrl, formatDateTime, uid } from '../lib/utils';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  IconButton,
  Input,
  Modal,
  PageHead,
  Textarea,
} from '../components/ui';
import { MindmapCanvas } from '../components/MindmapCanvas';

const COLORS = ['#7c5cff', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6', '#ef4444'];
const MAX_IMAGE_SIZE = 8 * 1024 * 1024;

export function Mindmaps({ initialMindmapId }: { initialMindmapId?: string }) {
  const mindmaps = useAppStore((state) => state.mindmaps);
  const addMindmap = useAppStore((state) => state.addMindmap);
  const updateMindmap = useAppStore((state) => state.updateMindmap);
  const deleteMindmap = useAppStore((state) => state.deleteMindmap);
  const toast = useAppStore((state) => state.toast);

  const [activeId, setActiveId] = useState<string | null>(() => {
    if (initialMindmapId && mindmaps.some((item) => item.id === initialMindmapId)) return initialMindmapId;
    return mindmaps[0]?.id || null;
  });
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newRoot, setNewRoot] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Mindmap | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const active = mindmaps.find((item) => item.id === activeId) || null;

  useEffect(() => {
    const map = useAppStore.getState().mindmaps.find((item) => item.id === activeId);
    const root = map?.nodes.find((node) => !node.parentId) || map?.nodes[0];
    setSelectedNodeId(root?.id || null);
  }, [activeId]);

  const selectedNode = active
    ? active.nodes.find((node) => node.id === selectedNodeId) ||
      active.nodes.find((node) => !node.parentId) ||
      active.nodes[0] ||
      null
    : null;

  const openCreate = () => {
    setNewTitle('');
    setNewRoot('');
    setCreateOpen(true);
  };

  const createMindmap = () => {
    const title = newTitle.trim() || 'Mindmap mới';
    const rootText = newRoot.trim() || title;
    const now = new Date().toISOString();
    const map: Mindmap = {
      id: uid('mm'),
      title,
      nodes: [{ id: uid('node'), parentId: null, text: rootText, color: COLORS[0] }],
      createdAt: now,
      updatedAt: now,
    };
    addMindmap(map);
    setActiveId(map.id);
    setSelectedNodeId(map.nodes[0].id);
    setCreateOpen(false);
    toast('Đã tạo mindmap mới. Thêm nút con để bắt đầu sơ đồ!', 'success');
  };

  const updateNodes = (nodes: MindmapNode[]) => {
    if (!active) return;
    updateMindmap(active.id, { nodes });
  };

  const addNode = (parentId: string, mode: 'child' | 'sibling' = 'child') => {
    if (!active) return;
    const parent = active.nodes.find((node) => node.id === parentId);
    if (!parent) return;
    let actualParentId = parentId;
    if (mode === 'sibling') {
      if (!parent.parentId) {
        mode = 'child';
      } else {
        actualParentId = parent.parentId;
      }
    }
    const newNode: MindmapNode = {
      id: uid('node'),
      parentId: actualParentId,
      text: mode === 'child' ? 'Ý mới' : 'Ý cùng cấp',
      color: undefined,
    };
    updateNodes([...active.nodes, newNode]);
    setSelectedNodeId(newNode.id);
  };

  const updateSelected = (patch: Partial<MindmapNode>) => {
    if (!active || !selectedNode) return;
    updateNodes(active.nodes.map((node) => (node.id === selectedNode.id ? { ...node, ...patch } : node)));
  };

  const deleteNode = (nodeId: string) => {
    if (!active) return;
    const target = active.nodes.find((node) => node.id === nodeId);
    if (!target) return;
    if (!target.parentId) {
      toast('Không thể xóa nút gốc. Hãy đổi tên hoặc xóa cả mindmap nếu không cần nữa.', 'info');
      return;
    }
    const toDelete = new Set<string>([nodeId]);
    let changed = true;
    while (changed) {
      changed = false;
      active.nodes.forEach((node) => {
        if (node.parentId && toDelete.has(node.parentId) && !toDelete.has(node.id)) {
          toDelete.add(node.id);
          changed = true;
        }
      });
    }
    updateNodes(active.nodes.filter((node) => !toDelete.has(node.id)));
    setSelectedNodeId(target.parentId);
    toast(`Đã xóa ${toDelete.size} nút khỏi mindmap.`, 'success');
  };

  const handleImageFile = async (file: File | undefined) => {
    if (!file || !active || !selectedNode) return;
    if (!file.type.startsWith('image/')) {
      toast('Chỉ hỗ trợ tệp hình ảnh.', 'error');
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      toast('Ảnh vượt quá 8 MB. Hãy chọn ảnh nhỏ hơn.', 'error');
      return;
    }
    try {
      const data = await fileToDataUrl(file);
      updateSelected({ image: data });
      toast('Đã thêm ảnh vào nút mindmap.', 'success');
    } catch {
      toast('Không đọc được ảnh.', 'error');
    } finally {
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  };

  const removeActive = () => {
    if (!deleteTarget) return;
    const remaining = mindmaps.filter((item) => item.id !== deleteTarget.id);
    deleteMindmap(deleteTarget.id);
    toast(`Đã xóa mindmap "${deleteTarget.title}".`, 'success');
    setDeleteTarget(null);
    if (activeId === deleteTarget.id) {
      const next = remaining[0] || null;
      setActiveId(next?.id || null);
      setSelectedNodeId(next?.nodes[0]?.id || null);
    }
  };

  return (
    <div>
      <PageHead
        eyebrow="Sơ đồ tư duy"
        title="Mindmap của bạn"
        description="Vẽ sơ đồ tư duy trực quan, thêm nút con, đổi màu, đính kèm ảnh và xuất thành ảnh PNG để ôn tập."
        actions={
          <>
            {active && (
              <Button variant="ghost" icon={<Trash2 />} onClick={() => setDeleteTarget(active)}>
                Xóa mindmap
              </Button>
            )}
            <Button variant="primary" icon={<Plus />} onClick={openCreate}>
              Tạo mindmap
            </Button>
          </>
        }
      />

      {!active ? (
        <EmptyState
          icon={<Network />}
          title="Chưa có mindmap nào"
          description="Tạo sơ đồ tư duy đầu tiên để hệ thống hóa kiến thức. Bạn có thể thêm nút con, đổi màu, thêm ảnh và tải về dạng PNG."
          action={
            <Button variant="primary" icon={<Sparkles />} onClick={openCreate}>
              Tạo mindmap đầu tiên
            </Button>
          }
        />
      ) : (
        <div className="stack">
          <div className="card card-pad stack" style={{ gap: 12 }}>
            <div className="between wrap">
              <div className="row grow" style={{ minWidth: 220 }}>
                <span className="stat-icon" style={{ width: 40, height: 40 }}>
                  <Network />
                </span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <Input
                    value={active.title}
                    onChange={(event) => updateMindmap(active.id, { title: event.target.value })}
                    placeholder="Tên mindmap"
                    style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 17, padding: '7px 11px' }}
                  />
                </div>
              </div>
              <div className="row wrap">
                <Badge tone="violet">{active.nodes.length} nút</Badge>
                <Badge tone="slate">Cập nhật {formatDateTime(active.updatedAt)}</Badge>
              </div>
            </div>
            {mindmaps.length > 1 && (
              <div className="row wrap" style={{ gap: 6 }}>
                {mindmaps.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`badge badge-${item.id === active.id ? 'violet' : 'slate'}`}
                    style={{ cursor: 'pointer', padding: '6px 11px', fontSize: 12 }}
                    onClick={() => setActiveId(item.id)}
                  >
                    {item.title} · {item.nodes.length}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mindmap-layout">
            <MindmapCanvas
              mindmap={active}
              selectedId={selectedNode?.id || null}
              onSelect={setSelectedNodeId}
              onAddChild={(parentId) => addNode(parentId, 'child')}
            />

            <aside className="card card-pad stack" style={{ gap: 14 }}>
              {selectedNode ? (
                <>
                  <div className="between">
                    <div>
                      <div className="eyebrow">Nút đang chọn</div>
                      <h3 style={{ fontSize: 16, marginTop: 2 }}>
                        {selectedNode.parentId ? 'Nút con' : 'Nút gốc'}
                      </h3>
                    </div>
                    <Badge tone={selectedNode.parentId ? 'cyan' : 'violet'}>
                      {selectedNode.parentId ? 'Nhánh' : 'Trung tâm'}
                    </Badge>
                  </div>

                  <Field label="Nội dung nút" hint="Nên ngắn gọn, 1–3 dòng để sơ đồ dễ đọc.">
                    <Textarea
                      rows={3}
                      value={selectedNode.text}
                      onChange={(event) => updateSelected({ text: event.target.value })}
                      placeholder="Nhập nội dung..."
                    />
                  </Field>

                  <Field label="Ghi chú chi tiết" hint="Di chuột lên nút để xem ghi chú. Dùng để ghi công thức, ví dụ, lưu ý.">
                    <Textarea
                      rows={3}
                      value={selectedNode.note || ''}
                      onChange={(event) => updateSelected({ note: event.target.value })}
                      placeholder="Ghi chú thêm (không bắt buộc)..."
                    />
                  </Field>

                  <div className="field">
                    <span className="label">Màu nút</span>
                    <div className="swatch-row" style={{ paddingTop: 3 }}>
                      <button
                        type="button"
                        className={`swatch ${!selectedNode.color ? 'active' : ''}`}
                        style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-2))' }}
                        onClick={() => updateSelected({ color: undefined })}
                        title="Màu tự động"
                      />
                      {COLORS.map((color) => (
                        <button
                          key={color}
                          type="button"
                          className={`swatch ${selectedNode.color === color ? 'active' : ''}`}
                          style={{ background: color }}
                          onClick={() => updateSelected({ color })}
                          aria-label={`Chọn màu ${color}`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="field">
                    <span className="label">Ảnh đính kèm</span>
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(event) => void handleImageFile(event.target.files?.[0])}
                    />
                    {selectedNode.image ? (
                      <div className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
                        <img
                          src={selectedNode.image}
                          alt="Ảnh nút mindmap"
                          style={{ width: 92, height: 72, objectFit: 'cover', borderRadius: 12, border: '1px solid var(--border)' }}
                        />
                        <div className="stack-sm grow">
                          <Button size="sm" variant="secondary" icon={<ImagePlus />} onClick={() => imageInputRef.current?.click()}>
                            Đổi ảnh khác
                          </Button>
                          <Button size="sm" variant="ghost" icon={<X />} onClick={() => updateSelected({ image: undefined })}>
                            Xóa ảnh
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <Button size="sm" variant="secondary" icon={<ImagePlus />} onClick={() => imageInputRef.current?.click()}>
                        Thêm ảnh cho nút
                      </Button>
                    )}
                    <span className="hint">Ảnh sẽ hiển thị thu nhỏ trong nút và có trong ảnh PNG xuất ra.</span>
                  </div>

                  <div className="divider" />

                  <div className="stack-sm">
                    <Button variant="primary" icon={<Plus />} onClick={() => addNode(selectedNode.id, 'child')}>
                      Thêm nút con
                    </Button>
                    <div className="row" style={{ gap: 8 }}>
                      <Button
                        variant="secondary"
                        icon={<Plus />}
                        style={{ flex: 1 }}
                        disabled={!selectedNode.parentId}
                        onClick={() => addNode(selectedNode.id, 'sibling')}
                      >
                        Thêm nút cùng cấp
                      </Button>
                      <Button
                        variant="ghost"
                        icon={<Trash2 />}
                        disabled={!selectedNode.parentId}
                        onClick={() => deleteNode(selectedNode.id)}
                        style={{ color: selectedNode.parentId ? 'var(--danger)' : undefined }}
                      >
                        Xóa nút
                      </Button>
                    </div>
                  </div>
                  {selectedNode.parentId && (
                    <div className="hint">Mẹo: nháy đúp vào một nút trên sơ đồ để thêm nút con nhanh.</div>
                  )}
                </>
              ) : (
                <div className="hint">Chọn một nút trên sơ đồ để chỉnh sửa.</div>
              )}
            </aside>
          </div>
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Tạo mindmap mới"
        subtitle="Bắt đầu với một chủ đề trung tâm, sau đó thêm các nhánh ý tưởng."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>Hủy</Button>
            <Button variant="primary" icon={<Plus />} onClick={createMindmap}>Tạo mindmap</Button>
          </>
        }
      >
        <div className="stack">
          <Field label="Tên mindmap">
            <Input placeholder="Ví dụ: Ôn tập chương Este – Lipit" value={newTitle} onChange={(event) => setNewTitle(event.target.value)} autoFocus />
          </Field>
          <Field label="Chủ đề trung tâm" hint="Để trống sẽ dùng tên mindmap.">
            <Input placeholder="Ví dụ: Este – Lipit" value={newRoot} onChange={(event) => setNewRoot(event.target.value)} />
          </Field>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xóa mindmap?"
        message={<>Mindmap <strong>{deleteTarget?.title}</strong> cùng toàn bộ nút và ảnh đính kèm sẽ bị xóa. Bạn có chắc không?</>}
        confirmLabel="Xóa mindmap"
        tone="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={removeActive}
      />
    </div>
  );
}
