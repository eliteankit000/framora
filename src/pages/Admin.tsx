import { useEffect, useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icons';
import {
  Alert, Badge, Button, Card, EmptyState, Field, IconButton, Input, Modal, PageHeader, Select, Skeleton, Switch, TabPanel, Table, Td, Textarea, Tabs, Tr, cx, useToast,
} from '../components/ui';
import { FileDrop, QACheckList, ListSkeleton } from '../components/shared';
import { useApi } from '../lib/hooks';
import { api, createModeApi, editModeApi } from '../lib/api';
import { bytes, dateTime, timeAgo } from '../lib/format';

const STATUS_TONE: Record<string, 'neutral' | 'accent' | 'success' | 'danger' | 'warn' | 'info'> = {
  draft: 'neutral', analyzing: 'info', needs_review: 'warn', testing: 'info', verified: 'success',
  published: 'success', disabled: 'danger', archived: 'neutral', imported: 'neutral', inspected: 'info',
};
const CAP_TONE: Record<string, 'neutral' | 'accent' | 'success' | 'danger' | 'warn' | 'info'> = {
  DOCUMENTED: 'neutral', DETECTED: 'info', EXECUTABLE: 'warn', VERIFIED: 'success', UNSUPPORTED: 'danger', NEEDS_REVIEW: 'warn',
};

export default function Admin() {
  const adminTabsId = useId();
  const [params, setParams] = useSearchParams();
  const urlTab = (params.get('tab') ?? 'overview') as 'overview' | 'styles' | 'packages' | 'users' | 'audit' | 'operations';
  const [tab, setLocalTab] = useState<'overview' | 'styles' | 'packages' | 'users' | 'audit' | 'operations'>(urlTab);
  useEffect(() => { setLocalTab(urlTab); }, [urlTab]);
  const selectTab = (v: 'overview' | 'styles' | 'packages' | 'users' | 'audit' | 'operations') => {
    setLocalTab(v);
    setParams({ tab: v });
  };
  const overview = useApi<any>('/api/admin/overview');
  const styles = useApi<{ styles: any[] }>('/api/animation-styles?all=1');
  const packages = useApi<{ packages: any[] }>('/api/admin/import-jobs');
  const users = useApi<{ users: any[] }>('/api/admin/users');
  const createModeUsers = useApi<{ users: any[]; settings: Record<string, string> }>('/api/create/admin/users');
  const editModeUsers = useApi<{ users: any[]; settings: Record<string, string> }>('/api/edit/admin/users');
  const audit = useApi<{ logs: any[] }>('/api/admin/audit-logs?limit=80');
  const settings = useApi<{ settings: any }>('/api/admin/settings');
  const health = useApi<any>('/api/health');
  const { push } = useToast();

  const [importOpen, setImportOpen] = useState(false);
  const [editingStyle, setEditingStyle] = useState<any>(null);
  const [inspection, setInspection] = useState<any>(null);

  const refreshAll = async () => {
    await Promise.all([overview.reload(true), styles.reload(true), packages.reload(true), users.reload(true), createModeUsers.reload(true), editModeUsers.reload(true), audit.reload(true), settings.reload(true)]);
  };

  return (
    <div>
      <PageHeader
        title="Admin Console"
        description="Package inspection, style lifecycle, publication gates and platform controls. Every sensitive action is audited."
        actions={<Button variant="primary" icon={<Icon.upload size={14} />} onClick={() => setImportOpen(true)}>Import package</Button>}
      />

      <div className="mb-5 overflow-x-auto">
        <Tabs idPrefix={adminTabsId} label="Admin sections" value={tab} onChange={selectTab} tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'styles', label: 'Styles', count: styles.data?.styles.length },
          { id: 'packages', label: 'Packages & capabilities', count: packages.data?.packages.length },
          { id: 'users', label: 'Users' },
          { id: 'audit', label: 'Audit log' },
          { id: 'operations', label: 'Operations' },
        ]} />
      </div>

      <TabPanel idPrefix={adminTabsId} tabId="overview" activeTab={tab} className="space-y-4">
        <div className="space-y-4">
          {overview.loading ? <Skeleton className="h-48" /> : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ['Users', overview.data.counts.users, `${overview.data.counts.projects} projects`],
                  ['Published styles', overview.data.counts.published, `${overview.data.counts.styles} total`],
                  ['Render jobs', overview.data.counts.jobs, `${overview.data.counts.failedJobs} failed`],
                  ['Render minutes', overview.data.counts.renderMinutes.toFixed(1), 'metered usage'],
                ].map(([l, v, h]) => (
                  <Card key={l as string} className="p-4">
                    <div className="text-[12px] text-muted">{l}</div>
                    <div className="mt-1 text-[22px] font-semibold">{v as any}</div>
                    <div className="text-[11px] text-muted">{h as any}</div>
                  </Card>
                ))}
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <Card className="overflow-hidden">
                  <div className="border-b border-line px-4 py-2.5 text-[13px] font-semibold">Recent render jobs</div>
                  <Table head={['Project', 'Status', 'Created']}>
                    {overview.data.recentJobs.map((j: any) => (
                      <Tr key={j.id}>
                        <Td className="font-mono text-[11px]">{j.project_id.slice(0, 10)}…</Td>
                        <Td><Badge tone={j.status === 'completed' ? 'success' : j.status === 'failed' ? 'danger' : 'info'}>{j.status}</Badge></Td>
                        <Td className="whitespace-nowrap text-muted">{timeAgo(j.created_at)}</Td>
                      </Tr>
                    ))}
                    {!overview.data.recentJobs.length && <Tr><Td className="text-muted">No jobs yet</Td><Td>{''}</Td><Td>{''}</Td></Tr>}
                  </Table>
                </Card>
                <Card className="overflow-hidden">
                  <div className="border-b border-line px-4 py-2.5 text-[13px] font-semibold">Recent admin activity</div>
                  <div className="divide-y divide-line">
                    {overview.data.audit.map((a: any) => (
                      <div key={a.id} className="flex items-center gap-2 px-4 py-2">
                        <span className="flex-1 font-mono text-[11.5px]">{a.action}</span>
                        <span className="text-[11px] text-muted">{a.actor_email ?? 'system'}</span>
                        <span className="text-[11px] text-muted">{timeAgo(a.created_at)}</span>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            </>
          )}
        </div>
      </TabPanel>

      <TabPanel idPrefix={adminTabsId} tabId="styles" activeTab={tab}>
        <div className="space-y-3">
          <Alert tone="info" title="Publication gate">
            The bundled reference-engine render provides local QA evidence only. Publication requires a separate passing OS and network sandbox test, which is not configured in this build; imported package code is never executed here.
          </Alert>
          {styles.loading ? <ListSkeleton rows={4} /> : (
            <Card className="overflow-hidden">
              <Table head={['Style', 'Category', 'Status', 'Example', 'QA', 'Updated', '']}>
                {styles.data!.styles.map((s) => (
                  <Tr key={s.id}>
                    <Td>
                      <div className="font-medium">{s.name}</div>
                      <div className="font-mono text-[10.5px] text-muted">v{s.version} · {s.ratios.join(', ')}</div>
                    </Td>
                    <Td><Badge>{s.category}</Badge></Td>
                    <Td><Badge tone={STATUS_TONE[s.status] ?? 'neutral'}>{s.status.replace('_', ' ')}</Badge></Td>
                    <Td><Badge tone={s.example_status === 'placeholder' ? 'warn' : 'success'}>{s.example_status.replace('_', ' ')}</Badge></Td>
                    <Td>{s.qa_report?.pass ? <Badge tone="success">passed</Badge> : <Badge tone="warn">none</Badge>}</Td>
                    <Td className="whitespace-nowrap text-muted">{timeAgo(s.updated_at)}</Td>
                    <Td>
                      <div className="flex items-center gap-1">
                        <IconButton label="Edit style" onClick={() => setEditingStyle(s)}><Icon.pen size={13} /></IconButton>
                        <Button size="sm" variant="ghost" icon={<Icon.play size={12} />} disabled title="Cloud renderer is not configured; isolated style testing is unavailable.">Test</Button>
                        {s.status === 'verified' && <Button size="sm" variant="primary" onClick={async () => {
                          try { await api.post(`/api/admin/styles/${s.id}/publish`); push({ title: 'Style published', tone: 'success' }); await refreshAll(); }
                          catch (err: any) { push({ title: 'Publication blocked', description: err.payload?.blockers?.join('; ') ?? err.message, tone: 'error' }); }
                        }}>Publish</Button>}
                        {s.status === 'published' && <Button size="sm" onClick={async () => { await api.post(`/api/admin/styles/${s.id}/unpublish`); push({ title: 'Unpublished', tone: 'success' }); await refreshAll(); }}>Unpublish</Button>}
                        {s.status !== 'disabled' && s.status !== 'archived' && <IconButton label="Disable style" onClick={async () => { await api.post(`/api/admin/styles/${s.id}/disable`); push({ title: 'Style disabled', tone: 'success' }); await refreshAll(); }}><Icon.lock size={13} /></IconButton>}
                      </div>
                    </Td>
                  </Tr>
                ))}
              </Table>
            </Card>
          )}
        </div>
      </TabPanel>

      <TabPanel idPrefix={adminTabsId} tabId="packages" activeTab={tab}>
        <div className="space-y-3">
          {packages.loading ? <ListSkeleton rows={2} /> : !packages.data?.packages.length ? (
            <Card><EmptyState icon={<Icon.upload size={18} />} title="No packages imported" description="Upload a Claude Skill ZIP or a pre-built renderer setup ZIP. Inspection is static — nothing executes on the API server." action={<Button variant="primary" size="sm" onClick={() => setImportOpen(true)}>Import package</Button>} /></Card>
          ) : (
            packages.data.packages.map((p) => <PackageCard key={p.id} pkg={p} onChange={refreshAll} onInspect={setInspection} />)
          )}
        </div>
      </TabPanel>

      <TabPanel idPrefix={adminTabsId} tabId="users" activeTab={tab}>
        <Card className="overflow-hidden">
          {users.loading ? <div className="p-4"><Skeleton className="h-40" /></div> : (
            <Table head={['User', 'Role', 'Projects', 'Jobs', 'MFA', 'Last login', '']}>
              {users.data!.users.map((u) => (
                <Tr key={u.id}>
                  <Td>
                    <div className="font-medium">{u.display_name}</div>
                    <div className="text-[11px] text-muted">{u.email}</div>
                  </Td>
                  <Td><Badge tone={u.role === 'admin' ? 'accent' : 'neutral'}>{u.role}</Badge>{u.status === 'suspended' && <Badge tone="danger">suspended</Badge>}</Td>
                  <Td className="font-mono">{u.projects}</Td>
                  <Td className="font-mono">{u.jobs}</Td>
                  <Td>{u.mfa_enabled ? <Badge tone="success">on</Badge> : <Badge tone="warn">off</Badge>}</Td>
                  <Td className="whitespace-nowrap text-muted">{timeAgo(u.last_login_at)}</Td>
                  <Td>
                    <div className="flex flex-wrap gap-1.5">
                      {u.role !== 'admin' && (() => {
                        const cmUser = createModeUsers.data?.users?.find((c) => c.id === u.id);
                        const cmOn = Boolean(cmUser?.create_mode_enabled || cmUser?.entitlement_enabled);
                        const emUser = editModeUsers.data?.users?.find((c) => c.id === u.id);
                        const emOn = Boolean(emUser?.edit_mode_enabled || emUser?.entitlement_enabled);
                        return (
                          <>
                            <Button
                              size="sm"
                              variant={cmOn ? 'primary' : 'secondary'}
                              onClick={async () => {
                                await createModeApi.setUserEntitlement(u.id, !cmOn, 'Toggled via Admin Console');
                                push({ title: !cmOn ? 'Granted internal Create Mode access' : 'Revoked Create Mode access', tone: 'success' });
                                await refreshAll();
                              }}
                            >
                              {cmOn ? 'Create: ON' : 'Grant Create'}
                            </Button>
                            <Button
                              size="sm"
                              variant={emOn ? 'primary' : 'secondary'}
                              onClick={async () => {
                                await editModeApi.setUserEntitlement(u.id, !emOn, 'Toggled via Admin Console');
                                push({ title: !emOn ? 'Granted internal Edit Mode access' : 'Revoked Edit Mode access', tone: 'success' });
                                await refreshAll();
                              }}
                            >
                              {emOn ? 'Edit: ON' : 'Grant Edit'}
                            </Button>
                            <Button size="sm" variant={u.status === 'suspended' ? 'secondary' : 'danger'} onClick={async () => {
                              await api.post(`/api/admin/users/${u.id}/suspend`, { suspend: u.status !== 'suspended' });
                              push({ title: u.status === 'suspended' ? 'User restored' : 'User suspended', tone: 'success' });
                              await refreshAll();
                            }}>{u.status === 'suspended' ? 'Restore' : 'Suspend'}</Button>
                          </>
                        );
                      })()}
                    </div>
                  </Td>
                </Tr>
              ))}
            </Table>
          )}
        </Card>
      </TabPanel>

      <TabPanel idPrefix={adminTabsId} tabId="audit" activeTab={tab}>
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <h2 className="text-[13px] font-semibold">Audit log</h2>
            <span className="text-[11px] text-muted">append-only · admin-visible</span>
          </div>
          {audit.loading ? <div className="p-4"><Skeleton className="h-40" /></div> : (
            <Table head={['When', 'Actor', 'Action', 'Entity']}>
              {audit.data!.logs.map((l) => (
                <Tr key={l.id}>
                  <Td className="whitespace-nowrap text-muted">{dateTime(l.created_at)}</Td>
                  <Td className="text-[11.5px]">{l.actor_email ?? 'system'}</Td>
                  <Td className="font-mono text-[11.5px]">{l.action}</Td>
                  <Td className="text-[11.5px] text-muted">{l.entity_type ? `${l.entity_type}:${(l.entity_id ?? '').slice(0, 10)}` : '—'}</Td>
                </Tr>
              ))}
            </Table>
          )}
        </Card>
      </TabPanel>

      <TabPanel idPrefix={adminTabsId} tabId="operations" activeTab={tab}>
        {settings.data && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4">
            <h2 className="text-[13.5px] font-semibold">Emergency controls</h2>
            <p className="mt-0.5 text-[12px] text-muted">Kill switches are enforced server-side on the next request.</p>
            <div className="mt-3 space-y-3">
              {[
                { key: 'uploadsEnabled', label: 'Accept new uploads', desc: 'Blocks asset and package uploads immediately.' },
              ].map((s) => (
                <div key={s.key} className="flex items-start justify-between gap-3 rounded-md border border-line bg-bg p-2.5">
                  <div>
                    <div className="text-[12.5px] font-medium">{s.label}</div>
                    <div className="text-[11px] text-muted">{s.desc}</div>
                  </div>
                  <Switch checked={Boolean(settings.data!.settings[s.key])} onChange={async (v) => {
                    await api.patch('/api/admin/settings', { [s.key]: v });
                    push({ title: `${s.label}: ${v ? 'on' : 'off'}`, tone: 'success' });
                    await settings.reload(true);
                  }} label={s.label} />
                </div>
              ))}
              <Alert tone="warn" title="Rendering unavailable">
                Cloud rendering is not configured. Local rendering is disabled, so production requests and style verification are paused. Worker hosting remains undecided.
              </Alert>
            </div>
          </Card>
          <Card className="p-4">
            <h2 className="text-[13.5px] font-semibold">Engine & environment</h2>
            <div className="mt-3 space-y-2 font-mono text-[11.5px]">
              {[
                ['Renderer', 'Pinned reference renderer · local build'],
                ['FFmpeg', health.loading ? 'Checking availability…' : health.data?.engine?.ffmpeg ? 'Available' : 'Unavailable'],
                ['Raster engine', 'Python + Pillow frames'],
                ['Worker', 'Cloud worker not configured · local worker disabled'],
                ['Media process', 'FFmpeg/Python child with allowlisted environment'],
                ['Resource limits', 'Timeout and output caps; CPU/memory caps absent'],
                ['OS/network isolation', 'Not implemented'],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 rounded-md border border-line bg-bg px-2 py-1.5">
                  <span className="text-muted">{k}</span><span>{v}</span>
                </div>
              ))}
            </div>
            <Alert tone="warn" title="Reminder">
              These controls reduce risk; they do not make an application unhackable. Public launch still requires the PRD release gates.
            </Alert>
          </Card>
        </div>
        )}
      </TabPanel>

      <ImportPackageModal open={importOpen} onClose={() => setImportOpen(false)} onDone={refreshAll} />
      <InspectionModal data={inspection} onClose={() => setInspection(null)} />
      {editingStyle && <StyleEditor style={editingStyle} onClose={() => setEditingStyle(null)} onSaved={async () => { setEditingStyle(null); await refreshAll(); }} />}
    </div>
  );
}

