import { useMemo, useRef, useState } from 'react';
import {
  Download,
  Eye,
  File as FileIcon,
  FileAudio,
  FileImage,
  FileJson,
  FileText,
  FileType,
  FileVideo,
  FolderOpen,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { DocumentItem } from '../types';
import { useActiveProvider, useAppStore } from '../store';
import {
  formatBytes,
  formatDateTime,
  saveDataUrl,
  saveFile,
  truncate,
  uid,
} from '../lib/utils';
import { createDocumentItem, fileExtension, isTextLike } from '../lib/files';
import { generateExamFromText } from '../lib/ai';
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

function extOf(name: string): string {
  return fileExtension(name).toUpperCase() || 'FILE';
}

function iconForDoc(doc: DocumentItem) {
  const ext = fileExtension(doc.name);
  if (doc.type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) return <FileImage />;
  if (doc.type.startsWith('audio/') || ['mp3', 'wav', 'm4a', 'ogg'].includes(ext)) return <FileAudio />;
  if (doc.type.startsWith('video/') || ['mp4', 'mov', 'webm'].includes(ext)) return <FileVideo />;
  if (ext === 'json') return <FileJson />;
  if (['doc', 'docx'].includes(ext)) return <FileType />;
  if (['pdf', 'txt', 'md', 'markdown', 'csv', 'html'].includes(ext) || doc.type.startsWith('text/') || doc.type === 'application/pdf') return <FileText />;
  return <FileIcon />;
}

export function Documents() {
  const documents = useAppStore((state) => state.documents);
  const addDocument = useAppStore((state) => state.addDocument);
  const deleteDocument = useAppStore((state) => state.deleteDocument);
  const saveExam = useAppStore((state) => state.saveExam);
  const navigate = useAppStore((state) => state.navigate);
  const toast = useAppStore((state) => state.toast);
  const activeProvider = useActiveProvider();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocumentItem | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteText, setNoteText] = useState('');

  const stats = useMemo(() => {
    const totalSize = documents.reduce((sum, doc) => sum + (doc.size || 0), 0);
    const textReady = documents.filter((doc) => Boolean(doc.text?.trim())).length;
    return { totalSize, textReady };
  }, [documents]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return [...documents]
      .filter((doc) => {
        if (!query) return true;
        return doc.name.toLowerCase().includes(query) || (doc.text || '').toLowerCase().includes(query);
      })
      .sort((a, b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime());
  }, [documents, search]);

  const handleFiles = async (files: FileList | File[] | null) => {
    if (!files) return;
    const list = Array.from(files);
    if (!list.length) return;
    setUploading(true);
    let added = 0;
    let firstError = '';
    for (const file of list) {
      try {
        const doc = await createDocumentItem(file);
        addDocument(doc);
        added += 1;
      } catch (error) {
        if (!firstError) firstError = String((error as Error).message || error);
      }
    }
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (added > 0) toast(`Đã thêm ${added} tài liệu vào thư viện.`, 'success');
    if (firstError) toast(firstError, 'error');
  };

  const downloadDoc = async (doc: DocumentItem) => {
    let res;
    if (doc.dataUrl) {
      res = await saveDataUrl(doc.name, doc.dataUrl);
    } else if (doc.text) {
      const name = doc.name.toLowerCase().endsWith('.txt') ? doc.name : `${doc.name}.txt`;
      res = await saveFile(name, doc.text, { encoding: 'utf8', mime: 'text/plain;charset=utf-8' });
    } else {
      toast('Tài liệu này không có nội dung để tải.', 'info');
      return;
    }
    if (res.ok) toast(`Đã tải tài liệu "${doc.name}".`, 'success');
    else toast(`Không tải được tài liệu: ${res.error || 'lỗi không xác định'}`, 'error');
  };

  const quickGenerateExam = async (doc: DocumentItem) => {
    if (!doc.text?.trim()) {
      toast('Tài liệu này không có văn bản để AI tạo đề. Hãy dùng PDF có lớp chữ, DOCX hoặc TXT.', 'info');
      return;
    }
    if (!activeProvider) {
      toast('Chưa có nhà cung cấp AI. Hãy cấu hình trong Cài đặt trước.', 'info');
      navigate('settings');
      return;
    }
    setGeneratingId(doc.id);
    try {
      const exam = await generateExamFromText(activeProvider, doc.text, {
        title: doc.name.replace(/\.[^.]+$/, ''),
        subject: 'Tổng hợp',
        language: 'vi',
        questionCount: 8,
        durationMinutes: 45,
        types: ['mcq', 'truefalse', 'short'],
        difficulty: 'mixed',
        instructions: 'Tạo đề nhanh từ tài liệu người dùng tải lên. Bạn có thể chỉnh sửa lại sau khi tạo.',
      });
      saveExam(exam);
      toast(`AI đã tạo đề "${exam.title}" với ${exam.questions.length} câu. Bạn có thể chỉnh sửa trước khi làm.`, 'success');
      setPreviewDoc(null);
      navigate({ name: 'exam-builder', examId: exam.id });
    } catch (error) {
      toast(String((error as Error).message || error), 'error');
    } finally {
      setGeneratingId(null);
    }
  };

  const saveNote = () => {
    const text = noteText.trim();
    if (!text) {
      toast('Hãy nhập nội dung văn bản.', 'error');
      return;
    }
    const rawTitle = noteTitle.trim() || 'Ghi chú văn bản';
    const name = rawTitle.toLowerCase().endsWith('.txt') ? rawTitle : `${rawTitle}.txt`;
    addDocument({
      id: uid('doc'),
      name,
      type: 'text/plain',
      size: new Blob([text]).size,
      text,
      addedAt: new Date().toISOString(),
    });
    setNoteOpen(false);
    setNoteTitle('');
    setNoteText('');
    toast('Đã lưu văn bản vào thư viện tài liệu.', 'success');
  };

  return (
    <div>
      <PageHead
        eyebrow="Thư viện học tập"
        title="Tài liệu của bạn"
        description="Lưu PDF, DOCX, TXT, ảnh, audio, video hoặc ghi chú văn bản. AI có thể đọc tài liệu chữ để tạo đề thi nhanh."
        actions={
          <>
            <Button variant="secondary" icon={<Plus />} onClick={() => setNoteOpen(true)}>
              Dán văn bản
            </Button>
            <Button variant="primary" icon={<Upload />} onClick={() => fileInputRef.current?.click()} disabled={uploading}>
              {uploading ? 'Đang tải lên...' : 'Tải tài liệu lên'}
            </Button>
          </>
        }
      />
      <input ref={fileInputRef} type="file" multiple hidden onChange={(event) => void handleFiles(event.target.files)} />

      {documents.length > 0 && (
        <div className="grid grid-3" style={{ marginBottom: 18 }}>
          <div className="card stat-card">
            <div className="stat-icon"><FolderOpen /></div>
            <div>
              <div className="stat-value">{documents.length}</div>
              <div className="stat-label">Tài liệu đã lưu</div>
            </div>
          </div>
          <div className="card stat-card">
            <div className="stat-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}><FileText /></div>
            <div>
              <div className="stat-value">{stats.textReady}</div>
              <div className="stat-label">Tài liệu có thể tạo đề bằng AI</div>
            </div>
          </div>
          <div className="card stat-card">
            <div className="stat-icon" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}><Download /></div>
            <div>
              <div className="stat-value">{formatBytes(stats.totalSize)}</div>
              <div className="stat-label">Dung lượng đã dùng</div>
            </div>
          </div>
        </div>
      )}

      <div
        className={`dropzone ${dragOver ? 'drag' : ''}`}
        style={{ marginBottom: 20 }}
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          void handleFiles(event.dataTransfer.files);
        }}
      >
        <Upload />
        <h3 style={{ fontSize: 17 }}>{uploading ? 'Đang xử lý tài liệu...' : 'Kéo thả tệp vào đây hoặc bấm để chọn'}</h3>
        <p className="small muted">
          Hỗ trợ PDF, DOCX, TXT, MD, CSV, JSON, HTML, ảnh, audio, video... Tối đa 30 MB mỗi tệp.
        </p>
      </div>

      {documents.length === 0 ? (
        <EmptyState
          icon={<FolderOpen />}
          title="Thư viện tài liệu đang trống"
          description="Tải lên đề cương, bài giảng, sách PDF hoặc dán văn bản trực tiếp. Tài liệu chữ có thể được AI dùng để soạn đề thi ngay lập tức."
          action={
            <div className="row wrap" style={{ justifyContent: 'center' }}>
              <Button variant="primary" icon={<Upload />} onClick={() => fileInputRef.current?.click()}>
                Tải tài liệu đầu tiên
              </Button>
              <Button variant="secondary" icon={<Plus />} onClick={() => setNoteOpen(true)}>
                Dán văn bản
              </Button>
            </div>
          }
        />
      ) : (
        <div className="stack">
          <div className="between wrap" style={{ gap: 12 }}>
            <div className="input-icon" style={{ width: 'min(340px, 100%)' }}>
              <Search />
              <Input placeholder="Tìm theo tên hoặc nội dung tài liệu..." value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            <span className="tiny muted">Hiển thị {filtered.length}/{documents.length} tài liệu</span>
          </div>

          {filtered.length === 0 ? (
            <EmptyState icon={<Search />} title="Không tìm thấy tài liệu phù hợp" description="Hãy thử từ khóa khác." />
          ) : (
            <div className="stack-sm">
              {filtered.map((doc) => {
                const hasText = Boolean(doc.text?.trim());
                const isImage = doc.type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(fileExtension(doc.name));
                const busy = generatingId === doc.id;
                return (
                  <article key={doc.id} className="doc-row" style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
                    {isImage && doc.dataUrl ? (
                      <img
                        src={doc.dataUrl}
                        alt={doc.name}
                        style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 12, border: '1px solid var(--border)', flex: '0 0 auto', cursor: 'pointer' }}
                        onClick={() => setPreviewDoc(doc)}
                      />
                    ) : (
                      <span className="doc-icon">{iconForDoc(doc)}</span>
                    )}
                    <div className="grow" style={{ minWidth: 220 }}>
                      <div className="row wrap" style={{ gap: 6, marginBottom: 3 }}>
                        <span className="strong line-clamp-1" style={{ maxWidth: '100%' }}>{doc.name}</span>
                        <Badge tone="violet">{extOf(doc.name)}</Badge>
                        {hasText && <Badge tone="success">Có văn bản</Badge>}
                        {doc.dataUrl && <Badge tone="slate">{formatBytes(doc.size)}</Badge>}
                      </div>
                      <div className="tiny muted">
                        Thêm lúc {formatDateTime(doc.addedAt)}
                        {hasText ? ` · ${doc.text!.length.toLocaleString('vi-VN')} ký tự` : ''}
                      </div>
                      {hasText && (
                        <p className="small muted line-clamp-2" style={{ marginTop: 5, lineHeight: 1.6 }}>
                          {truncate(doc.text!.replace(/\s+/g, ' '), 220)}
                        </p>
                      )}
                    </div>
                    <div className="row wrap" style={{ gap: 6, flex: '0 0 auto', alignSelf: 'center' }}>
                      <Button size="sm" variant="ghost" icon={<Eye />} onClick={() => setPreviewDoc(doc)}>
                        Xem
                      </Button>
                      {hasText && (
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={busy ? undefined : <Sparkles />}
                          onClick={() => void quickGenerateExam(doc)}
                          disabled={Boolean(generatingId)}
                        >
                          {busy ? (
                            <>
                              <span className="spinner" /> Đang tạo đề...
                            </>
                          ) : (
                            'Tạo đề AI'
                          )}
                        </Button>
                      )}
                      <IconButton label="Tải tài liệu" onClick={() => void downloadDoc(doc)}>
                        <Download />
                      </IconButton>
                      <IconButton label="Xóa tài liệu" onClick={() => setDeleteTarget(doc)}>
                        <Trash2 />
                      </IconButton>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {!activeProvider && documents.some((doc) => doc.text?.trim()) && (
        <div className="pill-note" style={{ marginTop: 18 }}>
          <Sparkles />
          <span>
            Muốn dùng nút <strong>Tạo đề AI</strong>? Hãy thêm API key trong Cài đặt → Nhà cung cấp AI. Bạn vẫn có thể xem và tải tài liệu mà không cần AI.
          </span>
        </div>
      )}

      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.name || 'Xem tài liệu'}
        subtitle={previewDoc ? `${extOf(previewDoc.name)} · ${formatBytes(previewDoc.size)} · Thêm lúc ${formatDateTime(previewDoc.addedAt)}` : ''}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPreviewDoc(null)}>Đóng</Button>
            {previewDoc && previewDoc.text?.trim() && activeProvider && (
              <Button
                variant="secondary"
                icon={generatingId === previewDoc.id ? undefined : <Sparkles />}
                onClick={() => void quickGenerateExam(previewDoc)}
                disabled={Boolean(generatingId)}
              >
                {generatingId === previewDoc.id ? 'AI đang tạo đề...' : 'Tạo đề AI từ tài liệu'}
              </Button>
            )}
            {previewDoc && (
              <Button variant="primary" icon={<Download />} onClick={() => void downloadDoc(previewDoc)}>
                Tải xuống
              </Button>
            )}
          </>
        }
      >
        {previewDoc && (
          <div className="stack">
            {previewDoc.dataUrl && (previewDoc.type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(fileExtension(previewDoc.name))) && (
              <img src={previewDoc.dataUrl} alt={previewDoc.name} style={{ maxHeight: '52vh', objectFit: 'contain', borderRadius: 14, border: '1px solid var(--border)', background: 'var(--surface)' }} />
            )}
            {previewDoc.dataUrl && (previewDoc.type.startsWith('audio/') || ['mp3', 'wav', 'm4a', 'ogg'].includes(fileExtension(previewDoc.name))) && (
              <audio className="media-audio" controls src={previewDoc.dataUrl} />
            )}
            {previewDoc.dataUrl && (previewDoc.type.startsWith('video/') || ['mp4', 'mov', 'webm'].includes(fileExtension(previewDoc.name))) && (
              <video className="media-video" controls src={previewDoc.dataUrl} />
            )}
            {previewDoc.text?.trim() ? (
              <div className="transcript-box" style={{ maxHeight: '55vh', minHeight: 180 }}>
                {previewDoc.text}
              </div>
            ) : (
              !previewDoc.dataUrl && (
                <div className="pill-note">
                  <FileIcon />
                  <span>Tài liệu này không có nội dung văn bản để xem trước. Bạn có thể tải xuống để mở bằng ứng dụng phù hợp.</span>
                </div>
              )
            )}
            {isTextLike(previewDoc.name, previewDoc.type) && !previewDoc.text?.trim() && (
              <div className="pill-note warning">
                <FileIcon />
                <span>Tệp văn bản này không có nội dung hoặc chưa được trích xuất.</span>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={noteOpen}
        onClose={() => setNoteOpen(false)}
        title="Dán văn bản vào thư viện"
        subtitle="Lưu đoạn văn, ghi chú, đề cương hoặc nội dung đã sao chép. Văn bản có thể dùng để AI tạo đề."
        footer={
          <>
            <Button variant="ghost" onClick={() => setNoteOpen(false)}>Hủy</Button>
            <Button variant="primary" icon={<Plus />} onClick={saveNote} disabled={!noteText.trim()}>
              Lưu văn bản
            </Button>
          </>
        }
      >
        <div className="stack">
          <Field label="Tên văn bản">
            <Input placeholder="Ví dụ: Đề cương ôn tập Hóa 11" value={noteTitle} onChange={(event) => setNoteTitle(event.target.value)} />
          </Field>
          <Field label="Nội dung văn bản" required hint="Hỗ trợ công thức LaTeX trong $...$ hoặc $$...$$.">
            <Textarea
              rows={12}
              placeholder="Dán nội dung văn bản vào đây..."
              value={noteText}
              onChange={(event) => setNoteText(event.target.value)}
            />
          </Field>
          <div className="tiny muted">{noteText.trim().length.toLocaleString('vi-VN')} ký tự</div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xóa tài liệu?"
        message={<>Tài liệu <strong>{deleteTarget?.name}</strong> sẽ bị xóa khỏi thư viện. Bạn có chắc không?</>}
        confirmLabel="Xóa tài liệu"
        tone="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteDocument(deleteTarget.id);
            toast(`Đã xóa tài liệu "${deleteTarget.name}".`, 'success');
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
