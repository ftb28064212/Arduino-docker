import type { CompileDiagnostic } from './ui/code-editor';
import type { ProjectData } from './types';

export interface CompileResult {
  ok: boolean;
  hex?: string;
  output: string;
  diagnostics: CompileDiagnostic[];
  cached?: boolean;
}

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({ error: res.statusText }));
  if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
  return body as T;
}

export const api = {
  compile: (code: string, fqbn: string) =>
    fetch('/api/compile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, fqbn }),
    }).then((r) => json<CompileResult>(r)),

  listProjects: () => fetch('/api/projects').then((r) => json<{ projects: { name: string; updated: string }[] }>(r)),

  loadProject: (name: string) => fetch(`/api/projects/${encodeURIComponent(name)}`).then((r) => json<ProjectData>(r)),

  saveProject: (project: ProjectData) =>
    fetch(`/api/projects/${encodeURIComponent(project.name)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(project),
    }).then((r) => json<{ ok: true }>(r)),

  deleteProject: (name: string) =>
    fetch(`/api/projects/${encodeURIComponent(name)}`, { method: 'DELETE' }).then((r) => json<{ ok: true }>(r)),

  installedLibraries: () =>
    fetch('/api/libraries').then((r) => json<{ libraries: { name: string; version: string; sentence?: string }[] }>(r)),

  searchLibraries: (q: string) =>
    fetch(`/api/libraries/search?q=${encodeURIComponent(q)}`).then((r) =>
      json<{ libraries: { name: string; version: string; sentence?: string; author?: string }[] }>(r),
    ),

  installLibrary: (name: string) =>
    fetch('/api/libraries/install', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    }).then((r) => json<{ ok: boolean; output: string }>(r)),
};
