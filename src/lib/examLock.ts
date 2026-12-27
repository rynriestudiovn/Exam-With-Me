import { useCallback, useEffect, useRef, useState } from 'react';

function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  return Boolean(el.isContentEditable);
}

/**
 * Khóa phòng thi trên bản web:
 * - Vào toàn màn hình, phát hiện khi thoát toàn màn hình để nhắc quay lại.
 * - Chặn phím tắt copy/cut/paste/in, mở công cụ, menu chuột phải, kéo thả, chọn văn bản ngoài ô nhập.
 */
export function useExamLock(active: boolean) {
  const [fullscreenLost, setFullscreenLost] = useState(false);
  const enteredRef = useRef(false);

  const requestRoomFullscreen = useCallback(() => {
    if (window.desktop) return;
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) {
      el.requestFullscreen({ navigationUI: 'hide' })
        .then(() => {
          enteredRef.current = true;
          setFullscreenLost(false);
        })
        .catch(() => {
          // Trình duyệt / iframe không cho toàn màn hình: vẫn khóa phím và menu.
        });
    }
  }, []);

  useEffect(() => {
    if (!active) {
      setFullscreenLost(false);
      enteredRef.current = false;
      return;
    }
    if (window.desktop) return;

    requestRoomFullscreen();

    const onFullscreenChange = () => {
      if (document.fullscreenElement) {
        enteredRef.current = true;
        setFullscreenLost(false);
      } else if (enteredRef.current) {
        setFullscreenLost(true);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const key = String(event.key || '').toLowerCase();
      const mod = event.ctrlKey || event.metaKey;
      if (['f11', 'f12', 'printscreen'].includes(key)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.altKey && (key === 'arrowleft' || key === 'arrowright' || key === 'f4')) {
        event.preventDefault();
        return;
      }
      if (!mod) return;
      const blocked = ['c', 'x', 'v', 'a', 'p', 's', 'u', 'f', 'j', 'i', 'k', 'w', 'r', 'o', 'd', 'n'];
      if (blocked.includes(key)) {
        // Chỉ cho phép dán/gõ trong ô trả lời; vẫn chặn sao chép và chọn văn bản câu hỏi.
        if (key === 'v' && isEditableTarget(event.target)) return;
        event.preventDefault();
        event.stopPropagation();
      }
    };

    const onContextMenu = (event: MouseEvent) => {
      event.preventDefault();
    };

    const onCopyCut = (event: ClipboardEvent) => {
      event.preventDefault();
    };

    const onPaste = (event: ClipboardEvent) => {
      if (!isEditableTarget(event.target)) event.preventDefault();
    };

    const onSelectStart = (event: Event) => {
      if (!isEditableTarget(event.target)) event.preventDefault();
    };

    const onDragStart = (event: DragEvent) => {
      // Vẫn cho phép kéo thả từ trong ngân hàng từ (có dataTransfer).
      const target = event.target as HTMLElement | null;
      if (!target?.closest?.('.word-bank')) event.preventDefault();
    };

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('contextmenu', onContextMenu, true);
    document.addEventListener('copy', onCopyCut, true);
    document.addEventListener('cut', onCopyCut, true);
    document.addEventListener('paste', onPaste, true);
    document.addEventListener('selectstart', onSelectStart, true);
    document.addEventListener('dragstart', onDragStart, true);
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('contextmenu', onContextMenu, true);
      document.removeEventListener('copy', onCopyCut, true);
      document.removeEventListener('cut', onCopyCut, true);
      document.removeEventListener('paste', onPaste, true);
      document.removeEventListener('selectstart', onSelectStart, true);
      document.removeEventListener('dragstart', onDragStart, true);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [active, requestRoomFullscreen]);

  return { fullscreenLost, requestRoomFullscreen };
}
