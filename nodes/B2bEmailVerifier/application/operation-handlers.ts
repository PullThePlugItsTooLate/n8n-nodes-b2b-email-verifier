import type { IDataObject } from 'n8n-workflow';
import type {
	EmailIntelOperation,
	IAuthenticatedHttpClient,
	IEmailIntelOperationHandler,
	OperationInputParams,
} from '../domain/types';

export class InputValidationError extends Error {
	public constructor(message: string) {
		super(message);
		this.name = 'InputValidationError';
	}
}

export function normalizeBaseUrl(rawBaseUrl: string): string {
	const trimmed = rawBaseUrl.trim().replace(/\/+$/, '');
	if (!trimmed || !/^https?:\/\//i.test(trimmed)) {
		throw new InputValidationError(
			'Standby Base URL must start with http:// or https://',
		);
	}
	return trimmed;
}

export function parseUniqueList(raw: string | undefined): string[] {
	if (!raw) return [];
	const parts = raw.split(/[\r\n,;]+/);
	const seen = new Set<string>();
	const unique: string[] = [];
	for (const part of parts) {
		const trimmed = part.trim();
		if (!trimmed) continue;
		const lower = trimmed.toLowerCase();
		if (!seen.has(lower)) {
			seen.add(lower);
			unique.push(trimmed);
		}
	}
	return unique;
}

function unwrapSingleOrObject(payload: IDataObject): IDataObject {
	const inner = payload['results'];
	if (typeof inner === 'object' && inner !== null && !Array.isArray(inner)) {
		return inner as IDataObject;
	}
	return payload;
}

export class VerifySingleEmailHandler implements IEmailIntelOperationHandler {
	public readonly operation = 'verifyEmail' as const;

	public async execute(
		params: OperationInputParams,
		httpClient: IAuthenticatedHttpClient,
	): Promise<IDataObject[]> {
		const baseUrl = normalizeBaseUrl(params.baseUrl);
		const email = (params.email ?? '').trim();
		if (!email) {
			throw new InputValidationError('Email Address is required for Verify Single Email');
		}

		const response = await httpClient.request<IDataObject>({
			method: 'POST',
			url: `${baseUrl}/verify`,
			body: {
				emails: [email],
				enableSmtpProbe: params.enableSmtpProbe ?? true,
				includeDomainSecurity: params.includeDomainSecurity ?? true,
			},
			json: true,
		});

		const results = response['results'];
		if (Array.isArray(results) && results.length > 0) {
			const first = results[0];
			if (typeof first === 'object' && first !== null) {
				return [first as IDataObject];
			}
		}

		return [unwrapSingleOrObject(response)];
	}
}

export class VerifyEmailBatchHandler implements IEmailIntelOperationHandler {
	public readonly operation = 'verifyBatch' as const;

	public async execute(
		params: OperationInputParams,
		httpClient: IAuthenticatedHttpClient,
	): Promise<IDataObject[]> {
		const baseUrl = normalizeBaseUrl(params.baseUrl);
		const emails = parseUniqueList(params.emails);
		if (emails.length === 0) {
			throw new InputValidationError(
				'Provide at least one email address in Email List (comma or newline separated)',
			);
		}

		const response = await httpClient.request<IDataObject>({
			method: 'POST',
			url: `${baseUrl}/verify`,
			body: {
				emails,
				enableSmtpProbe: params.enableSmtpProbe ?? true,
				includeDomainSecurity: params.includeDomainSecurity ?? true,
			},
			json: true,
		});

		if ((params.batchOutputMode ?? 'splitItems') === 'summaryItem') {
			return [response];
		}

		const results = response['results'];
		if (Array.isArray(results)) {
			return results.filter(
				(item): item is IDataObject => typeof item === 'object' && item !== null,
			);
		}

		return [response];
	}
}

export class FindWorkEmailHandler implements IEmailIntelOperationHandler {
	public readonly operation = 'findWorkEmail' as const;

	public async execute(
		params: OperationInputParams,
		httpClient: IAuthenticatedHttpClient,
	): Promise<IDataObject[]> {
		const baseUrl = normalizeBaseUrl(params.baseUrl);
		const firstName = (params.firstName ?? '').trim();
		const lastName = (params.lastName ?? '').trim();
		const domain = (params.domain ?? '').trim();

		if (!firstName) {
			throw new InputValidationError('First Name is required for Find Work Email');
		}
		if (!domain) {
			throw new InputValidationError('Company Domain is required for Find Work Email');
		}

		const response = await httpClient.request<IDataObject>({
			method: 'POST',
			url: `${baseUrl}/find-work-email`,
			body: {
				firstName,
				lastName,
				domain,
				enableSmtpProbe: params.enableSmtpProbe ?? true,
			},
			json: true,
		});

		return [unwrapSingleOrObject(response)];
	}
}

export class InspectDomainHandler implements IEmailIntelOperationHandler {
	public readonly operation = 'inspectDomain' as const;

	public async execute(
		params: OperationInputParams,
		httpClient: IAuthenticatedHttpClient,
	): Promise<IDataObject[]> {
		const baseUrl = normalizeBaseUrl(params.baseUrl);
		const domain = (params.domain ?? '').trim();
		if (!domain) {
			throw new InputValidationError('Company Domain is required for Inspect Domain');
		}

		const response = await httpClient.request<IDataObject>({
			method: 'GET',
			url: `${baseUrl}/domain-intel`,
			qs: {
				domain,
			},
			json: true,
		});

		return [unwrapSingleOrObject(response)];
	}
}

export function createDefaultOperationRegistry(
	handlers: readonly IEmailIntelOperationHandler[] = [
		new VerifySingleEmailHandler(),
		new VerifyEmailBatchHandler(),
		new FindWorkEmailHandler(),
		new InspectDomainHandler(),
	],
): ReadonlyMap<EmailIntelOperation, IEmailIntelOperationHandler> {
	const map = new Map<EmailIntelOperation, IEmailIntelOperationHandler>();
	for (const handler of handlers) {
		map.set(handler.operation, handler);
	}
	return map;
}
