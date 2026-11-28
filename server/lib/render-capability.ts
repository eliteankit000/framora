/** Cloud rendering stays unavailable until an isolated cloud worker is implemented. */
export const CLOUD_RENDER_WORKER_CONFIGURED = false;

export const RENDERING_UNAVAILABLE_MESSAGE =
  'Cloud rendering is not configured; local rendering is disabled.';

export function assertCloudRenderEnabled(configured: boolean = CLOUD_RENDER_WORKER_CONFIGURED): void {
  if (!configured) {
    const err = new Error(RENDERING_UNAVAILABLE_MESSAGE) as Error & { status?: number; code?: string };
    err.status = 503;
    err.code = 'CLOUD_RENDER_UNAVAILABLE';
    throw err;
  }
}
