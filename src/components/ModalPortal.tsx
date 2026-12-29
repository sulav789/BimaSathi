import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

// Global stack of active modal close callbacks so Android Back closes the topmost modal first.
const modalCloseStack: Array<() => void> = [];

export function registerModalClose(closeFn: () => void): () => void {
  modalCloseStack.push(closeFn);
  return () => {
    const idx = modalCloseStack.lastIndexOf(closeFn);
    if (idx !== -1) modalCloseStack.splice(idx, 1);
  };
}

export function closeTopModal(): boolean {
  const top = modalCloseStack[modalCloseStack.length - 1];
  if (top) {
    top();
    return true;
  }
  return false;
}

interface ModalPortalProps {
  children: ReactNode;
  /** Controls visibility while keeping content mounted during the 180ms exit animation. */
  open?: boolean;
  /** Optional close handler to enable swipe-down dismiss, back-button priority, and closing animation. */
  onClose?: () => void;
}

const CLOSE_ANIMATION_MS = 180;

/**
 * Renders modals directly into document.body so ancestor transforms,
 * animations, or overflow clipping never trap `position: fixed`.
 */
export function ModalPortal({ children, open = true, onClose }: ModalPortalProps) {
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);
  const lastChildrenRef = useRef<ReactNode>(open ? children : null);
  const closeTimerRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const [dragY, setDragY] = useState(0);

  if (open && children) {
    lastChildrenRef.current = children;
  }

  useEffect(() => {
    if (open) {
      if (closeTimerRef.current != null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setClosing(false);
      setRendered(true);
    } else if (rendered) {
      setClosing(true);
      closeTimerRef.current = window.setTimeout(() => {
        setRendered(false);
        setClosing(false);
        lastChildrenRef.current = null;
        closeTimerRef.current = null;
      }, CLOSE_ANIMATION_MS);
    }
  }, [open, rendered]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current != null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const requestClose = useCallback(() => {
    if (!onClose || closing) return;
    setClosing(true);
    if (closeTimerRef.current != null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onClose();
    }, CLOSE_ANIMATION_MS);
  }, [onClose, closing]);

  useEffect(() => {
    if (!open || !onClose) return;
    return registerModalClose(() => {
      requestClose();
    });
  }, [open, onClose, requestClose]);

  if (typeof document === 'undefined' || !rendered) return null;

  const content = open && children ? children : lastChildrenRef.current;
  if (!content) return null;

  return createPortal(
    <div
      className={closing ? 'modal-portal-closing' : undefined}
      onTouchStart={(e) => {
        if (closing) return;
        const sheet = (e.target as HTMLElement | null)?.closest('.modal-sheet') as HTMLElement | null;
        if (!sheet) return;
        const body = sheet.querySelector('.modal-body');
        if (body && body.scrollTop > 2) return;
        startYRef.current = e.touches[0]?.clientY ?? null;
      }}
      onTouchMove={(e) => {
        if (startYRef.current == null || closing) return;
        const dy = (e.touches[0]?.clientY ?? startYRef.current) - startYRef.current;
        if (dy > 0) setDragY(Math.min(dy, 180));
      }}
      onTouchEnd={() => {
        if (startYRef.current != null && dragY > 80) {
          requestClose();
        }
        startYRef.current = null;
        setDragY(0);
      }}
      style={dragY > 0 ? { ['--modal-drag-y' as string]: `${dragY}px` } : undefined}
    >
      {content}
    </div>,
    document.body
  );
}
