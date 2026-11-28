// Local development worker launcher. Production never receives an implicit development mode.
export {};
process.env.NODE_ENV = 'development';
await import('./worker.ts');
