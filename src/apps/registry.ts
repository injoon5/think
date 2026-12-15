/**
 * Every mini app is a folder in src/apps with an index.ts that default-exports
 * defineApp({...}). They are picked up here automatically, with no list to edit.
 */
import type { AppDef } from '../kit';

const modules = import.meta.glob<{ default: AppDef }>('./*/index.ts', { eager: true });

export const apps: readonly AppDef[] = Object.values(modules)
  .map((m) => m.default)
  .filter((a) => import.meta.env.DEV || !a.draft)
  .sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.title.localeCompare(b.title, 'ko'));

export function findApp(slug: string): AppDef | undefined {
  return apps.find((a) => a.slug === slug);
}