function PackageCard({ pkg, onChange, onInspect }: { pkg: any; onChange: () => void; onInspect: (d: any) => void }) {
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-[13.5px] font-semibold">{pkg.name}</h2>
            <Badge tone={pkg.kind === 'setup' ? 'info' : 'accent'}>{pkg.kind}</Badge>
            <Badge tone={STATUS_TONE[pkg.status] ?? 'neutral'}>{pkg.status}</Badge>
          </div>
          <div className="mt-1 font-mono text-[10.5px] text-muted">v{pkg.version} · sha256 {pkg.sha256.slice(0, 24)}… · {bytes(pkg.size)}</div>
        </div>
        <div className="flex gap-1.5">
          <Button size="sm" loading={busy} onClick={async () => {
            setBusy(true);
            try {
              const res = await api.post<any>(`/api/admin/packages/${pkg.id}/inspect`);
              onInspect(res);
              push({ title: 'Static inspection complete', description: `${res.capabilities.length} capabilities classified`, tone: 'success' });
              onChange();
            } catch (err: any) { push({ title: 'Inspection failed', description: err.message, tone: 'error' }); }
            finally { setBusy(false); }
          }} icon={<Icon.search size={12} />}>Inspect</Button>
          <Button size="sm" disabled title="Unavailable until an isolated package runner is configured" icon={<Icon.shield size={12} />}>Package test unavailable</Button>
          <Button size="sm" variant="primary" onClick={async () => {
            try {
              const res = await api.post<any>('/api/admin/styles/generate-drafts', { packageIds: [pkg.id] });
              push({ title: `${res.styles.length} draft style(s) generated`, description: 'Review before testing and publishing.', tone: 'success' });
              onChange();
            } catch (err: any) { push({ title: 'Draft generation failed', description: err.message, tone: 'error' }); }
          }} icon={<Icon.layers size={12} />}>Draft styles</Button>
        </div>
      </div>
    </Card>
  );
}

function ImportPackageModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [kind, setKind] = useState<'skill' | 'setup'>('skill');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any>(null);
  const { push } = useToast();

  const upload = async (file: File) => {
    setBusy(true);
    setResult(null);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('kind', kind);
    fd.append('name', name || file.name.replace(/\.zip$/i, ''));
    try {
      const res = await api.upload<any>('/api/admin/packages/import', fd);
      push({ title: 'Package imported', description: 'Static inspection passed — nothing executed', tone: 'success' });
      await onDone();
      onClose();
    } catch (err: any) {
      setResult(err.payload?.inspection ?? null);
      push({ title: 'Archive rejected', description: err.message, tone: 'error' });
    } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title="Import a package" description="Archive structure is checked; bounded Markdown/text is read in memory. Nothing is extracted to disk or executed.">
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Package type">
            <Select value={kind} onChange={(e) => setKind(e.target.value as any)}>
              <option value="skill">Claude Skill</option>
              <option value="setup">Video-generation setup</option>
            </Select>
          </Field>
          <Field label="Display name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="voxel-story-skill" /></Field>
        </div>
        <FileDrop accept=".zip,application/zip" label="Drop a .zip package" hint="Path traversal, symlinks, nested archives and compression bombs are rejected" busy={busy} onFile={upload} />
        {result && (
          <div className="rounded-md border border-danger/30 bg-dangersoft p-3">
            <div className="text-[12px] font-medium text-danger-ink">Rejected by static inspection</div>
            <ul className="mt-1.5 list-inside list-disc text-[11.5px] text-ink/80">{result.errors?.map((e: string) => <li key={e}>{e}</li>)}</ul>
            <div className="mt-2 font-mono text-[10.5px] text-muted">sha256 {result.sha256?.slice(0, 32)}… · {result.counts?.total} entries · ratio {result.compressionRatio}:1</div>
          </div>
        )}
        <Alert tone="info" title="What happens next">
          Inspection classifies capabilities from bounded static evidence. The local reference render cannot mark a style verified; isolated testing is not configured, and an imported package's own code is never executed by this build.
        </Alert>
      </div>
    </Modal>
  );
}

