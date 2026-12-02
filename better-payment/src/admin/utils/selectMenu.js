/**
 * The pure half of `components/settings/SelectMenu.js`, the dropdown every
 * select on the Settings page uses: its options, where a typed letter moves the
 * highlight, and the currency choices.
 *
 * Arrow, Home and End movement is the campaign builder's own rule
 * (`nextOptionIndex()`), so the two dropdowns answer the keyboard alike.
 */
import { nextOptionIndex } from '../../campaign-builder/utils/searchSelect';

export { nextOptionIndex };

/**
 * Options as the menu lists them: `{ value, label, badge? }`.
 *
 * A list is taken as it is (an item without a label is named by its value); a
 * `{ value: label }` map, the shape the settings rows already hold, is listed
 * in its own order. Values are strings, as a native select's are.
 *
 * @param {Array|Object} source Options.
 * @return {Array<{value: string, label: string, badge?: string}>} Options.
 */
export function toOptions( source ) {
	if ( Array.isArray( source ) ) {
		return source
			.filter( ( option ) => option && option.value !== undefined )
			.map( ( option ) => ( {
				...option,
				value: String( option.value ),
				label: String( option.label ?? option.value ),
			} ) );
	}

	return Object.entries( source ?? {} ).map( ( [ value, label ] ) => ( {
		value: String( value ),
		label: String( label ?? value ),
	} ) );
}

/**
 * Text as a typed letter is compared with it: lower case, without accents.
 *
 * @param {*} text Anything.
 * @return {string} Folded text.
 */
function fold( text ) {
	return String( text ?? '' )
		.normalize( 'NFD' )
		.replace( /[̀-ͯ]/g, '' )
		.toLowerCase()
		.trim();
}

/**
 * Where typing moves the highlight, as a native select does it: to the next
 * option that starts with what was typed, by its badge (a currency code) or
 * its label.
 *
 * One letter looks after the highlighted option and wraps, so the same letter
 * again walks through the options that start with it. Several letters typed
 * in a row look from the highlighted option itself, so "eu" stays on Euro.
 *
 * @param {Array}  options Options listed.
 * @param {string} typed   Letters typed so far.
 * @param {number} current Index of the highlighted option, -1 for none.
 * @return {number} The new index; `current` when nothing starts with it.
 */
export function typeaheadIndex( options, typed, current ) {
	const text = fold( typed );
	const count = options?.length ?? 0;
	if ( ! text || ! count ) {
		return current;
	}

	const at = Number.isInteger( current ) && current >= 0 ? current : -1;
	const first = text.length === 1 ? at + 1 : Math.max( at, 0 );

	for ( let step = 0; step < count; step++ ) {
		const index = ( first + step ) % count;
		const option = options[ index ];
		if (
			fold( option?.badge ).startsWith( text ) ||
			fold( option?.label ).startsWith( text )
		) {
			return index;
		}
	}

	return current;
}

/**
 * Settings → General → Currency's choices, in the order the site lists them:
 * the code as a badge and the name as the label. No symbol: Intl knows one for
 * about a third of the list only, so the column was half empty.
 *
 * A code with no name (an older PHP side, an add-on's currency) is its own
 * label and carries no badge, so the code is not printed twice.
 *
 * @param {Object} codes `betterPaymentAdmin.currencies` (code => code).
 * @param {Object} names `betterPaymentAdmin.currencyNames` (code => name).
 * @return {Array<{value: string, label: string, badge?: string}>} Options.
 */
export function currencyMenuOptions( codes, names ) {
	return Object.keys( codes ?? {} ).map( ( code ) => {
		const name = String( names?.[ code ] ?? '' ).trim();
		if ( ! name ) {
			return { value: code, label: code };
		}

		return {
			value: code,
			badge: code,
			label: name,
		};
	} );
}
