/**
 * 모달 공통 닫기 동작 — ESC 키와 배경(backdrop) 클릭. 모달 루트 div에 반환값을 펼쳐 쓴다.
 */
import { useEffect } from "react";

export function useModalDismiss(onClose: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // 내부 카드 클릭이 버블링돼 닫히지 않도록 배경 자신을 눌렀을 때만 닫는다
  return {
    onMouseDown: (e: React.MouseEvent) => {
      if (e.target === e.currentTarget) onClose();
    },
  };
}
