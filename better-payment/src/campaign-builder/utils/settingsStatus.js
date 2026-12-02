/**
 * What the Settings tab's status strip and section nav say.
 *
 * The strip is a reading of the settings on the page, in words: whether the
 * campaign takes donations, its goal and its end date. The rules stay the
 * server's (`Campaign\CampaignLifecycle`, `Campaign\CampaignGoal`); everything
 * here is pure, so it is tested without mounting the tab.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import { goalTarget, goalType, hasGoal } from './campaignGoal';
import { currencyPrefix } from './currency';

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * A Y-m-d string as a local Date at noon (noon keeps a daylight-saving change
 * from moving the day), or null when it is not a date.
 *
 * @param {string} ymd Y-m-d.
 * @return {Date|null} Date.
 */
function toDate( ymd ) {
	const match = DAY.exec( String( ymd ?? '' ).trim() );
	if ( ! match ) {
		return null;
	}

	return new Date(
		Number( match[ 1 ] ),
		Number( match[ 2 ] ) - 1,
		Number( match[ 3 ] ),
		12
	);
}

/**
 * Days a campaign still takes donations, the end date included: a campaign
 * ending today has 1 day left, as `CampaignStats::days_remaining()` counts it.
 *
 * @param {string} endDate `bpc_end_date`.
 * @param {string} today   The site's date (Y-m-d).
 * @return {number|null} 0 once the end date has passed; null with no usable date.
 */
export function daysLeft( endDate, today ) {
	const end = toDate( endDate );
	const from = toDate( today );
	if ( ! end || ! from ) {
		return null;
	}

	return Math.max( 0, Math.round( ( end - from ) / 86400000 ) + 1 );
}

/**
 * A Y-m-d date as people read it: "15 Mar 2027" in the browser's language.
 *
 * @param {string} ymd    Y-m-d.
 * @param {string} locale BCP 47 tag; the browser's when omitted.
 * @return {string} '' when it is not a date.
 */
export function formatDay( ymd, locale ) {
	const date = toDate( ymd );
	if ( ! date ) {
		return '';
	}

	try {
		return new Intl.DateTimeFormat( locale, {
			day: 'numeric',
			month: 'short',
			year: 'numeric',
		} ).format( date );
	} catch {
		return String( ymd ).trim();
	}
}

/**
 * The goal in words: "Goal $1,250", "Goal 500 donors", or "No goal".
 *
 * @param {Object} meta     Builder meta.
 * @param {string} currency The campaign's currency code.
 * @return {string} A short phrase.
 */
export function goalFact( meta, currency ) {
	if ( ! hasGoal( meta ) ) {
		return __( 'No goal', 'better-payment' );
	}

	const target = goalTarget( meta );
	const number = new Intl.NumberFormat( 'en-US', {
		maximumFractionDigits: 2,
	} ).format( target );

	switch ( goalType( meta ) ) {
		case 'donors':
			return sprintf(
				/* translators: %s: a number of donors. */
				_n(
					'Goal %s donor',
					'Goal %s donors',
					target,
					'better-payment'
				),
				number
			);
		case 'donations':
			return sprintf(
				/* translators: %s: a number of donations. */
				_n(
					'Goal %s donation',
					'Goal %s donations',
					target,
					'better-payment'
				),
				number
			);
		default:
			return sprintf(
				/* translators: %s: an amount with its currency symbol. */
				__( 'Goal %s', 'better-payment' ),
				currencyPrefix( currency ) + number
			);
	}
}

/**
 * The end date in words: "Ends 15 Mar 2027 · 112 days left", "Ended 31 Mar
 * 2020", or "No end date".
 *
 * @param {Object} meta   Builder meta.
 * @param {string} today  The site's date (Y-m-d).
 * @param {string} locale BCP 47 tag; the browser's when omitted.
 * @return {string} A short phrase.
 */
export function endDateFact( meta, today, locale ) {
	const endDate = String( meta?.bpc_end_date ?? '' ).trim();
	const left = daysLeft( endDate, today );
	if ( left === null ) {
		return __( 'No end date', 'better-payment' );
	}

	const day = formatDay( endDate, locale );
	if ( left === 0 ) {
		/* translators: %s: a date, e.g. "31 Mar 2020". */
		return sprintf( __( 'Ended %s', 'better-payment' ), day );
	}

	return sprintf(
		/* translators: 1: a date, e.g. "15 Mar 2027"; 2: a number of days. */
		_n(
			'Ends %1$s · %2$s day left',
			'Ends %1$s · %2$s days left',
			left,
			'better-payment'
		),
		day,
		left
	);
}

/**
 * The headline of the status strip.
 *
 * @param {string} closure `settingsClosure()`: '' while the campaign takes donations.
 * @return {string} "Taking donations" or "Not taking donations".
 */
export function statusLabel( closure ) {
	return closure
		? __( 'Not taking donations', 'better-payment' )
		: __( 'Taking donations', 'better-payment' );
}

/**
 * The sections of the Settings tab, in page order. The nav and the cards are
 * drawn from this one list.
 *
 * @return {Array<{id: string, label: string}>} Sections.
 */
export function settingsSections() {
	return [
		{ id: 'bp-settings-goal', label: __( 'Goal', 'better-payment' ) },
		{
			id: 'bp-settings-availability',
			label: __( 'Availability', 'better-payment' ),
		},
		{
			id: 'bp-settings-appearance',
			label: __( 'Appearance', 'better-payment' ),
		},
		{
			id: 'bp-settings-advanced',
			label: __( 'Advanced', 'better-payment' ),
		},
	];
}

/**
 * Which section the reader is in: the last one whose top has reached the line
 * `offset` px below the top of the scrolling view. The first section before
 * any has, and the last one once the view is scrolled to its end (a short last
 * section never reaches the line).
 *
 * @param {Array<{id: string, top: number}>} sections Section tops, relative to the view's top, in page order.
 * @param {number}                           offset   The line, in px.
 * @param {boolean}                          atEnd    The view is scrolled to its end.
 * @return {string} A section id, '' with no sections.
 */
export function currentSection( sections, offset = 0, atEnd = false ) {
	if ( ! sections?.length ) {
		return '';
	}
	if ( atEnd ) {
		return sections[ sections.length - 1 ].id;
	}

	let current = sections[ 0 ].id;
	sections.forEach( ( section ) => {
		if ( section.top <= offset ) {
			current = section.id;
		}
	} );

	return current;
}
