import { z } from 'zod';

const rows = z.array(z.object({
  key: z.string(),
  command: z.int(),
  label: z.string(),
  enabled: z.boolean(),
  shortcut: z.string().optional(),
}).nullable());
const appMenu = z.object({
  id: z.int(),
  groups: z.array(z.object({ key: z.string(), label: z.string(), items: rows })),
});
const contextMenu = z.object({ id: z.int(), x: z.number(), y: z.number(), items: rows });

export type DesktopMenuRows = z.infer<typeof rows>;
export type DesktopAppPopup = z.infer<typeof appMenu>;
export type DesktopContextPopup = z.infer<typeof contextMenu>;

export interface DesktopMenusAPI {
  open(locale: string): Promise<DesktopAppPopup>;
  finish(id: number, command: number | null): Promise<void>;
  listen(receive: (popup: DesktopContextPopup) => void, onError: (error: Error) => void): () => void;
}

export function createDesktopMenusAPI(bridge?: DesktopMenusAPI): DesktopMenusAPI | undefined {
  if (!bridge) return undefined;
  return {
    open: async (locale) => appMenu.parse(await bridge.open(locale)),
    finish: (id, command) => bridge.finish(id, command),
    listen: (receive, onError) => bridge.listen((payload) => {
      const parsed = contextMenu.safeParse(payload);
      if (parsed.success) receive(parsed.data);
      else onError(parsed.error);
    }, onError),
  };
}
