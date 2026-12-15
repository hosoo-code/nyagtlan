export const today = () => new Date().toISOString().slice(0, 10);
export const yearStart = () => `${new Date().getFullYear()}-01-01`;
export const isDate = (s: string | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
