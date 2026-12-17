// Lemon Squeezy license validation for Arcadia Publisher
// Validates license keys against the Lemon Squeezy API. Only the license key
// is sent; no note content or vault data.

import { requestUrl } from 'obsidian';

/** Lemon Squeezy product id for Arcadia Publisher. Keys for other products are rejected. */
export const PUBLISHER_PRODUCT_ID = 941751;

/** Store page where premium licenses are sold. */
export const PREMIUM_PURCHASE_URL = 'https://arcadia-studio.lemonsqueezy.com';

export const WRONG_PRODUCT_MESSAGE = 'This key is for a different product.';

export interface LicenseStatus {
	valid: boolean;
	/** True when the last check failed because the license server was unreachable. */
	offline?: boolean;
	/** Short human-readable detail for the last check (shown in settings). */
	message?: string;
	instanceId?: string;
	customerEmail?: string;
	expiresAt?: string;
	/** Timestamp of the last check attempt (successful or not). */
	lastChecked: number;
	/** Timestamp of the last successful validation. Used for the offline grace period. */
	lastValidated?: number;
}

export const LICENSE_CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours
export const OFFLINE_GRACE_PERIOD = 14 * 24 * 60 * 60 * 1000; // 14 days

/** Minimal shape of the Lemon Squeezy POST /v1/licenses/validate response. */
interface LemonSqueezyValidateResponse {
	valid?: boolean;
	error?: string | null;
	license_key?: { expires_at?: string | null };
	instance?: { id?: string } | null;
	meta?: { customer_email?: string; product_id?: number | string | null };
}

/**
 * True when the response names no product, or names Arcadia Publisher.
 * Lemon Squeezy validates any key from the store, so without this check a
 * key bought for another Arcadia plugin would unlock Publisher.
 */
function isForThisProduct(data: LemonSqueezyValidateResponse): boolean {
	const productId = data.meta?.product_id;
	if (productId === undefined || productId === null || productId === '') return true;
	return Number(productId) === PUBLISHER_PRODUCT_ID;
}

/**
 * Validates a license key against the Lemon Squeezy public API.
 * Network failure is reported as `offline: true` so callers can apply
 * the grace period instead of treating the key as invalid.
 */
export async function validateLicense(licenseKey: string): Promise<LicenseStatus> {
	let response;
	try {
		response = await requestUrl({
			url: 'https://api.lemonsqueezy.com/v1/licenses/validate',
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'Accept': 'application/json',
			},
			// Only the license key is sent
			body: JSON.stringify({ license_key: licenseKey }),
			throw: false,
		});
	} catch {
		// The request never reached the server (no connection, DNS failure, etc.)
		return {
			valid: false,
			offline: true,
			message: 'Could not reach the license server.',
			lastChecked: Date.now(),
		};
	}

	let data: LemonSqueezyValidateResponse | null = null;
	try {
		data = (response.json as LemonSqueezyValidateResponse | null) ?? null;
	} catch {
		// Non-JSON body (gateway or proxy error page); treated as transient below
	}

	// Server errors, rate limits, and unparseable bodies are transient, not
	// verdicts on the license itself
	const transient = response.status >= 500 || response.status === 429 || data === null;

	if (!transient && data?.valid === true && !isForThisProduct(data)) {
		// A real key, but for a different product: a definitive rejection
		return { valid: false, message: WRONG_PRODUCT_MESSAGE, lastChecked: Date.now() };
	}

	if (!transient && data?.valid === true) {
		const now = Date.now();
		return {
			valid: true,
			instanceId: data.instance?.id,
			customerEmail: data.meta?.customer_email,
			expiresAt: data.license_key?.expires_at ?? undefined,
			lastChecked: now,
			lastValidated: now,
		};
	}

	if (!transient && data?.valid === false) {
		// The server answered with a parsed verdict, so this is a definitive rejection
		const detail = typeof data.error === 'string' ? data.error : 'License key is invalid or expired.';
		return { valid: false, message: detail, lastChecked: Date.now() };
	}

	// Anything else (5xx, 429, or an ambiguous body) is reported as offline
	// so callers apply the grace period instead of revoking the license
	return {
		valid: false,
		offline: true,
		message: `License server returned an unexpected response (HTTP ${response.status}). Will retry later.`,
		lastChecked: Date.now(),
	};
}

export function isCacheValid(status: LicenseStatus): boolean {
	return Date.now() - status.lastChecked < LICENSE_CACHE_DURATION;
}

/**
 * Returns true when premium features should be available right now.
 * A license validated within the offline grace period stays active
 * even when the license server cannot be reached.
 */
export function isPremiumActive(settings: { licenseStatus: LicenseStatus | null }): boolean {
	const status = settings.licenseStatus;
	if (!status) return false;
	if (status.valid) return true;
	if (status.offline) {
		// Older stored statuses may predate lastValidated; fall back to lastChecked of a valid status
		const lastValidated = status.lastValidated ?? 0;
		return lastValidated > 0 && Date.now() - lastValidated < OFFLINE_GRACE_PERIOD;
	}
	return false;
}

/** End of the offline grace window, or null when it does not apply. */
export function graceExpiryDate(status: LicenseStatus | null): Date | null {
	if (!status?.offline || !status.lastValidated) return null;
	return new Date(status.lastValidated + OFFLINE_GRACE_PERIOD);
}
