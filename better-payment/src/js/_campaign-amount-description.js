/**
 * The Donate Amount element's description line: what the picked amount pays for.
 *
 * RendererService prints `.bp-amount-description` with the default amount's text and
 * puts each amount's own text on its radio (`data-bp-amount-description`). This keeps
 * the line in step with the picked amount. A typed custom amount picks no suggested
 * amount, so the line is empty then (it keeps its height: the Donate button below
 * must not move when the donor picks another amount).
 *
 * Without JavaScript the line keeps the default amount's text, which is right until
 * the donor picks another amount.
 */

/**
 * The description of the amount picked in one Donate Amount element.
 *
 * @param {Element} picker A `.bp-campaign-donate` element.
 * @return {string} The text, or '' when no suggested amount is picked or it has none.
 */
export function pickedDescription( picker ) {
	const checked = picker?.querySelector?.( 'input.bp-option-amount:checked' );

	return ( checked?.dataset?.bpAmountDescription ?? '' ).trim();
}

/**
 * Show the picked amount's description in one Donate Amount element.
 *
 * @param {Element} picker A `.bp-campaign-donate` element.
 * @return {boolean} True when the element has a description line.
 */
export function syncAmountDescription( picker ) {
	const line = picker?.querySelector?.( '.bp-amount-description' );
	if ( ! line ) {
		return false;
	}

	const text = pickedDescription( picker );
	if ( line.textContent !== text ) {
		line.textContent = text;
	}

	return true;
}

/**
 * Keep every description line in `doc` in step with its picker.
 *
 * @param {Document} doc Document to watch.
 * @param {Window}   win Window whose timer is used.
 */
export function initAmountDescriptions( doc = document, win = window ) {
	const onPick = ( event ) => {
		const picker = event.target?.closest?.( '.bp-campaign-donate' );
		if ( ! picker ) {
			return;
		}
		// After the campaign script's own handlers: typing a custom amount
		// unchecks the suggested amounts there, without a `change` event.
		win.setTimeout( () => syncAmountDescription( picker ), 0 );
	};

	doc.addEventListener( 'change', onPick );
	doc.addEventListener( 'input', onPick );

	doc.querySelectorAll( '.bp-campaign-donate' ).forEach(
		syncAmountDescription
	);
}
