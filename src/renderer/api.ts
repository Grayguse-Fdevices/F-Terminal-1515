import type { GrayGuseApi } from '../core/ipcContract';
declare global { interface Window { grayguse: GrayGuseApi } }
export const api: GrayGuseApi = window.grayguse;
