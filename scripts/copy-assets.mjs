import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pairs = [
	[
		'nodes/B2bEmailVerifier/b2bEmailVerifier.light.svg',
		'dist/nodes/B2bEmailVerifier/b2bEmailVerifier.light.svg',
	],
	[
		'nodes/B2bEmailVerifier/b2bEmailVerifier.dark.svg',
		'dist/nodes/B2bEmailVerifier/b2bEmailVerifier.dark.svg',
	],
	[
		'credentials/apifyEmailIntel.light.svg',
		'dist/credentials/apifyEmailIntel.light.svg',
	],
	[
		'credentials/apifyEmailIntel.dark.svg',
		'dist/credentials/apifyEmailIntel.dark.svg',
	],
];

for (const [srcRel, destRel] of pairs) {
	const src = resolve(root, srcRel);
	const dest = resolve(root, destRel);
	mkdirSync(dirname(dest), { recursive: true });
	copyFileSync(src, dest);
}
