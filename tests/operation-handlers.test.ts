import type { IDataObject, IHttpRequestOptions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import {
	FindWorkEmailHandler,
	InputValidationError,
	InspectDomainHandler,
	VerifyEmailBatchHandler,
	VerifySingleEmailHandler,
	createDefaultOperationRegistry,
	normalizeBaseUrl,
	parseUniqueList,
} from '../nodes/B2bEmailVerifier/application/operation-handlers';
import type { IAuthenticatedHttpClient } from '../nodes/B2bEmailVerifier/domain/types';

class RecordingHttpClient implements IAuthenticatedHttpClient {
	public readonly calls: IHttpRequestOptions[] = [];
	private readonly responder: (opts: IHttpRequestOptions) => IDataObject;

	public constructor(responder: (opts: IHttpRequestOptions) => IDataObject) {
		this.responder = responder;
	}

	public async request<T = IDataObject>(options: IHttpRequestOptions): Promise<T> {
		this.calls.push(options);
		return this.responder(options) as T;
	}
}

describe('Application: Operation Handlers', () => {
	it('normalizes Standby base URLs and rejects invalid schemes', () => {
		expect(normalizeBaseUrl(' https://example.apify.actor/// ')).toBe(
			'https://example.apify.actor',
		);
		expect(() => normalizeBaseUrl('')).toThrow(InputValidationError);
		expect(() => normalizeBaseUrl('ftp://bad.host')).toThrow(InputValidationError);
	});

	it('parses and case-insensitively deduplicates multi-delimiter lists', () => {
		expect(parseUniqueList(undefined)).toEqual([]);
		expect(
			parseUniqueList(' Patrick@Stripe.com,\npatrick@stripe.com; jan@apify.com \r\n '),
		).toEqual(['Patrick@Stripe.com', 'jan@apify.com']);
	});

	it('executes VerifySingleEmailHandler for array and object Standby responses', async () => {
		const handler = new VerifySingleEmailHandler();

		const arrayClient = new RecordingHttpClient(() => ({
			count: 1,
			results: [{ inputEmail: 'patrick@stripe.com', verdict: 'valid', qualityScore: 98 }],
		}));
		const out1 = await handler.execute(
			{
				baseUrl: 'https://actor.local/',
				email: ' patrick@stripe.com ',
				enableSmtpProbe: false,
				includeDomainSecurity: true,
			},
			arrayClient,
		);
		expect(out1).toEqual([
			{ inputEmail: 'patrick@stripe.com', verdict: 'valid', qualityScore: 98 },
		]);
		expect(arrayClient.calls[0]?.url).toBe('https://actor.local/verify');

		// Direct single-object results fallback + default flags
		const objClient = new RecordingHttpClient(() => ({
			count: 1,
			results: { inputEmail: 'jan@apify.com', verdict: 'valid' },
		}));
		const out2 = await handler.execute(
			{ baseUrl: 'https://actor.local', email: 'jan@apify.com' },
			objClient,
		);
		expect(out2).toEqual([{ inputEmail: 'jan@apify.com', verdict: 'valid' }]);

		// Raw un-nested object fallback
		const rawClient = new RecordingHttpClient(() => ({ verdict: 'disposable' }));
		const out3 = await handler.execute(
			{ baseUrl: 'https://actor.local', email: 'a@mailinator.com' },
			rawClient,
		);
		expect(out3).toEqual([{ verdict: 'disposable' }]);

		await expect(
			handler.execute({ baseUrl: 'https://actor.local', email: '   ' }, arrayClient),
		).rejects.toThrow('Email Address is required');
	});

	it('executes VerifyEmailBatchHandler in splitItems, summaryItem, and fallback modes', async () => {
		const handler = new VerifyEmailBatchHandler();
		const client = new RecordingHttpClient(() => ({
			count: 2,
			billableEventsCharged: 2,
			results: [
				{ inputEmail: 'a@stripe.com', verdict: 'valid' },
				{ inputEmail: 'b@mailinator.com', verdict: 'disposable' },
			],
		}));

		const split = await handler.execute(
			{
				baseUrl: 'https://actor.local',
				emails: 'a@stripe.com\nb@mailinator.com',
			},
			client,
		);
		expect(split.length).toBe(2);

		const summary = await handler.execute(
			{
				baseUrl: 'https://actor.local',
				emails: 'a@stripe.com,b@mailinator.com',
				batchOutputMode: 'summaryItem',
				enableSmtpProbe: true,
				includeDomainSecurity: false,
			},
			client,
		);
		expect(summary.length).toBe(1);
		expect(summary[0]?.['count']).toBe(2);

		const nonArrayClient = new RecordingHttpClient(() => ({ unexpected: true }));
		const fallback = await handler.execute(
			{ baseUrl: 'https://actor.local', emails: 'a@stripe.com' },
			nonArrayClient,
		);
		expect(fallback).toEqual([{ unexpected: true }]);

		await expect(
			handler.execute({ baseUrl: 'https://actor.local', emails: ' , ; ' }, client),
		).rejects.toThrow(InputValidationError);
	});

	it('executes FindWorkEmailHandler and InspectDomainHandler with validation checks', async () => {
		const finder = new FindWorkEmailHandler();
		const inspector = new InspectDomainHandler();

		const finderClient = new RecordingHttpClient(() => ({
			count: 1,
			verifiedFoundCount: 1,
			results: {
				foundEmail: 'jan@apify.com',
				verified: true,
				status: 'verified_found',
			},
		}));

		const found = await finder.execute(
			{
				baseUrl: 'https://actor.local',
				firstName: 'Jan',
				lastName: 'Curn',
				domain: 'apify.com',
			},
			finderClient,
		);
		expect(found).toEqual([
			{ foundEmail: 'jan@apify.com', verified: true, status: 'verified_found' },
		]);

		await expect(
			finder.execute(
				{ baseUrl: 'https://actor.local', firstName: '', domain: 'apify.com' },
				finderClient,
			),
		).rejects.toThrow('First Name is required');
		await expect(
			finder.execute(
				{ baseUrl: 'https://actor.local', firstName: 'Jan', domain: ' ' },
				finderClient,
			),
		).rejects.toThrow('Company Domain is required');

		const domClient = new RecordingHttpClient(() => ({
			count: 1,
			results: { domain: 'apify.com', mailGateway: 'Google Workspace', hasDmarc: true },
		}));
		const domOut = await inspector.execute(
			{ baseUrl: 'https://actor.local', domain: 'apify.com' },
			domClient,
		);
		expect(domOut).toEqual([
			{ domain: 'apify.com', mailGateway: 'Google Workspace', hasDmarc: true },
		]);
		expect(domClient.calls[0]?.qs).toEqual({ domain: 'apify.com' });

		await expect(
			inspector.execute({ baseUrl: 'https://actor.local', domain: '' }, domClient),
		).rejects.toThrow('Company Domain is required');

		const registry = createDefaultOperationRegistry();
		expect(registry.size).toBe(4);
	});
});
