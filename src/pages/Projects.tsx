import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icons';
import { Badge, Button, Card, Dropdown, EmptyState, Field, IconButton, Input, Modal, PageHeader, Segmented, Select, Skeleton, Textarea, cx, useToast } from '../components/ui';
import { ConfirmDialog, ListSkeleton } from '../components/shared';
import { useApi } from '../lib/hooks';
import { api, LANGUAGES } from '../lib/api';
import { timeAgo } from '../lib/format';

type Project = {
  id: string; name: string; description: string; format: 'short' | 'long'; language: string;
  niche: string; aspect_ratio: string; status: string; updated_at: string; script_count: number; asset_count: number; job_count: number;
};

export default function Projects() {
  const [status, setStatus] = useState<'active' | 'archived'>('active');
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [editForm, setEditForm] = useState({ name: '', description: '', format: 'short', language: 'en', niche: '', aspectRatio: '9:16' });
  const [confirmDelete, setConfirmDelete] = useState<Project | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: '', description: '', format: 'short', language: 'en', niche: '', aspectRatio: '9:16' });
  const { data, loading, error, reload, setData } = useApi<{ projects: Project[] }>(`/api/projects?status=${status}`, [status]);
  const { push } = useToast();
  const navigate = useNavigate();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return data?.projects ?? [];
    return (data?.projects ?? []).filter((p) => `${p.name} ${p.description} ${p.niche}`.toLowerCase().includes(q));
  }, [data, query]);

  const create = async () => {
    if (!form.name.trim()) return;
    setBusy(true);
    // optimistic insert
    const temp: Project = {
      id: `temp-${Date.now()}`, name: form.name, description: form.description, format: form.format as any,
      language: form.language, niche: form.niche, aspect_ratio: form.aspectRatio, status: 'active',
      updated_at: new Date().toISOString(), script_count: 0, asset_count: 0, job_count: 0,
    };
    setData((prev) => ({ projects: [temp, ...(prev?.projects ?? [])] }));
    try {
      const res = await api.post<{ project: Project }>('/api/projects', form);
      setCreating(false);
      setForm({ name: '', description: '', format: 'short', language: 'en', niche: '', aspectRatio: '9:16' });
      push({ title: 'Project created', description: res.project.name, tone: 'success' });
      await reload(true);
      navigate(`/app/studios/projects/${res.project.id}`);
    } catch (err: any) {
      push({ title: 'Could not create project', description: err.message, tone: 'error' });
      await reload(true);
    } finally {
      setBusy(false);
    }
  };

  const executeDelete = async (p: Project) => {
    try {
      setData((prev) => ({ projects: (prev?.projects ?? []).filter((x) => x.id !== p.id) }));
      await api.del(`/api/projects/${p.id}`);
      push({ title: 'Project deleted', tone: 'success' });
    } catch (err: any) {
      push({ title: 'Action failed', description: err.message, tone: 'error' });
      await reload(true);
    }
  };

  const act = async (p: Project, action: 'archive' | 'restore' | 'delete' | 'duplicate') => {
    try {
      if (action === 'delete') {
        setConfirmDelete(p);
      } else if (action === 'archive' || action === 'restore') {
        setData((prev) => ({ projects: (prev?.projects ?? []).filter((x) => x.id !== p.id) }));
        await api.patch(`/api/projects/${p.id}`, { status: action === 'archive' ? 'archived' : 'active' });
        push({ title: action === 'archive' ? 'Project archived' : 'Project restored', tone: 'success' });
      } else {
        const res = await api.post<{ project: Project }>(`/api/projects/${p.id}/duplicate`);
        push({ title: 'Project duplicated', description: res.project.name, tone: 'success' });
        await reload(true);
      }
    } catch (err: any) {
      push({ title: 'Action failed', description: err.message, tone: 'error' });
      await reload(true);
    }
  };

  return (
    <div>
      <PageHeader
        title="Projects"
        description="One project holds the script versions, voiceover, reference profile, style choice and render history for one video idea."
        actions={<Button variant="primary" icon={<Icon.plus size={14} />} onClick={() => setCreating(true)}>New project</Button>}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented
          label="Project status filter"
          value={status}
          onChange={(v) => setStatus(v)}
          options={[{ id: 'active', label: 'Active' }, { id: 'archived', label: 'Archived' }]}
        />
        <div className="relative ml-auto w-full sm:w-[260px]">
          <label htmlFor="projects-search" className="sr-only">Search projects</label>
          <Icon.search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
          <Input id="projects-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search projects…" className="pl-8" />
        </div>
      </div>

      {error && <Card role="alert" className="mb-4 border-danger/30 bg-dangersoft p-3 text-[13px] text-danger-ink">{error}</Card>}

      {loading ? <ListSkeleton rows={4} /> : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Icon.folder size={19} />}
            title={query ? 'No projects match that search' : status === 'archived' ? 'Nothing archived' : 'Start your first project'}
            description={query ? 'Try a different term, or clear the search.' : 'A project groups everything for one video: script, voiceover, references, style and renders.'}
            action={query ? <Button onClick={() => setQuery('')}>Clear search</Button> : <Button variant="primary" icon={<Icon.plus size={13} />} onClick={() => setCreating(true)}>Create a project</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((p) => (
            <Card key={p.id} className={cx('group relative flex flex-col p-4 transition-shadow hover:shadow-sm', p.id.startsWith('temp-') && 'opacity-70')}>
              <div className="flex items-start justify-between gap-2">
                <Link to={`/app/studios/projects/${p.id}`} className="min-w-0 flex-1">
                  <h2 className="truncate text-[14px] font-medium hover:underline decoration-line underline-offset-2">{p.name}</h2>
                </Link>
                <Dropdown
                  align="right"
                  trigger={<IconButton label="Project actions"><Icon.more size={16} /></IconButton>}
                  items={[
                    { label: 'Open project', icon: <Icon.arrowRight size={14} />, onClick: () => navigate(`/app/studios/projects/${p.id}`) },
                    {
                      label: 'Edit details',
                      icon: <Icon.edit size={14} />,
                      onClick: () => {
                        setEditForm({
                          name: p.name,
                          description: p.description ?? '',
                          format: p.format,
                          language: p.language,
                          niche: p.niche ?? '',
                          aspectRatio: p.aspect_ratio ?? '9:16',
                        });
                        setEditingProject(p);
                      },
                    },
                    { label: 'Duplicate', icon: <Icon.copy size={14} />, onClick: () => act(p, 'duplicate') },
                    { label: p.status === 'archived' ? 'Restore' : 'Archive', icon: <Icon.archive size={14} />, onClick: () => act(p, p.status === 'archived' ? 'restore' : 'archive') },
                    { label: 'Delete', icon: <Icon.trash size={14} />, danger: true, onClick: () => act(p, 'delete') },
                  ]}
                />
              </div>
              <p className="mt-1 line-clamp-2 min-h-[34px] text-[12.5px] leading-[17px] text-muted">{p.description || 'No description yet.'}</p>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <Badge>{p.format === 'short' ? 'Short' : 'Long form'}</Badge>
                <Badge tone={p.language === 'hi' ? 'info' : p.language === 'hinglish' ? 'warn' : 'neutral'}>
                  {LANGUAGES.find((l) => l.id === p.language)?.label ?? p.language}
                </Badge>
                <Badge>{p.aspect_ratio}</Badge>
                {p.niche && <Badge tone="accent">{p.niche}</Badge>}
              </div>
              <div className="mt-3 flex items-center gap-3 border-t border-line pt-2.5 text-[11.5px] text-muted">
                <span className="inline-flex items-center gap-1"><Icon.pen size={11} /> {p.script_count}</span>
                <span className="inline-flex items-center gap-1"><Icon.image size={11} /> {p.asset_count}</span>
                <span className="inline-flex items-center gap-1"><Icon.video size={11} /> {p.job_count}</span>
                <span className="ml-auto">{timeAgo(p.updated_at)}</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="New project"
        description="You can change all of this later."
        footer={
          <>
            <Button onClick={() => setCreating(false)}>Cancel</Button>
            <Button variant="primary" loading={busy} onClick={create} disabled={!form.name.trim()}>Create project</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Project name" required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ten-second attention" autoFocus />
          </Field>
          <Field label="Description" hint="What is this video trying to do?">
            <Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Short-form series on why the opening two seconds decide the rest of the video." />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Format">
              <Select value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value })}>
                <option value="short">Short (under 60s)</option>
                <option value="long">Long form</option>
              </Select>
            </Field>
            <Field label="Language">
              <Select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
                {LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
              </Select>
            </Field>
            <Field label="Niche">
              <Input value={form.niche} onChange={(e) => setForm({ ...form, niche: e.target.value })} placeholder="Personal finance" />
            </Field>
            <Field label="Aspect ratio">
              <Select value={form.aspectRatio} onChange={(e) => setForm({ ...form, aspectRatio: e.target.value })}>
                <option value="9:16">9:16 vertical</option>
                <option value="16:9">16:9 landscape</option>
                <option value="1:1">1:1 square</option>
              </Select>
            </Field>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(editingProject)}
        onClose={() => setEditingProject(null)}
        title="Edit project"
        description="Update title, description, target format, language, or aspect ratio."
        footer={
          <>
            <Button onClick={() => setEditingProject(null)}>Cancel</Button>
            <Button
              variant="primary"
              loading={busy}
              disabled={!editForm.name.trim()}
              onClick={async () => {
                if (!editingProject) return;
                setBusy(true);
                try {
                  await api.patch(`/api/projects/${editingProject.id}`, {
                    name: editForm.name.trim(),
                    title: editForm.name.trim(),
                    description: editForm.description,
                    format: editForm.format,
                    language: editForm.language,
                    niche: editForm.niche,
                    aspectRatio: editForm.aspectRatio,
                  });
                  push({ title: 'Project updated', tone: 'success' });
                  setEditingProject(null);
                  await reload(true);
                } catch (err: any) {
                  push({ title: 'Could not update project', description: err.message, tone: 'error' });
                } finally {
                  setBusy(false);
                }
              }}
            >
              Save changes
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Project name" required>
            <Input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} autoFocus />
          </Field>
          <Field label="Description">
            <Textarea rows={3} value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Format">
              <Select value={editForm.format} onChange={(e) => setEditForm({ ...editForm, format: e.target.value })}>
                <option value="short">Short (under 60s)</option>
                <option value="long">Long form</option>
              </Select>
            </Field>
            <Field label="Language">
              <Select value={editForm.language} onChange={(e) => setEditForm({ ...editForm, language: e.target.value })}>
                {LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
              </Select>
            </Field>
            <Field label="Niche">
              <Input value={editForm.niche} onChange={(e) => setEditForm({ ...editForm, niche: e.target.value })} />
            </Field>
            <Field label="Aspect ratio">
              <Select value={editForm.aspectRatio} onChange={(e) => setEditForm({ ...editForm, aspectRatio: e.target.value })}>
                <option value="9:16">9:16 vertical</option>
                <option value="16:9">16:9 landscape</option>
                <option value="1:1">1:1 square</option>
                <option value="4:5">4:5 portrait</option>
              </Select>
            </Field>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        danger
        title={`Delete “${confirmDelete?.name ?? ''}”?`}
        description="Scripts, assets, storyboards and render outputs for this project are removed from private storage. This cannot be undone."
        confirmLabel="Delete project"
        onConfirm={() => { if (confirmDelete) void executeDelete(confirmDelete); }}
      />
    </div>
  );
}
