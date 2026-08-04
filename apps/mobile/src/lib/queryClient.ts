/** TanStack Query 클라이언트 — 앱 전역에서 하나만 만든다(웹과 동일). */
import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient();
