/**
 * The pure half of `components/SearchSelect.js`: which options a search keeps,
 * and where the keyboard moves in the list.
 */

/**
 * Text as it is compared: lower case, without accents, trimmed.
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
 * The options a search keeps, in their own order: every word typed must be in
 * the option's `search` text (its label when it has none). An empty search
 * keeps them all.
 *
 * @param {Array<{value: string, label: string, search?: string}>} options Options.
 * @param {string}                                                 query   What was typed.
 * @return {Array} The matching options.
 */
export function filterOptions( options, query ) {
	const words = fold( query ).split( /\s+/ ).filter( Boolean );
	if ( ! words.length ) {
		return options ?? [];
	}

	return ( options ?? [] ).filter( ( option ) => {
		const text = fold( option.search ?? option.label );
		return words.every( ( word ) => text.includes( word ) );
	} );
}

/**
 * Where a key moves the highlighted option. The list does not wrap: Arrow Down
 * on the last option stays there, as a native select does.
 *
 * @param {number} current Index of the highlighted option, -1 for none.
 * @param {string} key     KeyboardEvent.key.
 * @param {number} count   Number of options listed.
 * @return {number} The new index; `current` for any other key, -1 for an empty list.
 */
export function nextOptionIndex( current, key, count ) {
	if ( ! Number.isInteger( count ) || count < 1 ) {
		return -1;
	}
	const at = Number.isInteger( current ) && current >= 0 ? current : -1;

	switch ( key ) {
		case 'ArrowDown':
			return Math.min( count - 1, at + 1 );
		case 'ArrowUp':
			return at <= 0 ? 0 : at - 1;
		case 'Home':
			return 0;
		case 'End':
			return count - 1;
		default:
			return Math.min( at, count - 1 );
	}
}
