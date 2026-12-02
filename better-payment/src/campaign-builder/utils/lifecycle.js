/**
 * Builder-side reading of a campaign's lifecycle settings, for the Settings tab's hints.
 *
 * The rule itself is the server's (`Campaign\CampaignLifecycle`): it closes the
 * Donate Button and refuses payments. This only tells the author, while editing,
 * which of their settings will stop donations — so it mirrors the server's order
 * (Status → end date → goal) and its inclusive end date.
 */

import { __, sprintf } from '@wordpress/i18n';
import { goalReached, goalTarget, hasGoal } from './campaignGoal';

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * A Y-m-d string that names a real day ("2027-02-31" does not).
 *
 * @param {*} value Candidate.
 * @return {boolean} True for a real calendar day.
 */
const isDay = ( value ) => {
	const match = DATE.exec( String( value ?? '' ).trim() );
	if ( ! match ) {
		return false;
	}
	const [ year, month, day ] = match.slice( 1 ).map( Number );
	const date = new Date( year, month - 1, day );

	return (
		date.getFullYear() === year &&
		date.getMonth() === month - 1 &&
		date.getDate() === day
	);
};

/**
 * Today as the SITE counts it (Y-m-d). The end date is judged in site time, so
 * the server sends its own date (`betterPaymentCampaignData.siteToday`); the
 * browser's local date is only the fallback.
 *
 * @param {Date} now Current time, for the fallback.
 * @return {string} Y-m-d.
 */
export const siteToday = ( now = new Date() ) => {
	const sent =
		typeof window !== 'undefined'
			? window.betterPaymentCampaignData?.siteToday
			: '';
	if ( isDay( sent ) ) {
		return String( sent ).trim();
	}

	return [
		now.getFullYear(),
		String( now.getMonth() + 1 ).padStart( 2, '0' ),
		String( now.getDate() ).padStart( 2, '0' ),
	].join( '-' );
};

/**
 * Whether an end date (Y-m-d) is already over: the whole day counts, so a campaign
 * ending today still takes donations. A hint, not the rule.
 *
 * @param {string} endDate `bpc_end_date`.
 * @param {Date}   now     Current time (used when the site sent no date).
 * @return {boolean} True once the end date's last second has passed.
 */
export const endDateHasPassed = ( endDate, now = new Date() ) =>
	DATE.test( String( endDate ?? '' ).trim() ) &&
	String( endDate ).trim() < siteToday( now );

/**
 * Whether the Ending Date field takes a value: no date, or a real day that is
 * not over yet (today counts).
 *
 * A past date did one thing, close the campaign at once, and a mistyped year did
 * it silently. "Accept donations" is the switch for that. A campaign that has
 * already ended keeps its stored date: only a NEW past date is not taken.
 *
 * @param {string} value The field's value.
 * @param {string} today siteToday().
 * @return {boolean} True when the value may be stored.
 */
export const acceptsEndDate = ( value, today = siteToday() ) => {
	const text = String( value ?? '' ).trim();

	return text === '' || ( isDay( text ) && text >= today );
};

/**
 * The line under "Accept donations", for the state the switch is in.
 *
 * @param {Object} meta Builder meta.
 * @return {string} A sentence.
 */
export const acceptDonationsHint = ( meta ) =>
	isClosedManually( meta )
		? __(
				'Off: visitors see the message below instead of the Donate Button, and payments are refused.',
				'better-payment'
		  )
		: __(
				'On: the campaign takes donations until its end date or its goal stops it.',
				'better-payment'
		  );

/**
 * Whether the owner closed the campaign (`bpc_status`; the legacy `ended` too).
 *
 * @param {Object} meta Builder meta.
 * @return {boolean} True when closed by hand.
 */
export function isClosedManually( meta ) {
	const status = String( meta?.bpc_status ?? '' ).toLowerCase();

	return status === 'closed' || status === 'ended';
}

/**
 * Whether "Stop taking donations when the goal is reached" is on.
 *
 * @param {Object} meta Builder meta.
 * @return {boolean} True when on.
 */
export const closesOnGoal = ( meta ) =>
	!! Number( meta?.bpc_close_on_goal ?? 0 );

/**
 * Whether anything in the settings can stop donations: the switch is off, there
 * is an end date, or the campaign stops at a goal it has.
 *
 * The Settings tab shows "Message when not taking donations" only then. A
 * campaign with none of the three never closes, so visitors never read the
 * message. Hiding the field never clears it: the stored text is kept.
 *
 * @param {Object} meta Builder meta.
 * @return {boolean} True when the campaign can stop taking donations.
 */
export const canStopTakingDonations = ( meta ) =>
	isClosedManually( meta ) ||
	String( meta?.bpc_end_date ?? '' ).trim() !== '' ||
	( closesOnGoal( meta ) && hasGoal( meta ) );

/**
 * Why the campaign will not take donations, in the server's order
 * (Status → end date → goal).
 *
 * The goal rule needs how far the campaign has come, which only the server
 * knows: pass the stats of the loaded campaign. They can be two minutes old
 * (the stats cache), so this is a hint; the payment guard reads the total fresh.
 *
 * @param {Object} meta  Builder meta.
 * @param {Date}   now   Current time.
 * @param {Object} stats The campaign's stats from the REST response, if loaded.
 * @return {''|'closed_manual'|'ended_date'|'ended_goal'} '' when nothing stops donations.
 */
