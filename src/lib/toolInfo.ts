// The tools' names, keys and icons, for the bars and the More tools menu (0.94.0).
import type { SectionId } from './prefs';

export interface ToolInfo { id: SectionId; label: string; keys: string; icon: string }

export const LOCK_ICON = 'M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9h-13zM12 14.5v2';
export const PIN_ICON = 'M9 4h6l-1 5 3 3v2H7v-2l3-3zM12 14v6';

export const TOOL_INFO: Record<SectionId, ToolInfo> = {
  files: { id: 'files', label: 'Files', keys: 'Ctrl+Shift+E', icon: 'M3.5 7.5a2 2 0 0 1 2-2h3.6l2 2h7.4a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z' },
  private: { id: 'private', label: 'Private space', keys: '', icon: LOCK_ICON },
  pins: { id: 'pins', label: 'Pins', keys: 'Ctrl+Shift+B', icon: PIN_ICON },
  search: { id: 'search', label: 'Search', keys: 'Ctrl+Shift+F', icon: 'M10.5 4.5a6 6 0 1 1 0 12a6 6 0 0 1 0-12zM15 15l5 5' },
  links: { id: 'links', label: 'Links', keys: 'Ctrl+Shift+L', icon: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1' },
  tags: { id: 'tags', label: 'Tags', keys: 'Ctrl+Shift+G', icon: 'M4 12.5V5a1 1 0 0 1 1-1h7.5l7.5 7.5-8.5 8.5zM8.5 8.5h.01' },
  graph: { id: 'graph', label: 'Graph', keys: '', icon: 'M4 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0zM16 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0zM10 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0zM7.4 8.6l3.6 7.6M17.2 7.8l-4.3 8.4M8 6.8l8-.6' },
  outline: { id: 'outline', label: 'Document Nav', keys: 'Ctrl+Shift+O', icon: 'M4 6h2M9 6h11M6.5 12h2M11.5 12h8.5M6.5 18h2M11.5 18h8.5' },
  history: { id: 'history', label: 'History', keys: 'Ctrl+Shift+H', icon: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v3h3M12 8v4.2l2.8 1.8' },
};
