import { useEffect, useState } from 'react';
import { usePlayer } from '../context/PlayerContext';

export function useRegisterOpenModal(isOpen: boolean): void {
  const { registerOpenModal } = usePlayer();

  useEffect(() => {
    if (!isOpen) return;
    return registerOpenModal();
  }, [isOpen, registerOpenModal]);
}

export interface ModalTransitionState {
  shouldRender: boolean;
  isVisible: boolean;
  backdropClass: string;
  panelClass: string;
}

/**
 * Provides smooth iOS-style enter & exit pop transitions:
 * - Backdrop: bg-black/65 backdrop-blur-md fading smoothly
 * - Panel: opacity-0 scale-95 translate-y-2 -> opacity-100 scale-100 translate-y-0
 *   over duration-[250ms] ease-[cubic-bezier(0.16,1,0.3,1)]
 * Automatically registers with PlayerContext so the bottom dock & mini-player hide cleanly.
 */
export function useModalTransition(isOpen: boolean, durationMs = 250): ModalTransitionState {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isVisible, setIsVisible] = useState(false);

  useRegisterOpenModal(isOpen);

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setIsVisible(true);
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }

    setIsVisible(false);
    const timer = window.setTimeout(() => {
      setShouldRender(false);
    }, durationMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [isOpen, durationMs]);

  const backdropClass = `transition-opacity duration-[250ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
    isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
  }`;

  const panelClass = `transition-all duration-[250ms] ease-[cubic-bezier(0.16,1,0.3,1)] will-change-[transform,opacity] ${
    isVisible ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-95 translate-y-2'
  }`;

  return {
    shouldRender,
    isVisible,
    backdropClass,
    panelClass,
  };
}
