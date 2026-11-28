// Local development launcher. Production never receives an implicit development mode.
export {};
process.env.NODE_ENV = 'development';
await import('./index.ts');
