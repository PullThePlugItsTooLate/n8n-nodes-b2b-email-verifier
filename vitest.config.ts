import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		include: ['tests/**/*.test.ts'],
		environment: 'node',
		coverage: {
			provider: 'v8',
			reporter: ['text', 'json-summary', 'lcov'],
			include: ['credentials/**/*.ts', 'nodes/**/*.ts', 'index.ts'],
			exclude: ['nodes/**/domain/types.ts'],
			thresholds: {
				lines: 95,
				functions: 95,
				statements: 95,
				branches: 90,
			},
		},
	},
});