export const settingsClosure = ( meta, now = new Date(), stats = null ) => {
	if ( isClosedManually( meta ) ) {
		return 'closed_manual';
	}

	if ( endDateHasPassed( meta?.bpc_end_date, now ) ) {
		return 'ended_date';
	}

	// The same half-cent tolerance as CampaignLifecycle::state_from().
	return closesOnGoal( meta ) &&
		hasGoal( meta ) &&
		goalReached( meta, stats ) + 0.005 >= goalTarget( meta )
		? 'ended_goal'
		: '';
};

/**
 * The notice the Settings tab shows for a closure. '' for none.
 *
 * @param {string} closure settingsClosure().
 * @return {string} A sentence.
 */
export const closureNotice = ( closure ) => {
	switch ( closure ) {
		case 'closed_manual':
			return __(
				'This campaign is closed: visitors see the closed message instead of the Donate Button, and payments are refused.',
				'better-payment'
			);
		case 'ended_date':
			return __(
				'The end date has passed: visitors see the closed message instead of the Donate Button, and payments are refused. Pick a later end date, or clear it, to reopen the campaign.',
				'better-payment'
			);
		case 'ended_goal':
			return __(
				'The goal is reached: visitors see the closed message instead of the Donate Button, and payments are refused. Raise the goal or turn off “Stop taking donations when the goal is reached” to reopen it.',
				'better-payment'
			);
		default:
			return '';
	}
};

/**
 * The line under "Stop taking donations when the goal is reached". It says what
 * the switch does in the state it is in: it used to read "Off: donations keep
 * coming in after the goal" while the box was ticked.
 *
 * @param {Object} meta Builder meta.
 * @return {string} A sentence.
 */
export const closeOnGoalHint = ( meta ) => {
	if ( ! hasGoal( meta ) ) {
		return closesOnGoal( meta )
			? __(
					'Does nothing until the campaign has a goal above.',
					'better-payment'
			  )
			: __( 'Needs a campaign goal above.', 'better-payment' );
	}

	return closesOnGoal( meta )
		? __(
				'On: the Donate Button closes once the goal is reached.',
				'better-payment'
		  )
		: __(
				'Off: donations keep coming in after the goal.',
				'better-payment'
		  );
};

/**
 * A day `days` after `today`, as Y-m-d, from local date parts.
 *
 * @param {string} today Y-m-d.
 * @param {number} days  Days to add.
 * @return {string} Y-m-d; '' when `today` is not a date.
 */
export const addDays = ( today, days ) => {
	const match = DATE.exec( String( today ?? '' ).trim() );
	if ( ! match ) {
		return '';
	}
	// Noon, so a daylight-saving change cannot move the day.
	const date = new Date(
		Number( match[ 1 ] ),
		Number( match[ 2 ] ) - 1,
		Number( match[ 3 ] ) + days,
		12
	);

	return [
		date.getFullYear(),
		String( date.getMonth() + 1 ).padStart( 2, '0' ),
		String( date.getDate() ).padStart( 2, '0' ),
	].join( '-' );
};

/**
 * The shortcuts under the Ending Date: a month, two, three, and no end date.
 *
 * @param {string} today siteToday().
 * @return {Array<{key: string, label: string, value: string}>} Shortcuts; `value` is what the field takes.
 */
export const endDateShortcuts = ( today = siteToday() ) => [
	...[ 30, 60, 90 ].map( ( days ) => ( {
		key: `plus-${ days }`,
		label: sprintf(
			/* translators: %d: a number of days. */
			__( '%d days', 'better-payment' ),
			days
		),
		value: addDays( today, days ),
	} ) ),
	{
		key: 'none',
		label: __( 'No end date', 'better-payment' ),
		value: '',
	},
];

/**
 * What visitors read when the owner wrote no message, for the reason the
 * campaign is closed, or would close first: the switch, then the end date,
 * then the goal. The Settings tab shows it as the message field's placeholder.
 *
 * The three sentences are `CampaignLifecycle::closed_message()`'s, word for word.
 *
 * @param {Object} meta    Builder meta.
 * @param {string} closure settingsClosure(): the reason it is closed now, '' when it is not.
 * @return {string} A sentence.
 */
export const defaultClosedMessage = ( meta, closure = '' ) => {
	let reason = closure;
	if ( ! reason ) {
		if ( isClosedManually( meta ) ) {
			reason = 'closed_manual';
		} else if ( String( meta?.bpc_end_date ?? '' ).trim() !== '' ) {
			reason = 'ended_date';
		} else if ( closesOnGoal( meta ) && hasGoal( meta ) ) {
			reason = 'ended_goal';
		}
	}

	switch ( reason ) {
		case 'ended_goal':
			return __(
				'This campaign has reached its goal and is no longer taking donations. Thank you!',
				'better-payment'
			);
		case 'ended_date':
			return __(
				'This campaign has ended and is no longer taking donations.',
				'better-payment'
			);
		default:
			return __(
				'This campaign is closed and is no longer taking donations.',
				'better-payment'
			);
	}
};
