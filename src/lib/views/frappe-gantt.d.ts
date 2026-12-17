// Frappe Gantt (MIT) ships no types; the views use these two entries.
declare module 'frappe-gantt' {
  export default class Gantt {
    constructor(wrapper: HTMLElement | string, tasks: unknown[], options?: Record<string, unknown>);
    refresh(tasks: unknown[]): void;
    change_view_mode(mode?: string, maintainPosition?: boolean): void;
  }
}
declare module 'frappe-gantt/timeline' {
  export class Timeline {
    constructor(options: Record<string, unknown>);
    render(options?: unknown): void;
    set_tasks(tasks: unknown[], options?: unknown): void;
    set_zoom(zoom: string): void;
    set_selected(id: string): void;
    destroy(): void;
  }
}
declare module 'frappe-gantt-styles';
