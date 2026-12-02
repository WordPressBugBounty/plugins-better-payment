/**
 * The campaign's currency, as the builder reads it.
 *
 * A campaign keeps the currency it was created in (`bpc_currency`, stamped by
 * Campaign\CampaignCurrency on the server). A campaign created before 2.5.0 has none
 * (`''`) and follows the site currency, `window.betterPaymentCampaignData.globalCurrency`.
 *
 * The open campaign's currency is set once per render by App.js
 * (`setActiveCampaignCurrency()`), before any child renders, so components and helpers
 * with no access to the store's meta (the amount editors, the AI suggestion labels) read
 * the same code through `getCampaignCurrencySymbol()`.
 */

const data = () => window?.betterPaymentCampaignData ?? {};

let activeCurrency = '';

/**
 * Site currency (Settings → General), USD when unset.
 *
 * @return {string} ISO code.
 */
export function getSiteCurrency() {
	const code = String( data().globalCurrency ?? '' )
		.trim()
		.toUpperCase();
	return code || 'USD';
}

/**
 * A campaign's currency from its meta: its own code, or the site's when it has none.
 *
 * @param {Object} meta Campaign meta.
 * @return {string} ISO code.
 */
export function resolveCampaignCurrency( meta ) {
	const code = String( meta?.bpc_currency ?? '' )
		.trim()
		.toUpperCase();
	return /^[A-Z]{3}$/.test( code ) ? code : getSiteCurrency();
}

/**
 * Remember the open campaign's currency (App.js, every render).
 *
 * @param {Object} meta Campaign meta.
 */
export function setActiveCampaignCurrency( meta ) {
	// The campaign's own code only ('' when it has none), so the site fallback is
	// read when asked, not frozen here.
	const code = String( meta?.bpc_currency ?? '' )
		.trim()
		.toUpperCase();
	activeCurrency = /^[A-Z]{3}$/.test( code ) ? code : '';
}

/**
 * The open campaign's currency.
 *
 * @return {string} ISO code.
 */
export function getCampaignCurrency() {
	return activeCurrency || getSiteCurrency();
}

/**
 * The symbol for a currency code; the code itself when the plugin has none.
 *
 * Read from `betterPaymentCampaignData.currencySymbols`, the plugin's one symbol
 * table (PHP `Traits\Helper::get_currency_symbol()`), so the builder prints what
 * the campaign page prints. It asked the browser's `Intl` before, which answered
 * "A$" where the page said "$" and "AED" where the page had a symbol.
 *
 * @param {string} currency ISO code.
 * @return {string} Symbol.
 */
export function currencySymbol( currency ) {
	const code = String( currency ?? '' )
		.trim()
		.toUpperCase();
	const symbol = data().currencySymbols?.[ code ];
	return typeof symbol === 'string' && symbol !== '' ? symbol : code;
}

/**
 * The open campaign's currency symbol.
 *
 * @return {string} Symbol.
 */
export function getCampaignCurrencySymbol() {
	return currencySymbol( getCampaignCurrency() );
}

/**
 * A symbol as it stands before an amount in a line of text: followed by a space
 * when it is a currency code and not a sign ("CHF 500", but "$500").
 *
 * The same rule as PHP's `Campaign\Support\Money::prefix()`, which the campaign
 * page uses: a code is three capital letters and nothing else. A field that
 * shows the symbol in a box of its own (the goal, an amount) uses the symbol.
 *
 * @param {string} symbol Currency symbol.
 * @return {string} The symbol, with a space after a code.
 */
export function symbolPrefix( symbol ) {
	const text = String( symbol ?? '' );
	return /^[A-Z]{3}$/.test( text ) ? `${ text } ` : text;
}

/**
 * A currency's symbol as it stands before an amount.
 *
 * @param {string} currency ISO code.
 * @return {string} Prefix.
 */
export function currencyPrefix( currency ) {
	return symbolPrefix( currencySymbol( currency ) );
}

/**
 * The open campaign's currency symbol as it stands before an amount.
 *
 * @return {string} Prefix.
 */
export function getCampaignCurrencyPrefix() {
	return currencyPrefix( getCampaignCurrency() );
}

/**
 * Settings → Currency's choices as select options, sorted by code.
 *
 * @return {Array<{value: string, label: string}>} Options.
 */
export function currencyOptions() {
	const list = data().currencies ?? {};
	return Object.keys( list )
		.sort()
		.map( ( code ) => ( {
			value: code,
			label: `${ code } — ${ list[ code ] }`,
		} ) );
}

/**
 * The same choices for the Settings tab's searchable select: the code as a
 * badge and the name as the label. The symbol is not listed (a column of it
 * was half empty while Intl supplied it, and eight currencies share "$"), but the
 * search still finds a currency by it: code, name or symbol (the plugin's own,
 * `currencySymbol()`).
 *
 * @return {Array<{value: string, badge: string, label: string, search: string}>} Options.
 */
export function currencyChoices() {
	const list = data().currencies ?? {};
	return Object.keys( list )
		.sort()
		.map( ( code ) => {
			const symbol = currencySymbol( code );
			return {
				value: code,
				badge: code,
				label: String( list[ code ] ),
				search: `${ code } ${ list[ code ] } ${ symbol }`,
			};
		} );
}

/**
 * Enabled gateways that cannot charge in a currency.
 *
 * Mirrors Campaign\CampaignCurrency::unsupported_gateways(): PayPal refuses the codes in
 * its `unsupported` list, Paystack takes only its `supported` list, Stripe takes all.
 *
 * @param {string} currency ISO code.
 * @param {Object} gateways `betterPaymentCampaignData.gatewayCurrencies`.
 * @return {string[]} Gateway slugs (`paypal`, `paystack`).
 */
export function unsupportedGateways(
	currency,
	gateways = data().gatewayCurrencies
) {
	const code = String( currency ?? '' ).toUpperCase();
	const out = [];
	if (
		gateways?.paypal?.enabled &&
		( gateways.paypal.unsupported ?? [] ).includes( code )
	) {
		out.push( 'paypal' );
	}
	if (
		gateways?.paystack?.enabled &&
		! ( gateways.paystack.supported ?? [] ).includes( code )
	) {
		out.push( 'paystack' );
	}
	return out;
}
