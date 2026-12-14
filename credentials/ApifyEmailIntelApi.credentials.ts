import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
	Icon,
} from 'n8n-workflow';

export const DEFAULT_STANDBY_BASE_URL =
	'https://lightbreak--email-verifier-work-finder-api.apify.actor';

export class ApifyEmailIntelApi implements ICredentialType {
	name = 'apifyEmailIntelApi';

	displayName = 'Apify B2B Email Verifier API';

	icon: Icon = {
		light: 'file:apifyEmailIntel.light.svg',
		dark: 'file:apifyEmailIntel.dark.svg',
	};

	documentationUrl = 'https://apify.com/lightbreak/email-verifier-work-finder-api';

	properties: INodeProperties[] = [
		{
			displayName: 'Apify API Token',
			name: 'apiToken',
			type: 'string',
			typeOptions: {
				password: true,
			},
			default: '',
			required: true,
			description:
				'Your personal Apify API token from https://console.apify.com/settings/integrations (includes $5/month free platform usage)',
		},
		{
			displayName: 'Standby Base URL',
			name: 'baseUrl',
			type: 'string',
			default: DEFAULT_STANDBY_BASE_URL,
			required: true,
			description:
				'Base URL of the hosted Apify Standby Email Verifier & Work-Email Finder endpoint',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiToken}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.apify.com',
			url: '/v2/users/me',
			method: 'GET',
		},
	};
}
