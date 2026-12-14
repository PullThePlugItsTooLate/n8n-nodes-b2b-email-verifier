import type { IDataObject, IHttpRequestOptions } from 'n8n-workflow';

export type EmailIntelOperation =
	| 'findWorkEmail'
	| 'inspectDomain'
	| 'verifyBatch'
	| 'verifyEmail';

export type BatchOutputMode = 'splitItems' | 'summaryItem';

export interface OperationInputParams {
	readonly baseUrl: string;
	readonly email?: string;
	readonly emails?: string;
	readonly firstName?: string;
	readonly lastName?: string;
	readonly domain?: string;
	readonly enableSmtpProbe?: boolean;
	readonly includeDomainSecurity?: boolean;
	readonly batchOutputMode?: BatchOutputMode;
}

/**
 * Dependency Inversion Port for authenticated HTTP transport,
 * decoupling pure operation handlers from n8n's `IExecuteFunctions` runtime.
 */
export interface IAuthenticatedHttpClient {
	request<T = IDataObject>(options: IHttpRequestOptions): Promise<T>;
}

/**
 * Open/Closed Operation Strategy Interface:
 * New operations plug into the registry without modifying existing handlers.
 */
export interface IEmailIntelOperationHandler {
	readonly operation: EmailIntelOperation;
	execute(
		params: OperationInputParams,
		httpClient: IAuthenticatedHttpClient,
	): Promise<IDataObject[]>;
}