function InspectionModal({ data, onClose }: { data: any; onClose: () => void }) {
  if (!data) return null;
  return (
    <Modal open onClose={onClose} width="max-w-2xl" title="Capability report" description="Static evidence only. Nothing was executed.">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(data.report.detected).filter(([, v]) => v === true || (Array.isArray(v) && v.length)).map(([k]) => (
            <Badge key={k} tone="info">{k}</Badge>
          ))}
        </div>
        {data.report.manifest && (
          <Card className="bg-bg p-3">
            <div className="text-[12px] font-semibold">Skill manifest</div>
            <div className="mt-1 text-[12.5px]">{data.report.manifest.name ?? 'Name not found'}</div>
            <p className="mt-1 text-[11.5px] leading-5 text-muted">{data.report.manifest.description ?? 'Description not found in simple YAML frontmatter.'}</p>
            <div className="mt-1 font-mono text-[10.5px] text-muted">Source: {data.report.manifest.source}</div>
          </Card>
        )}
        {data.report.textInspection && (
          <Card className="bg-bg p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[12px] font-semibold">Documents read</div>
              <Badge>{data.report.textInspection.bytesRead} bytes · bounded text only</Badge>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {data.report.textInspection.documentsRead.map((name: string) => <Badge key={name}>{name}</Badge>)}
              {!data.report.textInspection.documentsRead.length && <span className="text-[11.5px] text-muted">No readable Markdown or text documents.</span>}
            </div>
            {data.report.textInspection.warnings.length > 0 && (
              <ul className="mt-2 list-inside list-disc text-[11px] text-warn-ink">{data.report.textInspection.warnings.map((warning: string) => <li key={warning}>{warning}</li>)}</ul>
            )}
          </Card>
        )}
        <div className="space-y-2">
          {data.capabilities.map((c: any) => (
            <div key={c.name} className="rounded-md border border-line p-2.5">
              <div className="flex items-center gap-2">
                <span className="text-[12.5px] font-medium">{c.name}</span>
                <Badge tone={CAP_TONE[c.status]}>{c.status}</Badge>
              </div>
              <p className="mt-1 text-[11.5px] text-muted">{c.note}</p>
              <ul className="mt-1 space-y-0.5">
                {c.evidence.map((e: string) => <li key={e} className="font-mono text-[10.5px] text-muted">· {e}</li>)}
              </ul>
            </div>
          ))}
        </div>
        {data.report.missing?.length > 0 && (
          <Alert tone="warn" title="Missing for reproducibility">
            <ul className="list-inside list-disc text-[11.5px]">{data.report.missing.map((m: string) => <li key={m}>{m}</li>)}</ul>
          </Alert>
        )}
        <p className="text-[11px] text-muted">Execution policy: {data.report.executionPolicy}</p>
      </div>
    </Modal>
  );
}

