/**
 * The campaign page's Countdown element.
 *
 * RendererService prints `.bp-campaign-countdown` with the figures already filled in
 * and the campaign's last second as a Unix time in `data-bp-countdown-end`. This
 * only keeps those figures moving. Without JavaScript (and in the builder's
 * preview, which strips scripts) the printed figures stand still and stay true for
 * the moment the page was rendered.
 *
 * When the count reaches zero while the page is open, the figures are replaced by
 * the element's own "ended" line. The server prints no countdown at all for a
 * campaign that has already ended, and the payment guard refuses a donation to it.
 */

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Split a number of seconds into the units the element shows.
 *
 * @param {number} seconds Seconds left; anything below zero reads as zero.
 * @return {{days: number, hours: number, minutes: number, seconds: number}} Whole units.
 */
export function splitRemaining( seconds ) {
	const left =
		Number.isFinite( seconds ) && seconds > 0 ? Math.floor( seconds ) : 0;

	return {
		days: Math.floor( left / DAY ),
		hours: Math.floor( ( left % DAY ) / HOUR ),
		minutes: Math.floor( ( left % HOUR ) / MINUTE ),
		seconds: left % MINUTE,
	};
}

/**
 * A unit's figure as it is printed: days as they are, the rest two digits wide —
 * the same widths PHP prints, so the first tick moves nothing.
 *
 * @param {string} unit  `days`, `hours`, `minutes` or `seconds`.
 * @param {number} value Whole number.
 * @return {string} Text.
 */
export function formatUnit( unit, value ) {
	return unit === 'days'
		? String( value )
		: String( value ).padStart( 2, '0' );
}

/**
 * Seconds from `nowMs` to the end, or null when the end is not a usable time.
 *
 * @param {string|number} endSeconds The `data-bp-countdown-end` value (Unix seconds).
 * @param {number}        nowMs      Current time in milliseconds.
 * @return {number|null} Whole seconds left (never below zero), or null.
 */
export function secondsLeft( endSeconds, nowMs ) {
	const end = Number( endSeconds );

	if ( ! Number.isFinite( end ) || end <= 0 ) {
		return null;
	}

	return Math.max( 0, Math.floor( end - nowMs / 1000 ) );
}

/**
 * Write the figures for `left` seconds into one countdown. Returns false once it
 * has ended (and shows the "ended" line), so the caller can stop its timer.
 *
 * @param {Element} root Countdown element.
 * @param {number}  left Seconds left.
 * @return {boolean} True while the countdown is still running.
 */
export function paintCountdown( root, left ) {
	if ( left <= 0 ) {
		root.classList.add( 'bp-campaign-countdown--ended' );
		root.querySelector( '.bp-countdown-units' )?.setAttribute(
			'hidden',
			''
		);
		root.querySelector( '.bp-countdown-ended' )?.removeAttribute(
			'hidden'
		);
		return false;
	}

	const parts = splitRemaining( left );

	root.querySelectorAll( '[data-bp-countdown-unit]' ).forEach( ( node ) => {
		const unit = node.dataset.bpCountdownUnit;
		if ( unit in parts ) {
			const text = formatUnit( unit, parts[ unit ] );
			// Only touch the DOM when the figure changed.
			if ( node.textContent !== text ) {
				node.textContent = text;
			}
		}
	} );

	return true;
}

/**
 * Start every countdown in `doc`.
 *
 * @param {Document} doc Document to search.
 * @param {Window}   win Window whose clock and timer are used.
 * @return {number} How many countdowns were started.
 */
export function initCountdowns( doc = document, win = window ) {
	let started = 0;

	doc.querySelectorAll(
		'.bp-campaign-countdown[data-bp-countdown-end]'
	).forEach( ( root ) => {
		const end = root.dataset.bpCountdownEnd;
		const now = () => win.Date.now();

		const first = secondsLeft( end, now() );
		// An unusable end: leave the server's figures alone.
		if ( first === null ) {
			return;
		}

		if ( ! paintCountdown( root, first ) ) {
			return;
		}

		started++;

		const timer = win.setInterval( () => {
			if ( ! paintCountdown( root, secondsLeft( end, now() ) ?? 0 ) ) {
				win.clearInterval( timer );
			}
		}, 1000 );
	} );

	return started;
}
