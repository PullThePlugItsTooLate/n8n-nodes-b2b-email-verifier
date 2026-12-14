import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INode,
	INodeExecutionData,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	ApifyEmailIntelApi,
	B2bEmailVerifier,
} from '../index';
import { DEFAULT_STANDBY_BASE_URL } from '../credentials/ApifyEmailIntelApi.credentials';

interface MockExecConfig {
	readonly items: INodeExecutionData[];
	readonly paramsPerItem: ReadonlyArray<Record<string, unknown>>;
	readonly credentials?: IDataObject;
	readonly continueOnFail?: boolean;
	readonly httpHandler: (opts: IHttpRequestOptions) => Promise<unknown>;
}

function createMockExecuteFunctions(cfg: MockExecConfig): IExecuteFunctions {
	const fakeNode: INode = {
		id: 'node-1',
		name: 'B2B Email Verifier',
		type: 'n8n-nodes-b2b-email-verifier.b2bEmailVerifier',
		typeVersion: 1,
		position: [0, 0],
		parameters: {},
	};

	const mock = {
		getInputData: () => cfg.items,
		getCredentials: async () =>
			cfg.credentials ?? {
				apiToken: 'test-token',
				baseUrl: DEFAULT_STANDBY_BASE_URL,
			},
		getNodeParameter: (name: string, itemIndex: number, fallback?: unknown) => {
			const row = cfg.paramsPerItem[itemIndex] ?? {};
			return name in row ? row[name] : fallback;
		},
		getNode: () => fakeNode,
		continueOnFail: () => cfg.continueOnFail ?? false,
		helpers: {
			httpRequestWithAuthentication: async function (
				_credName: string,
				options: IHttpRequestOptions,
			) {
				return cfg.httpHandler(options);
			},
		},
	};

	return mock as unknown as IExecuteFunctions;
}

describe('n8n Credentials & B2bEmailVerifier Node', () => {
	it('exposes valid ApifyEmailIntelApi credential metadata, auth header, and test request', () => {
		const cred = new ApifyEmailIntelApi();
		expect(cred.name).toBe('apifyEmailIntelApi');
		expect(cred.properties.length).toBe(2);
		expect(cred.authenticate.properties.headers?.['Authorization']).toContain('Bearer');
		expect(cred.test.request.baseURL).toBe('https://api.apify.com');
		expect(cred.test.request.url).toBe('/v2/users/me');
	});

	it('enables usableAsTool=true and executes all 4 operations end-to-end with pairedItem tracking', async () => {
		const node = new B2bEmailVerifier();
		expect(node.description.usableAsTool).toBe(true);
		expect(node.description.name).toBe('b2bEmailVerifier');

		const httpCalls: IHttpRequestOptions[] = [];
		const ctx = createMockExecuteFunctions({
			items: [{ json: {} }, { json: {} }, { json: {} }, { json: {} }],
			credentials: { apiToken: 'tok', baseUrl: '' }, // exercises DEFAULT_STANDBY_BASE_URL fallback
			paramsPerItem: [
				{
					operation: 'verifyEmail',
					email: 'patrick@stripe.com',
					additionalOptions: {
						enableSmtpProbe: true,
						includeDomainSecurity: true,
					},
				},
				{
					operation: 'verifyBatch',
					emails: 'a@stripe.com,b@stripe.com',
					additionalOptions: {
						batchOutputMode: 'splitItems',
					},
				},
				{
					operation: 'findWorkEmail',
					firstName: 'Jan',
					lastName: 'Curn',
					domain: 'apify.com',
				},
				{
					operation: 'inspectDomain',
					domain: 'apify.com',
				},
			],
			httpHandler: async (opts) => {
				httpCalls.push(opts);
				if (opts.url.endsWith('/verify')) {
					const body = opts.body as { emails: string[] };
					return {
						count: body.emails.length,
						results: body.emails.map((em) => ({ inputEmail: em, verdict: 'valid' })),
					};
				}
				if (opts.url.endsWith('/find-work-email')) {
					return {
						results: { foundEmail: 'jan@apify.com', verified: true },
					};
				}
				return {
					results: { domain: 'apify.com', mailGateway: 'Google Workspace' },
				};
			},
		});

		const [output] = await node.execute.call(ctx);
		expect(output?.length).toBe(5); // 1 single + 2 split batch + 1 work email + 1 domain
		expect(output?.[0]?.pairedItem).toEqual({ item: 0 });
		expect(output?.[1]?.pairedItem).toEqual({ item: 1 });
		expect(output?.[2]?.pairedItem).toEqual({ item: 1 });
		expect(output?.[3]?.json['foundEmail']).toBe('jan@apify.com');
		expect(output?.[4]?.json['mailGateway']).toBe('Google Workspace');
		expect(httpCalls[0]?.url).toBe(`${DEFAULT_STANDBY_BASE_URL}/verify`);
	});

	it('maps validation errors to NodeOperationError, API errors to NodeApiError, and honors continueOnFail', async () => {
		const node = new B2bEmailVerifier();

		// 1. InputValidationError -> NodeOperationError
		const badInputCtx = createMockExecuteFunctions({
			items: [{ json: {} }],
			paramsPerItem: [{ operation: 'verifyEmail', email: '' }],
			httpHandler: vi.fn(),
		});
		await expect(node.execute.call(badInputCtx)).rejects.toBeInstanceOf(NodeOperationError);

		// 2. Unsupported operation -> NodeOperationError
		const badOpCtx = createMockExecuteFunctions({
			items: [{ json: {} }],
			paramsPerItem: [{ operation: 'unknownOp' }],
			httpHandler: vi.fn(),
		});
		await expect(node.execute.call(badOpCtx)).rejects.toBeInstanceOf(NodeOperationError);

		// 3. HTTP failure -> NodeApiError
		const apiFailCtx = createMockExecuteFunctions({
			items: [{ json: {} }],
			paramsPerItem: [{ operation: 'inspectDomain', domain: 'apify.com' }],
			httpHandler: async () => {
				throw new Error('Upstream 502');
			},
		});
		await expect(node.execute.call(apiFailCtx)).rejects.toBeInstanceOf(NodeApiError);

		// 4. continueOnFail = true captures errors cleanly per item without throwing
		const continueCtx = createMockExecuteFunctions({
			items: [{ json: {} }],
			continueOnFail: true,
			paramsPerItem: [{ operation: 'verifyEmail', email: '' }],
			httpHandler: vi.fn(),
		});
		const [contOut] = await node.execute.call(continueCtx);
		expect(contOut?.[0]?.json['error']).toContain('Email Address is required');
		expect(contOut?.[0]?.pairedItem).toEqual({ item: 0 });
	});
});
