/**
 * Names for the parts of the date-range popup that react-date-range leaves without one.
 *
 * The library names its two typed-date boxes when asked to (`ariaLabels`), and the popups ask.
 * Two parts it has no prop for:
 *
 * - **The presets** (Today … All Time) are plain buttons. The chosen one is shown by its colour
 *   alone, so a screen reader heard seven buttons and not which one is in force.
 * - **The "days up to today" box** is an input with its words in a `<span>` beside it, tied to
 *   it by nothing: a screen reader heard "edit text".
 *
 * They are the library's own elements, so they cannot be given props. The popup calls
 * `nameControls()` after each render. Attributes only, never a class: React rewrites `className`
 * whenever the library's own classes change, and leaves alone an attribute it does not manage.
 */

/**
 * Say which preset is chosen, and name the "days up to today" box.
 *
 * @param {Element|null} popup              The popup.
 * @param {Object}       [labels]
 * @param {string}       [labels.daysLabel] The box's name.
 * @return {number} How many presets were described.
 */
export const nameControls = ( popup, { daysLabel } = {} ) => {
	if ( ! popup ) {
		return 0;
	}
	const presets = popup.querySelectorAll( '.rdrStaticRange' );
	presets.forEach( ( preset ) => {
		preset.setAttribute(
			'aria-pressed',
			String( preset.classList.contains( 'rdrStaticRangeSelected' ) )
		);
	} );
	if ( daysLabel ) {
		popup
			.querySelectorAll( '.rdrInputRangeInput' )
			.forEach( ( box ) => box.setAttribute( 'aria-label', daysLabel ) );
	}
	return presets.length;
};
