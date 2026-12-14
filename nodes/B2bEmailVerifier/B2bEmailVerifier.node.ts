import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
} from 'n8n-workflow';
import { DEFAULT_STANDBY_BASE_URL } from '../../credentials/ApifyEmailIntelApi.credentials';
import {
	InputValidationError,
	createDefaultOperationRegistry,
} from './application/operation-handlers';
import type {
	BatchOutputMode,
	EmailIntelOperation,
	IAuthenticatedHttpClient,
} from './domain/types';

export class B2bEmailVerifier implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'B2B Email Verifier & Work Finder',
		name: 'b2bEmailVerifier',
		icon: {
			light: 'file:b2bEmailVerifier.light.svg',
			dark: 'file:b2bEmailVerifier.dark.svg',
		},
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"]}}',
		description:
			'Verify B2B emails (SMTP, MX, SPF/DMARC, Catch-All, 100k+ Disposable, Microsoft 365 & Google Workspace Port-443 checks) and find verified corporate work emails',
		defaults: {
			name: 'B2B Email Verifier',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'apifyEmailIntelApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Find Work Email',
						value: 'findWorkEmail',
						description:
							'Discover and verify a corporate B2B email address from First Name, Last Name, and Company Domain',
						action: 'Find a verified corporate work email',
					},
					{
						name: 'Inspect Domain Deliverability',
						value: 'inspectDomain',
						description:
							'Audit MX servers, B2B mail gateway (Google Workspace, Microsoft 365, Proofpoint, Mimecast), SPF, DMARC, and Null-MX posture',
						action: 'Inspect domain email deliverability and security',
					},
					{
						name: 'Verify Email Batch',
						value: 'verifyBatch',
						description:
							'Verify a comma or newline separated list of email addresses in parallel',
						action: 'Verify a batch of email addresses',
					},
					{
						name: 'Verify Single Email',
						value: 'verifyEmail',
						description:
							'Verify an email address for RFC syntax, disposable domains, MX/SPF/DMARC, catch-all status, and mailbox existence',
						action: 'Verify a single email address',
					},
				],
				default: 'verifyEmail',
			},
			{
				displayName: 'Email Address',
				name: 'email',
				type: 'string',
				placeholder: 'name@company.com',
				default: '',
				required: true,
				displayOptions: {
					show: {
						operation: ['verifyEmail'],
					},
				},
				description: 'The email address to verify',
			},
			{
				displayName: 'Email List',
				name: 'emails',
				type: 'string',
				typeOptions: {
					rows: 4,
				},
				placeholder: 'founder@stripe.com\nsupport@apify.com',
				default: '',
				required: true,
				displayOptions: {
					show: {
						operation: ['verifyBatch'],
					},
				},
				description:
					'Comma, semicolon, or newline separated email addresses to verify concurrently',
			},
			{
				displayName: 'First Name',
				name: 'firstName',
				type: 'string',
				placeholder: 'Patrick',
				default: '',
				required: true,
				displayOptions: {
					show: {
						operation: ['findWorkEmail'],
					},
				},
				description: 'First name of the B2B lead',
			},
			{
				displayName: 'Last Name',
				name: 'lastName',
				type: 'string',
				placeholder: 'Collison',
				default: '',
				required: true,
				displayOptions: {
					show: {
						operation: ['findWorkEmail'],
					},
				},
				description: 'Last name of the B2B lead',
			},
			{
				displayName: 'Company Domain',
				name: 'domain',
				type: 'string',
				placeholder: 'stripe.com',
				default: '',
				required: true,
				displayOptions: {
					show: {
						operation: ['findWorkEmail', 'inspectDomain'],
					},
				},
				description: 'Company domain or website URL (for example stripe.com)',
			},
			{
				displayName: 'Additional Options',
				name: 'additionalOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: {
						operation: ['verifyEmail', 'verifyBatch', 'findWorkEmail'],
					},
				},
				options: [
					{
						displayName: 'Batch Output Format',
						name: 'batchOutputMode',
						type: 'options',
						options: [
							{
								name: 'Split Into Individual Items',
								value: 'splitItems',
								description:
									'Emit one n8n output item per verified email for downstream IF/Filter routing',
							},
							{
								name: 'Single Summary Item',
								value: 'summaryItem',
								description:
									'Emit a single item containing count, billableEventsCharged, and results array',
							},
						],
						default: 'splitItems',
						description:
							'How batch verification results should be formatted for downstream nodes',
					},
					{
						displayName: 'Enable Live SMTP Probe',
						name: 'enableSmtpProbe',
						type: 'boolean',
						default: true,
						description:
							'Whether to attempt live SMTP RCPT TO & catch-all probing in addition to Port-443 directory verification',
					},
					{
						displayName: 'Include SPF & DMARC Security',
						name: 'includeDomainSecurity',
						type: 'boolean',
						default: true,
						description:
							'Whether to resolve and include the domain SPF record and DMARC policy posture',
					},
				],
			},
		],
	};

	public async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const registry = createDefaultOperationRegistry();

		const credentials = await this.getCredentials('apifyEmailIntelApi');
		const baseUrl =
			typeof credentials['baseUrl'] === 'string' && credentials['baseUrl'].trim().length > 0
				? credentials['baseUrl']
				: DEFAULT_STANDBY_BASE_URL;

		const httpClient: IAuthenticatedHttpClient = {
			request: async <T = IDataObject>(options: IHttpRequestOptions): Promise<T> => {
				const res = await this.helpers.httpRequestWithAuthentication.call(
					this,
					'apifyEmailIntelApi',
					options,
				);
				return res as T;
			},
		};

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			try {
				const operation = this.getNodeParameter(
					'operation',
					itemIndex,
				) as EmailIntelOperation;
				const handler = registry.get(operation);
				if (!handler) {
					throw new NodeOperationError(
						this.getNode(),
						`Unsupported operation: ${String(operation)}`,
						{ itemIndex },
					);
				}

				const additionalOptions =
					operation !== 'inspectDomain'
						? (this.getNodeParameter(
								'additionalOptions',
								itemIndex,
								{},
							) as IDataObject)
						: {};

				const batchOutputMode =
					typeof additionalOptions['batchOutputMode'] === 'string'
						? (additionalOptions['batchOutputMode'] as BatchOutputMode)
						: 'splitItems';
				const enableSmtpProbe =
					typeof additionalOptions['enableSmtpProbe'] === 'boolean'
						? additionalOptions['enableSmtpProbe']
						: true;
				const includeDomainSecurity =
					typeof additionalOptions['includeDomainSecurity'] === 'boolean'
						? additionalOptions['includeDomainSecurity']
						: true;

				const payloads = await handler.execute(
					{
						baseUrl,
						email:
							operation === 'verifyEmail'
								? (this.getNodeParameter('email', itemIndex, '') as string)
								: undefined,
						emails:
							operation === 'verifyBatch'
								? (this.getNodeParameter('emails', itemIndex, '') as string)
								: undefined,
						firstName:
							operation === 'findWorkEmail'
								? (this.getNodeParameter('firstName', itemIndex, '') as string)
								: undefined,
						lastName:
							operation === 'findWorkEmail'
								? (this.getNodeParameter('lastName', itemIndex, '') as string)
								: undefined,
						domain:
							operation === 'findWorkEmail' || operation === 'inspectDomain'
								? (this.getNodeParameter('domain', itemIndex, '') as string)
								: undefined,
						batchOutputMode,
						enableSmtpProbe,
						includeDomainSecurity,
					},
					httpClient,
				);

				for (const json of payloads) {
					returnData.push({
						json,
						pairedItem: { item: itemIndex },
					});
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: {
							error: error instanceof Error ? error.message : String(error),
						},
						pairedItem: { item: itemIndex },
					});
					continue;
				}

				if (error instanceof InputValidationError || error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error.message, { itemIndex });
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex });
			}
		}

		return [returnData];
	}
}