function StyleEditor({ style, onClose, onSaved }: { style: any; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: style.name, category: style.category, description: style.description,
    ratios: style.ratios.join(', '), resolutions: style.resolutions.join(', '), tags: (style.tags ?? []).join(', '),
  });
  const [busy, setBusy] = useState(false);
  const [example, setExample] = useState<any>(null);
  const { push } = useToast();

  const save = async () => {
    setBusy(true);
    try {
      await api.patch(`/api/admin/styles/${style.id}`, {
        name: form.name, category: form.category, description: form.description,
        ratios: form.ratios.split(',').map((s: string) => s.trim()).filter(Boolean),
        resolutions: form.resolutions.split(',').map((s: string) => s.trim()).filter(Boolean),
        tags: form.tags.split(',').map((s: string) => s.trim()).filter(Boolean),
      });
      push({ title: 'Style updated', tone: 'success' });
      onSaved();
    } catch (err: any) { push({ title: 'Could not save style', description: err.message, tone: 'error' }); }
    finally { setBusy(false); }
  };

  const uploadExample = async (file: File) => {
    const fd = new FormData();
    if (file.type.startsWith('image')) fd.append('thumbnail', file);
    else fd.append('video', file);
    try {
      await api.upload(`/api/admin/styles/${style.id}/example`, fd);
      push({ title: file.type.startsWith('image') ? 'Thumbnail replaced' : 'Example MP4 attached', tone: 'success' });
      setExample(file.name);
      onSaved();
    } catch (err: any) { push({ title: 'Upload rejected', description: err.message, tone: 'error' }); }
  };

  return (
    <Modal open onClose={onClose} width="max-w-2xl" title={`Edit “${style.name}”`} description="Metadata, capabilities and preview assets. Publication is a separate, gated action."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>Save changes</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Category"><Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></Field>
        </div>
        <Field label="Description"><Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Supported ratios" hint="Comma separated. Only verified support should be listed."><Input value={form.ratios} onChange={(e) => setForm({ ...form, ratios: e.target.value })} /></Field>
          <Field label="Resolutions"><Input value={form.resolutions} onChange={(e) => setForm({ ...form, resolutions: e.target.value })} placeholder="480x854, 720x1280" /></Field>
        </div>
        <Field label="Tags"><Input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} /></Field>

        <div className="rounded-md border border-line bg-bg p-3">
          <div className="text-[12px] font-medium">Capability evidence</div>
          <div className="mt-1.5 space-y-1">
            {(style.capabilities ?? []).map((c: any) => (
              <div key={c.name} className="flex items-center gap-2 text-[11.5px]">
                <Badge tone={CAP_TONE[c.status] ?? 'neutral'}>{c.status}</Badge>
                <span>{c.name}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <FileDrop accept="video/mp4" label="Upload example MP4" hint="Preview only — never a renderer" onFile={uploadExample} />
          <FileDrop accept="image/png,image/jpeg,image/webp" label="Upload thumbnail" hint="PNG, JPG or WebP" onFile={uploadExample} />
        </div>
        {example && <p className="text-[11.5px] text-success-ink">Uploaded: {example}</p>}
        {style.qa_report?.checks && (
          <div className="rounded-md border border-line p-2.5">
            <div className="mb-1.5 text-[11.5px] font-medium">Last verification QA</div>
            <QACheckList checks={style.qa_report.checks} />
          </div>
        )}
      </div>
    </Modal>
  );
}
